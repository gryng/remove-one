import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { CardNumber, GameState } from '../game/types';
import { db, ensureAnonymousAuth } from './firebase';
import { normalizeRoomCode } from './protocol';

export type ClientConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error'
  | 'kicked';

export interface FirestoreClientCallbacks {
  onStateChange: (state: GameState) => void;
  onStatusChange: (status: ClientConnectionStatus, message?: string) => void;
}

interface PrivateSelectionDoc {
  uid: string;
  selectedTwo: [CardNumber, CardNumber] | null;
  chosenCard: CardNumber | null;
  removedCard: CardNumber | null;
}

export class FirestoreClientController {
  private roomCode: string;
  private playerId: string;
  private playerName: string;
  private callbacks: FirestoreClientCallbacks;
  private uid: string | null = null;
  private destroyed = false;
  private joinedOnce = false;

  private latestPublicState: GameState | null = null;
  private latestPrivate: PrivateSelectionDoc | null = null;
  private localSelectedTwo: [CardNumber, CardNumber] | null = null;
  private localChosenCard: CardNumber | null = null;
  private localRemovedCard: CardNumber | null = null;

  private unsubRoom: Unsubscribe | null = null;
  private unsubPrivate: Unsubscribe | null = null;

  constructor(
    roomCode: string,
    playerId: string,
    playerName: string,
    callbacks: FirestoreClientCallbacks,
  ) {
    this.roomCode = normalizeRoomCode(roomCode);
    this.playerId = playerId;
    this.playerName = playerName;
    this.callbacks = callbacks;
  }

  public connect(): void {
    this.initClient().catch((err: unknown) => {
      if (this.destroyed) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Firebase への接続に失敗しました。通信環境を確認してください。';
      this.callbacks.onStatusChange('error', msg);
    });
  }

  private async initClient(): Promise<void> {
    this.callbacks.onStatusChange('connecting', `ルーム ${this.roomCode} に接続中...`);
    const uid = await ensureAnonymousAuth();
    if (this.destroyed) return;
    this.uid = uid;

    const roomRef = doc(db, 'remove_one_rooms', this.roomCode);
    const snap = await getDoc(roomRef);
    if (this.destroyed) return;

    if (!snap.exists()) {
      this.callbacks.onStatusChange(
        'error',
        `ルーム「${this.roomCode}」が見つかりません。ホスト画面のルームコードを確認してください。`,
      );
      return;
    }

    const initialData = snap.data() as { state?: GameState };
    const existingState = initialData?.state;
    if (
      existingState &&
      existingState.phase !== 'lobby' &&
      !existingState.players.some((p) => p.id === this.playerId)
    ) {
      this.callbacks.onStatusChange('error', 'ゲーム進行中のため途中参加できません。');
      return;
    }
    if (
      existingState &&
      existingState.phase === 'lobby' &&
      existingState.players.length >= 8 &&
      !existingState.players.some((p) => p.id === this.playerId)
    ) {
      this.callbacks.onStatusChange('error', 'ルームが満員（最大8人）です。');
      return;
    }

    // Subscribe to public room state
    this.unsubRoom = onSnapshot(
      roomRef,
      (docSnap) => {
        if (this.destroyed) return;
        if (!docSnap.exists()) {
          this.callbacks.onStatusChange('error', 'ホストがルームを終了しました。');
          return;
        }
        const data = docSnap.data() as { state?: GameState };
        if (!data?.state) return;

        const prevPhase = this.latestPublicState?.phase;
        if (prevPhase && prevPhase !== data.state.phase && data.state.phase === 'phase1_select') {
          this.localSelectedTwo = null;
          this.localChosenCard = null;
          this.localRemovedCard = null;
        }

        const amInRoom = data.state.players.some((p) => p.id === this.playerId);
        if (amInRoom) {
          this.joinedOnce = true;
          this.callbacks.onStatusChange('connected');
          this.ensurePrivateListener();
        } else if (this.joinedOnce && data.state.phase === 'lobby') {
          // Player was kicked from lobby by host
          this.destroyed = true;
          this.callbacks.onStatusChange('kicked', 'ホストによりルームから退出されました。');
          return;
        }

        this.latestPublicState = data.state;
        this.emitMergedState();
      },
      (err) => {
        if (this.destroyed) return;
        this.callbacks.onStatusChange(
          'error',
          `Firestore 接続エラー (${err.code})`,
        );
      },
    );

    // Send join action to host
    await this.pushAction({
      type: 'join',
      name: this.playerName,
    });
  }

  private ensurePrivateListener(): void {
    if (this.unsubPrivate || this.destroyed) return;
    const privRef = doc(db, 'remove_one_rooms', this.roomCode, 'private', this.playerId);
    this.unsubPrivate = onSnapshot(
      privRef,
      (privSnap) => {
        if (this.destroyed) return;
        if (privSnap.exists()) {
          this.latestPrivate = privSnap.data() as PrivateSelectionDoc;
          this.emitMergedState();
        }
      },
      () => {
        // Ignore transient permission errors before private doc creation
        this.unsubPrivate = null;
      },
    );
  }

  private emitMergedState(): void {
    if (!this.latestPublicState) return;
    const merged: GameState = {
      ...this.latestPublicState,
      players: this.latestPublicState.players.map((p) => {
        if (p.id !== this.playerId) return p;
        return {
          ...p,
          selectedTwo: p.selectedTwo ?? this.latestPrivate?.selectedTwo ?? this.localSelectedTwo,
          chosenCard: p.chosenCard ?? this.latestPrivate?.chosenCard ?? this.localChosenCard,
          removedCard: p.removedCard ?? this.latestPrivate?.removedCard ?? this.localRemovedCard,
        };
      }),
    };
    this.callbacks.onStateChange(merged);
  }

  public draftPhase1(cards: CardNumber[]): void {
    this.pushAction({ type: 'draft_phase1', cards }).catch(() => {});
  }

  public selectPhase1(cards: [CardNumber, CardNumber]): void {
    const sorted: [CardNumber, CardNumber] = cards[0] < cards[1] ? [cards[0], cards[1]] : [cards[1], cards[0]];
    this.localSelectedTwo = sorted;
    this.pushAction({ type: 'select_phase1', cards: sorted }).catch(() => {});
  }

  public draftPhase2(chosenCard: CardNumber | null): void {
    this.pushAction({ type: 'draft_phase2', chosenCard }).catch(() => {});
  }

  public selectPhase2(chosenCard: CardNumber): void {
    this.localChosenCard = chosenCard;
    if (this.localSelectedTwo) {
      this.localRemovedCard =
        chosenCard === this.localSelectedTwo[0]
          ? this.localSelectedTwo[1]
          : this.localSelectedTwo[0];
    }
    this.pushAction({ type: 'select_phase2', chosenCard }).catch(() => {});
  }

  private async pushAction(payload: Record<string, unknown>): Promise<void> {
    if (this.destroyed || !this.uid) return;
    const actionsRef = collection(db, 'remove_one_rooms', this.roomCode, 'actions');
    await addDoc(actionsRef, {
      ...payload,
      uid: this.uid,
      playerId: this.playerId,
      createdAt: Date.now(),
    });
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.unsubRoom) {
      this.unsubRoom();
      this.unsubRoom = null;
    }
    if (this.unsubPrivate) {
      this.unsubPrivate();
      this.unsubPrivate = null;
    }
  }
}
