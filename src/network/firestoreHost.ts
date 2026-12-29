import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  Unsubscribe,
} from 'firebase/firestore';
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
  startGame,
  startPhase2,
  updateSettings,
} from '../game/engine';
import { CardNumber, GameSettings, GameState, PRESET_SETTINGS } from '../game/types';
import { db, ensureAnonymousAuth } from './firebase';

export interface FirestoreHostCallbacks {
  onStateChange: (state: GameState) => void;
  onStatusChange: (status: 'connecting' | 'open' | 'error', error?: string) => void;
}

interface ActionDocData {
  uid: string;
  playerId: string;
  type: 'join' | 'draft_phase1' | 'select_phase1' | 'draft_phase2' | 'select_phase2';
  name?: string;
  cards?: CardNumber[];
  chosenCard?: CardNumber | null;
  createdAt: number;
}

export class FirestoreHostController {
  private state: GameState;
  private callbacks: FirestoreHostCallbacks;
  private hostUid: string | null = null;
  private playerUids = new Map<string, string>(); // playerId -> Firebase Auth uid
  private draftsPhase1: Record<string, CardNumber[]> = {};
  private draftsPhase2: Record<string, CardNumber | null> = {};
  private processedActionIds = new Set<string>();
  private unsubActions: Unsubscribe | null = null;
  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private autoAdvanceTimeout: ReturnType<typeof setTimeout> | null = null;
  private lastAdvanceAt = 0;
  private destroyed = false;

  constructor(
    roomCode: string,
    callbacks: FirestoreHostCallbacks,
    initialSettings: GameSettings = { ...PRESET_SETTINGS.show },
    restoredState?: GameState,
  ) {
    this.state = restoredState
      ? {
          ...restoredState,
          players: restoredState.players.map((p) => ({ ...p, connected: true })),
        }
      : createInitialGameState(roomCode, initialSettings);
    this.callbacks = callbacks;
  }

  public getState(): GameState {
    return this.state;
  }

  public start(): void {
    this.initRoom().catch((err: unknown) => {
      if (this.destroyed) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Firebase ルームの作成に失敗しました。Firestore と匿名認証の設定を確認してください。';
      this.callbacks.onStatusChange('error', msg);
    });
  }

  private async initRoom(): Promise<void> {
    this.callbacks.onStatusChange('connecting');
    const uid = await ensureAnonymousAuth();
    if (this.destroyed) return;
    this.hostUid = uid;

    // Publish initial sanitized room document
    await this.syncRoomToFirestore();
    if (this.destroyed) return;

    // Listen for incoming player actions in real time
    const actionsRef = collection(db, 'remove_one_rooms', this.state.roomCode, 'actions');
    this.unsubActions = onSnapshot(
      actionsRef,
      (snapshot) => {
        if (this.destroyed) return;
        const added = snapshot
          .docChanges()
          .filter((change) => change.type === 'added')
          .map((change) => ({
            id: change.doc.id,
            ref: change.doc.ref,
            data: change.doc.data() as ActionDocData,
          }))
          .sort((a, b) => (a.data.createdAt ?? 0) - (b.data.createdAt ?? 0));

        for (const item of added) {
          if (this.processedActionIds.has(item.id)) continue;
          this.processedActionIds.add(item.id);
          this.handleAction(item.data);
          // Clean up processed action document asynchronously
          deleteDoc(item.ref).catch(() => {});
        }
      },
      (err) => {
        if (this.destroyed) return;
        this.callbacks.onStatusChange(
          'error',
          `Firestore 監視エラー (${err.code}): セキュリティルールが設定されているか確認してください。`,
        );
      },
    );

    if (!this.timerInterval) {
      this.timerInterval = setInterval(() => {
        this.checkPhaseTimer();
      }, 500);
    }

    this.callbacks.onStatusChange('open');
    this.callbacks.onStateChange(this.state);
  }

  private handleAction(action: ActionDocData): void {
    if (!action || typeof action !== 'object') return;
    if (action.uid && action.playerId) {
      this.playerUids.set(action.playerId, action.uid);
    }

    switch (action.type) {
      case 'join': {
        const next = addOrReconnectPlayer(
          this.state,
          action.playerId,
          action.name || 'Player',
          false,
        );
        if (next !== this.state) {
          this.setState(next);
        }
        // Ensure private/{playerId} doc exists immediately so guest can subscribe cleanly
        this.syncPrivateDocForPlayer(action.playerId);
        break;
      }
      case 'draft_phase1': {
        if (Array.isArray(action.cards)) {
          this.draftsPhase1[action.playerId] = action.cards;
        }
        break;
      }
      case 'select_phase1': {
        if (Array.isArray(action.cards) && action.cards.length === 2) {
          delete this.draftsPhase1[action.playerId];
          this.setState(
            selectPhase1Cards(
              this.state,
              action.playerId,
              [action.cards[0], action.cards[1]],
              Date.now(),
            ),
          );
          this.syncPrivateDocForPlayer(action.playerId);
        }
        break;
      }
      case 'draft_phase2': {
        this.draftsPhase2[action.playerId] = action.chosenCard ?? null;
        break;
      }
      case 'select_phase2': {
        if (typeof action.chosenCard === 'number') {
          delete this.draftsPhase2[action.playerId];
          this.setState(
            selectPhase2Card(this.state, action.playerId, action.chosenCard as CardNumber),
          );
          this.syncPrivateDocForPlayer(action.playerId);
        }
        break;
      }
    }
  }

  // --- Host-local actions ---

  public joinAsHostPlayer(playerId: string, name: string): void {
    this.setState(addOrReconnectPlayer(this.state, playerId, name, true));
  }

  public leaveAsHostPlayer(playerId: string): void {
    this.setState(removePlayerFromLobby(this.state, playerId));
  }

  public kickPlayer(playerId: string): void {
    this.playerUids.delete(playerId);
    const privRef = doc(db, 'remove_one_rooms', this.state.roomCode, 'private', playerId);
    deleteDoc(privRef).catch(() => {});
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

  private scheduleAutoAdvanceIfNeeded(
    prevPhase: GameState['phase'],
    nextState: GameState,
  ): void {
    if (prevPhase === nextState.phase) return;
    this.clearAutoAdvance();

    if (!nextState.settings.autoAdvance) return;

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
    this.callbacks.onStateChange(this.state);
    this.syncRoomToFirestore().catch(() => {});
    if (prevPhase !== nextState.phase) {
      // Sync private docs for all remote players when phase changes (e.g. new round clears selections)
      for (const playerId of this.playerUids.keys()) {
        this.syncPrivateDocForPlayer(playerId);
      }
    }
    this.scheduleAutoAdvanceIfNeeded(prevPhase, nextState);
  }

  private async syncRoomToFirestore(): Promise<void> {
    if (!this.hostUid || this.destroyed) return;
    const roomRef = doc(db, 'remove_one_rooms', this.state.roomCode);
    const publicState = JSON.parse(
      JSON.stringify(sanitizeStateForViewer(this.state, null)),
    ) as GameState;
    await setDoc(roomRef, {
      hostUid: this.hostUid,
      roomCode: this.state.roomCode,
      state: publicState,
      updatedAt: Date.now(),
    });
  }

  private syncPrivateDocForPlayer(playerId: string): void {
    if (!this.hostUid || this.destroyed) return;
    const uid = this.playerUids.get(playerId);
    const player = this.state.players.find((p) => p.id === playerId);
    if (!uid || !player) return;

    const privRef = doc(db, 'remove_one_rooms', this.state.roomCode, 'private', playerId);
    setDoc(privRef, {
      uid,
      selectedTwo: player.selectedTwo,
      chosenCard: player.chosenCard,
      removedCard: player.removedCard,
      updatedAt: Date.now(),
    }).catch(() => {});
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearAutoAdvance();
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.unsubActions) {
      this.unsubActions();
      this.unsubActions = null;
    }
  }
}
