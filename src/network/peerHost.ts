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
  roomCodeToPeerId,
} from './protocol';

export interface PeerHostCallbacks {
  onStateChange: (state: GameState) => void;
  onStatusChange: (status: 'connecting' | 'open' | 'error', error?: string) => void;
}

export class PeerHostController {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>(); // playerId -> DataConnection
  private connToPlayer = new Map<DataConnection, string>();
  private state: GameState;
  private callbacks: PeerHostCallbacks;
  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private autoAdvanceTimeout: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(
    roomCode: string,
    callbacks: PeerHostCallbacks,
    initialSettings: GameSettings = { ...PRESET_SETTINGS.show },
  ) {
    this.state = createInitialGameState(roomCode, initialSettings);
    this.callbacks = callbacks;
  }

  public getState(): GameState {
    return this.state;
  }

  public start(): void {
    this.callbacks.onStatusChange('connecting');
    const peerId = roomCodeToPeerId(this.state.roomCode);

    const peer = new Peer(peerId, {
      debug: 1,
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) return;
      this.callbacks.onStatusChange('open');
      this.emitState();
    });

    peer.on('connection', (conn) => {
      this.handleConnection(conn);
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      const msg =
        err.type === 'unavailable-id'
          ? 'このルームコードは既に使用中です。再作成してください。'
          : `接続エラー: ${err.message || err.type}`;
      this.callbacks.onStatusChange('error', msg);
    });

    this.timerInterval = setInterval(() => {
      this.checkPhaseTimer();
    }, 500);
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
            this.sendToConn(conn, {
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
            this.sendToConn(conn, {
              type: 'error',
              message: 'ルームが満員（最大8人）です。',
            });
            return;
          }
          this.connections.set(msg.playerId, conn);
          this.connToPlayer.set(conn, msg.playerId);
          this.setState(
            addOrReconnectPlayer(this.state, msg.playerId, msg.name, false),
          );
          break;
        }
        case 'select_phase1': {
          this.setState(
            selectPhase1Cards(this.state, msg.playerId, msg.cards, Date.now()),
          );
          break;
        }
        case 'select_phase2': {
          this.setState(
            selectPhase2Card(this.state, msg.playerId, msg.chosenCard),
          );
          break;
        }
        case 'ping': {
          this.sendToConn(conn, { type: 'pong' });
          break;
        }
      }
    });

    conn.on('close', () => {
      const playerId = this.connToPlayer.get(conn);
      if (playerId) {
        this.connToPlayer.delete(conn);
        if (this.connections.get(playerId) === conn) {
          this.connections.delete(playerId);
          this.setState(setPlayerConnected(this.state, playerId, false));
        }
      }
    });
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
      this.sendToConn(conn, { type: 'kicked' });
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
    this.setState(startGame(this.state, Date.now()));
  }

  public localSelectPhase1(playerId: string, cards: [CardNumber, CardNumber]): void {
    this.setState(selectPhase1Cards(this.state, playerId, cards, Date.now()));
  }

  public localSelectPhase2(playerId: string, chosenCard: CardNumber): void {
    this.setState(selectPhase2Card(this.state, playerId, chosenCard));
  }

  public forceSubmitRemaining(): void {
    this.setState(forceSubmitRemaining(this.state, Date.now()));
  }

  public hostAdvance(): void {
    this.clearAutoAdvance();
    switch (this.state.phase) {
      case 'phase1_reveal':
        this.setState(startPhase2(this.state, Date.now()));
        break;
      case 'phase2_reveal':
        this.setState(advanceFromReveal(this.state, Date.now()));
        break;
      case 'round_result':
        this.setState(advanceFromRoundResult(this.state, Date.now()));
        break;
      case 'survival_check':
        this.setState(advanceFromSurvivalCheck(this.state, Date.now()));
        break;
      default:
        break;
    }
  }

  public resetToLobby(): void {
    this.clearAutoAdvance();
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
        this.setState(forceSubmitRemaining(this.state, now));
      }
    }
  }

  private scheduleAutoAdvanceIfNeeded(prevPhase: GameState['phase'], nextState: GameState): void {
    if (prevPhase === nextState.phase) return;
    this.clearAutoAdvance();

    if (!nextState.settings.autoAdvance) return;

    if (nextState.phase === 'phase2_reveal') {
      this.autoAdvanceTimeout = setTimeout(() => {
        if (!this.destroyed && this.state.phase === 'phase2_reveal') {
          this.setState(advanceFromReveal(this.state, Date.now()));
        }
      }, 7200);
    } else if (nextState.phase === 'round_result') {
      this.autoAdvanceTimeout = setTimeout(() => {
        if (!this.destroyed && this.state.phase === 'round_result') {
          this.setState(advanceFromRoundResult(this.state, Date.now()));
        }
      }, 4500);
    } else if (nextState.phase === 'survival_check') {
      this.autoAdvanceTimeout = setTimeout(() => {
        if (!this.destroyed && this.state.phase === 'survival_check') {
          this.setState(advanceFromSurvivalCheck(this.state, Date.now()));
        }
      }, 5500);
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
    this.state = nextState;
    this.emitState();
    this.scheduleAutoAdvanceIfNeeded(prevPhase, nextState);
  }

  private emitState(): void {
    this.callbacks.onStateChange(this.state);
    for (const [playerId, conn] of this.connections.entries()) {
      if (conn.open) {
        this.sendToConn(conn, {
          type: 'state',
          state: sanitizeStateForViewer(this.state, playerId),
        });
      }
    }
  }

  private sendToConn(conn: DataConnection, msg: HostToClientMessage): void {
    try {
      if (conn.open) {
        conn.send(msg);
      }
    } catch {
      // ignore closed socket race
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearAutoAdvance();
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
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
