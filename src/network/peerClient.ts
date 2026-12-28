import Peer, { DataConnection } from 'peerjs';
import { CardNumber, GameState } from '../game/types';
import {
  ClientToHostMessage,
  HostToClientMessage,
  roomCodeToPeerId,
} from './protocol';

export type ClientConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error'
  | 'kicked';

export interface PeerClientCallbacks {
  onStateChange: (state: GameState) => void;
  onStatusChange: (status: ClientConnectionStatus, error?: string) => void;
}

export class PeerClientController {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private roomCode: string;
  private playerId: string;
  private playerName: string;
  private callbacks: PeerClientCallbacks;
  private destroyed = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    roomCode: string,
    playerId: string,
    playerName: string,
    callbacks: PeerClientCallbacks,
  ) {
    this.roomCode = roomCode.trim().toUpperCase();
    this.playerId = playerId;
    this.playerName = playerName;
    this.callbacks = callbacks;
  }

  public connect(): void {
    if (this.destroyed) return;
    this.callbacks.onStatusChange('connecting');

    const peer = new Peer({ debug: 1 });
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) return;
      this.openConnectionToHost();
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      if (err.type === 'peer-unavailable') {
        this.callbacks.onStatusChange(
          'error',
          `ルーム「${this.roomCode}」が見つかりません。ホスト画面のルームコードを確認してください。`,
        );
      } else {
        this.scheduleReconnect(`通信エラー: ${err.message || err.type}`);
      }
    });

    this.pingTimer = setInterval(() => {
      if (this.conn?.open) {
        this.send({ type: 'ping' });
      }
    }, 15000);
  }

  private openConnectionToHost(): void {
    if (!this.peer || this.destroyed) return;
    const hostPeerId = roomCodeToPeerId(this.roomCode);
    const conn = this.peer.connect(hostPeerId, { reliable: true });
    this.conn = conn;

    conn.on('open', () => {
      if (this.destroyed) return;
      this.callbacks.onStatusChange('connected');
      this.send({
        type: 'join',
        playerId: this.playerId,
        name: this.playerName,
      });
    });

    conn.on('data', (raw) => {
      const msg = raw as HostToClientMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      switch (msg.type) {
        case 'state':
          this.callbacks.onStateChange(msg.state);
          break;
        case 'error':
          this.callbacks.onStatusChange('error', msg.message);
          break;
        case 'kicked':
          this.destroyed = true;
          this.callbacks.onStatusChange('kicked', 'ホストによりルームから退出されました。');
          break;
        case 'pong':
          break;
      }
    });

    conn.on('close', () => {
      if (this.destroyed) return;
      this.scheduleReconnect('ホストとの接続が切れました。再接続中...');
    });

    conn.on('error', () => {
      if (this.destroyed) return;
      this.scheduleReconnect('接続エラーが発生しました。再接続中...');
    });
  }

  private scheduleReconnect(reason: string): void {
    if (this.destroyed || this.reconnectTimer) return;
    this.callbacks.onStatusChange('reconnecting', reason);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed) return;
      if (this.peer && !this.peer.destroyed && this.peer.open) {
        this.openConnectionToHost();
      } else {
        this.peer?.destroy();
        this.connect();
      }
    }, 2500);
  }

  public selectPhase1(cards: [CardNumber, CardNumber]): void {
    this.send({
      type: 'select_phase1',
      playerId: this.playerId,
      cards,
    });
  }

  public selectPhase2(chosenCard: CardNumber): void {
    this.send({
      type: 'select_phase2',
      playerId: this.playerId,
      chosenCard,
    });
  }

  private send(msg: ClientToHostMessage): void {
    try {
      if (this.conn?.open) {
        this.conn.send(msg);
      }
    } catch {
      // will reconnect on close
    }
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.conn?.close();
    this.conn = null;
    this.peer?.destroy();
    this.peer = null;
  }
}
