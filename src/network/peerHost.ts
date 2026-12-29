import Peer, { DataConnection } from 'peerjs';
import {
  addOrReconnectPlayer,
  advanceFromReveal,
  advanceFromRoundResult,
  advanceFromSurvivalCheck,
  createInitialGameState,
  forceSubmitRemaining,
  removePlayerFromLobby,
  resetToLobby,
  sanitizeStateForViewer,
  selectPhase1Cards,
  selectPhase2Card,
  setPlayerConnected,
  startGame,
  startPhase2,
  updateSettings,
} from '../game/engine';
import { CardNumber, GameSettings, GameState, PRESET_SETTINGS } from '../game/types';
import {
  ClientToHostMessage,
  HostToClientMessage,
  PEER_OPTIONS,
  roomCodeToPeerId,
} from './protocol';

export interface PeerHostCallbacks {
  onStateChange: (state: GameState) => void;
  onStatusChange: (status: 'connecting' | 'open' | 'error', error?: string) => void;
}

function safeSend(conn: DataConnection | undefined | null, msg: HostToClientMessage): boolean {
  if (!conn || !conn.open) return false;
  const dc = (conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
  if (dc && dc.readyState !== 'open') return false;
  try {
    conn.send(msg);
    return true;
  } catch {
    return false;
  }
}

export class PeerHostController {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>(); // playerId -> DataConnection
  private connToPlayer = new Map<DataConnection, string>();
  private draftsPhase1: Record<string, CardNumber[]> = {};
  private draftsPhase2: Record<string, CardNumber | null> = {};
  private state: GameState;
  private callbacks: PeerHostCallbacks;
  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private signalingKeepaliveInterval: ReturnType<typeof setInterval> | null = null;
  private autoAdvanceTimeout: ReturnType<typeof setTimeout> | null = null;
  private retryOpenTimeout: ReturnType<typeof setTimeout> | null = null;
  private openRetryCount = 0;
  private lastAdvanceAt = 0;
  private destroyed = false;
  private boundHostResume: (() => void) | null = null;

  constructor(
    roomCode: string,
    callbacks: PeerHostCallbacks,
    initialSettings: GameSettings = { ...PRESET_SETTINGS.show },
    restoredState?: GameState,
  ) {
    if (restoredState) {
      // Mark remote guests as temporarily disconnected until their auto-reconnect hits
      this.state = {
        ...restoredState,
        players: restoredState.players.map((p) =>
          p.isHost ? { ...p, connected: true } : { ...p, connected: false },
        ),
      };
    } else {
      this.state = createInitialGameState(roomCode, initialSettings);
    }
    this.callbacks = callbacks;

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      this.boundHostResume = () => {
        if (this.destroyed || !this.peer || this.peer.destroyed) return;
        if (document.visibilityState === 'visible' && this.peer.disconnected) {
          try {
            this.peer.reconnect();
          } catch {
            // ignore
          }
        }
      };
      document.addEventListener('visibilitychange', this.boundHostResume);
      window.addEventListener('online', this.boundHostResume);
    }
  }

  public getState(): GameState {
    return this.state;
  }

  public start(): void {
    this.openPeer();
    if (!this.timerInterval) {
      this.timerInterval = setInterval(() => {
        this.checkPhaseTimer();
      }, 500);
    }
    // Keep host signaling connection alive (proven time-auction pattern) so joining guests always find the room
    if (!this.signalingKeepaliveInterval) {
      this.signalingKeepaliveInterval = setInterval(() => {
        if (!this.destroyed && this.peer && this.peer.disconnected && !this.peer.destroyed) {
          try {
            this.peer.reconnect();
          } catch {
            // ignore
          }
        }
      }, 12000);
    }
  }

  private openPeer(): void {
    if (this.destroyed) return;
    this.callbacks.onStatusChange('connecting');
    const peerId = roomCodeToPeerId(this.state.roomCode);

    const peer = new Peer(peerId, PEER_OPTIONS);
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) return;
      this.openRetryCount = 0;
      this.callbacks.onStatusChange('open');
      this.emitState();
    });

    // Automatically recover signaling connection if host tab sleeps or drops Wi-Fi briefly
    peer.on('disconnected', () => {
      if (this.destroyed || peer.destroyed) return;
      setTimeout(() => {
        if (!this.destroyed && !peer.destroyed && peer.disconnected) {
          try {
            peer.reconnect();
          } catch {
            // ignore reconnect race
          }
        }
      }, 1000);
    });

    peer.on('connection', (conn) => {
      this.handleConnection(conn);
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      if (err.type === 'unavailable-id' && this.openRetryCount < 5) {
        // Right after a page reload, PeerJS cloud may hold the old ID for a few seconds -> retry!
        this.openRetryCount += 1;
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        this.retryOpenTimeout = setTimeout(() => {
          this.openPeer();
        }, 1600);
        return;
      }
      if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
        setTimeout(() => {
          if (!this.destroyed && !peer.destroyed && peer.disconnected) {
            try {
              peer.reconnect();
            } catch {
              // ignore
            }
          }
        }, 2000);
        return;
      }
      const msg =
        err.type === 'unavailable-id'
          ? 'このルームコードは既に使用中です。再作成してください。'
          : `接続エラー: ${err.message || err.type}`;
      this.callbacks.onStatusChange('error', msg);
    });
  }

  private handleConnection(conn: DataConnection): void {
    conn.on('data', (raw) => {
      const msg = raw as ClientToHostMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      switch (msg.type) {
        case 'join': {
          const isNewAndInProgress =
            this.state.phase !== 'lobby' &&
            !this.state.players.some((p) => p.id === msg.playerId);
          if (isNewAndInProgress) {
            safeSend(conn, {
              type: 'error',
              message: 'ゲーム進行中のため途中参加できません。',
            });
            return;
          }
          if (
            this.state.phase === 'lobby' &&
            this.state.players.length >= 8 &&
            !this.state.players.some((p) => p.id === msg.playerId)
          ) {
            safeSend(conn, {
              type: 'error',
              message: 'ルームが満員（最大8人）です。',
            });
            return;
          }

          // Clean up any stale/zombie connection for this playerId
          const prevConn = this.connections.get(msg.playerId);
          if (prevConn && prevConn !== conn) {
            this.connToPlayer.delete(prevConn);
            try {
              prevConn.close();
            } catch {
              // ignore
            }
          }

          this.connections.set(msg.playerId, conn);
          this.connToPlayer.set(conn, msg.playerId);

          const next = addOrReconnectPlayer(this.state, msg.playerId, msg.name, false);
          if (next === this.state) {
            // Even if state reference did not change (e.g. duplicate join retry), always reply with state!
            safeSend(conn, {
              type: 'state',
              state: sanitizeStateForViewer(this.state, msg.playerId),
            });
          } else {
            this.setState(next);
          }
          break;
        }
        case 'draft_phase1': {
          this.draftsPhase1[msg.playerId] = msg.cards;
          break;
        }
        case 'select_phase1': {
          delete this.draftsPhase1[msg.playerId];
          this.setState(
            selectPhase1Cards(this.state, msg.playerId, msg.cards, Date.now()),
          );
          break;
        }
        case 'draft_phase2': {
          this.draftsPhase2[msg.playerId] = msg.chosenCard;
          break;
        }
        case 'select_phase2': {
          delete this.draftsPhase2[msg.playerId];
          this.setState(
            selectPhase2Card(this.state, msg.playerId, msg.chosenCard),
          );
          break;
        }
        case 'ping': {
          safeSend(conn, { type: 'pong' });
          break;
        }
      }
    });

    const handleConnDrop = () => {
      const playerId = this.connToPlayer.get(conn);
      if (playerId) {
        this.connToPlayer.delete(conn);
        if (this.connections.get(playerId) === conn) {
          this.connections.delete(playerId);
          this.setState(setPlayerConnected(this.state, playerId, false));
        }
      }
    };

    conn.on('close', handleConnDrop);
    conn.on('error', handleConnDrop);
  }

  // --- Host-local actions ---

  public joinAsHostPlayer(playerId: string, name: string): void {
    this.setState(addOrReconnectPlayer(this.state, playerId, name, true));
  }

  public leaveAsHostPlayer(playerId: string): void {
    this.setState(removePlayerFromLobby(this.state, playerId));
  }

  public kickPlayer(playerId: string): void {
    const conn = this.connections.get(playerId);
    if (conn) {
      safeSend(conn, { type: 'kicked' });
      conn.close();
      this.connections.delete(playerId);
      this.connToPlayer.delete(conn);
    }
    this.setState(removePlayerFromLobby(this.state, playerId));
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.setState(updateSettings(this.state, partial));
  }

  public startGame(): void {
    this.draftsPhase1 = {};
    this.draftsPhase2 = {};
    this.setState(startGame(this.state, Date.now()));
  }

  public localDraftPhase1(playerId: string, cards: CardNumber[]): void {
    this.draftsPhase1[playerId] = cards;
  }

  public localSelectPhase1(playerId: string, cards: [CardNumber, CardNumber]): void {
    delete this.draftsPhase1[playerId];
    this.setState(selectPhase1Cards(this.state, playerId, cards, Date.now()));
  }

  public localDraftPhase2(playerId: string, chosenCard: CardNumber | null): void {
    this.draftsPhase2[playerId] = chosenCard;
  }

  public localSelectPhase2(playerId: string, chosenCard: CardNumber): void {
    delete this.draftsPhase2[playerId];
    this.setState(selectPhase2Card(this.state, playerId, chosenCard));
  }

  public forceSubmitRemaining(): void {
    this.setState(
      forceSubmitRemaining(this.state, Date.now(), Math.random, {
        phase1: this.draftsPhase1,
        phase2: this.draftsPhase2,
      }),
    );
  }

  public hostAdvance(): void {
    const now = Date.now();
    if (now - this.lastAdvanceAt < 450) return;
    this.lastAdvanceAt = now;
    this.clearAutoAdvance();
    switch (this.state.phase) {
      case 'phase1_reveal':
        this.setState(startPhase2(this.state, now));
        break;
      case 'phase2_reveal':
        this.setState(advanceFromReveal(this.state, now));
        break;
      case 'round_result':
        this.setState(advanceFromRoundResult(this.state, now));
        break;
      case 'survival_check':
        this.setState(advanceFromSurvivalCheck(this.state, now));
        break;
      default:
        break;
    }
  }

  public resetToLobby(): void {
    this.clearAutoAdvance();
    this.draftsPhase1 = {};
    this.draftsPhase2 = {};
    this.setState(resetToLobby(this.state));
  }

  private checkPhaseTimer(): void {
    if (this.destroyed) return;
    const { phase, phaseEndsAt } = this.state;
    if (phaseEndsAt === null) return;

    const now = Date.now();
    if (now >= phaseEndsAt) {
      if (phase === 'phase1_reveal') {
        this.setState(startPhase2(this.state, now));
      } else if (phase === 'phase1_select' || phase === 'phase2_select') {
        this.forceSubmitRemaining();
      }
    }
  }

  private scheduleAutoAdvanceIfNeeded(prevPhase: GameState['phase'], nextState: GameState): void {
    if (prevPhase === nextState.phase) return;
    this.clearAutoAdvance();

    if (!nextState.settings.autoAdvance) return;

    // Only auto-transition from the reveal animation to the round_result summary;
    // advancing from round_result / survival_check to the next round is always GM-controlled.
    if (nextState.phase === 'phase2_reveal') {
      const count = nextState.lastRoundResult?.entries.length ?? 2;
      const hasClash = (nextState.lastRoundResult?.clashedNumbers.length ?? 0) > 0;
      const revealDurationMs =
        3600 + Math.max(0, count - 1) * 850 + 650 + 1000 + (hasClash ? 5750 : 0) + 2200;
      this.autoAdvanceTimeout = setTimeout(() => {
        if (!this.destroyed && this.state.phase === 'phase2_reveal') {
          this.setState(advanceFromReveal(this.state, Date.now()));
        }
      }, revealDurationMs);
    }
  }

  private clearAutoAdvance(): void {
    if (this.autoAdvanceTimeout) {
      clearTimeout(this.autoAdvanceTimeout);
      this.autoAdvanceTimeout = null;
    }
  }

  private setState(nextState: GameState): void {
    if (nextState === this.state) return;
    const prevPhase = this.state.phase;
    if (prevPhase !== nextState.phase) {
      this.draftsPhase1 = {};
      this.draftsPhase2 = {};
    }
    this.state = nextState;
    this.emitState();
    this.scheduleAutoAdvanceIfNeeded(prevPhase, nextState);
  }

  private emitState(): void {
    this.callbacks.onStateChange(this.state);
    for (const [playerId, conn] of this.connections.entries()) {
      safeSend(conn, {
        type: 'state',
        state: sanitizeStateForViewer(this.state, playerId),
      });
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearAutoAdvance();
    if (this.boundHostResume && typeof window !== 'undefined' && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundHostResume);
      window.removeEventListener('online', this.boundHostResume);
      this.boundHostResume = null;
    }
    if (this.retryOpenTimeout) {
      clearTimeout(this.retryOpenTimeout);
      this.retryOpenTimeout = null;
    }
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.signalingKeepaliveInterval) {
      clearInterval(this.signalingKeepaliveInterval);
      this.signalingKeepaliveInterval = null;
    }
    for (const conn of this.connections.values()) {
      conn.close();
    }
    this.connections.clear();
    this.connToPlayer.clear();
    this.peer?.destroy();
    this.peer = null;
  }
}
