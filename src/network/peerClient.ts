import Peer, { DataConnection } from 'peerjs';
import { CardNumber, GameState } from '../game/types';
import {
  ClientToHostMessage,
  HostToClientMessage,
  normalizeRoomCode,
  PEER_OPTIONS,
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
  onStatusChange: (status: ClientConnectionStatus, message?: string) => void;
}

export class PeerClientController {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private roomCode: string;
  private playerId: string;
  private playerName: string;
  private callbacks: PeerClientCallbacks;
  private destroyed = false;
  private hasReceivedState = false;
  private attemptCount = 0;
  private lastPongAt = Date.now();

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private handshakeTimer: ReturnType<typeof setTimeout> | null = null;
  private joinRetryInterval: ReturnType<typeof setInterval> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private boundResumeCheck: (() => void) | null = null;

  constructor(
    roomCode: string,
    playerId: string,
    playerName: string,
    callbacks: PeerClientCallbacks,
  ) {
    this.roomCode = normalizeRoomCode(roomCode);
    this.playerId = playerId;
    this.playerName = playerName;
    this.callbacks = callbacks;

    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      this.boundResumeCheck = () => {
        if (this.destroyed) return;
        if (document.visibilityState === 'visible') {
          this.verifyConnectionOnResume();
        }
      };
      document.addEventListener('visibilitychange', this.boundResumeCheck);
      window.addEventListener('online', this.boundResumeCheck);
    }
  }

  private verifyConnectionOnResume(): void {
    if (this.destroyed) return;
    if (!this.conn || !this.conn.open) {
      this.scheduleReconnect('画面復帰を検知しました。再接続中...');
      return;
    }
    const dc = (this.conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
    if (dc && dc.readyState !== 'open') {
      this.scheduleReconnect('接続が切断されていました。再接続中...');
      return;
    }
    // Probe host immediately on wake; if pong doesn't arrive within 3.5s, reconnect
    const probeSentAt = Date.now();
    this.send({ type: 'ping' });
    setTimeout(() => {
      if (!this.destroyed && this.lastPongAt < probeSentAt) {
        this.scheduleReconnect('ホスト応答なし。自動再接続中...');
      }
    }, 3500);
  }

  public connect(): void {
    if (this.destroyed) return;
    this.clearTimers();
    this.attemptCount += 1;
    this.lastPongAt = Date.now();
    this.callbacks.onStatusChange(
      'connecting',
      `ルーム ${this.roomCode} に接続中...（サーバー接続）`,
    );

    const peer = new Peer(PEER_OPTIONS);
    this.peer = peer;

    // Timeout if signaling server itself doesn't open within 9 seconds
    this.handshakeTimer = setTimeout(() => {
      if (!this.destroyed && !peer.open) {
        this.scheduleReconnect('サーバーへの接続がタイムアウトしました。再試行中...');
      }
    }, 9000);

    peer.on('open', () => {
      if (this.destroyed) return;
      this.clearHandshakeTimer();
      this.openConnectionToHost();
    });

    peer.on('disconnected', () => {
      if (this.destroyed || peer.destroyed) return;
      if (!this.conn?.open) {
        this.scheduleReconnect('シグナリング接続が切れました。再接続中...');
      }
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      if (err.type === 'peer-unavailable') {
        if (this.attemptCount < 3) {
          this.scheduleReconnect(
            `ルーム「${this.roomCode}」を探しています（再試行 ${this.attemptCount}/3）...`,
          );
          return;
        }
        this.clearTimers();
        this.callbacks.onStatusChange(
          'error',
          `ルーム「${this.roomCode}」が見つかりません。ホスト画面のルームコードを確認してください。`,
        );
      } else {
        this.scheduleReconnect(`通信エラー (${err.type})。再接続中...`);
      }
    });

    // Gentle 4s keepalive ping (proven time-auction pattern) + 22s silence watchdog
    this.pingTimer = setInterval(() => {
      if (this.destroyed) return;
      if (this.conn?.open) {
        if (
          this.hasReceivedState &&
          typeof document !== 'undefined' &&
          document.visibilityState === 'visible' &&
          Date.now() - this.lastPongAt > 22000
        ) {
          this.scheduleReconnect('通信が途絶えました。自動再接続中...');
          return;
        }
        this.send({ type: 'ping' });
      }
    }, 4000);
  }

  private openConnectionToHost(): void {
    if (!this.peer || this.destroyed) return;
    this.clearHandshakeTimer();

    this.callbacks.onStatusChange(
      'connecting',
      `ルーム ${this.roomCode} と接続中...`,
    );

    const hostPeerId = roomCodeToPeerId(this.roomCode);
    // Match time-auction's proven default reliable DataConnection options
    const conn = this.peer.connect(hostPeerId, {
      reliable: true,
    });
    this.conn = conn;

    // Monitor underlying RTCPeerConnection ICE state for fast failure detection on iOS Safari
    const pc = (conn as unknown as { peerConnection?: RTCPeerConnection }).peerConnection;
    if (pc) {
      const onIceChange = () => {
        if (this.destroyed || this.conn !== conn) return;
        const iceState = pc.iceConnectionState;
        if (!conn.open) {
          this.callbacks.onStatusChange(
            'connecting',
            `ルーム ${this.roomCode} と接続中... (ICE: ${iceState})`,
          );
        }
        if (iceState === 'failed') {
          try {
            conn.close();
          } catch {
            // ignore
          }
          if (this.attemptCount >= 3) {
            this.clearTimers();
            this.callbacks.onStatusChange(
              'error',
              `P2P接続が確立できませんでした (ICE: failed)。iPhoneとホストが同じWi-Fiに接続しているか、Safariの「iCloudプライベートリレー / IPアドレスを非公開」がONになっていないか確認してください。`,
            );
          } else {
            this.scheduleReconnect(
              `P2P経路を再探索中 (ICE: failed / ${this.attemptCount}/3)...`,
            );
          }
        }
      };
      pc.addEventListener('iceconnectionstatechange', onIceChange);
    }

    // 12s handshake timeout (matching time-auction) with automatic retry
    this.handshakeTimer = setTimeout(() => {
      if (this.destroyed || this.conn !== conn) return;
      if (!conn.open) {
        const iceState = pc?.iceConnectionState ?? 'unknown';
        try {
          conn.close();
        } catch {
          // ignore
        }
        if (this.attemptCount >= 3) {
          this.callbacks.onStatusChange(
            'error',
            `ルーム「${this.roomCode}」へ接続できませんでした (ICE: ${iceState})。同じWi-Fiに接続しているか、Safariの「IPアドレスを非公開」設定を確認してください。`,
          );
        } else {
          this.scheduleReconnect(
            `ホストへ接続しています (ICE: ${iceState} / 再試行 ${this.attemptCount}/3)...`,
          );
        }
      }
    }, 12000);

    conn.on('open', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.clearHandshakeTimer();
      this.hasReceivedState = false;
      this.callbacks.onStatusChange('connecting', 'ルームへ参加リクエスト送信中...');

      const sendJoin = () => {
        this.send({
          type: 'join',
          playerId: this.playerId,
          name: this.playerName,
        });
      };

      sendJoin();

      // Retry join every 1.5s until the first state packet arrives from host
      let joinRetries = 0;
      this.clearJoinRetry();
      this.joinRetryInterval = setInterval(() => {
        if (this.destroyed || this.hasReceivedState) {
          this.clearJoinRetry();
          return;
        }
        joinRetries += 1;
        if (joinRetries >= 5) {
          this.clearJoinRetry();
          this.scheduleReconnect('ホストから応答がありません。再接続中...');
          return;
        }
        sendJoin();
      }, 1500);
    });

    conn.on('data', (raw) => {
      const msg = raw as HostToClientMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      switch (msg.type) {
        case 'state':
          this.hasReceivedState = true;
          this.attemptCount = 0;
          this.lastPongAt = Date.now();
          this.clearJoinRetry();
          this.clearHandshakeTimer();
          this.callbacks.onStatusChange('connected');
          this.callbacks.onStateChange(msg.state);
          break;
        case 'error':
          this.clearTimers();
          this.callbacks.onStatusChange('error', msg.message);
          break;
        case 'kicked':
          this.destroyed = true;
          this.clearTimers();
          this.callbacks.onStatusChange('kicked', 'ホストによりルームから退出されました。');
          break;
        case 'pong':
          this.lastPongAt = Date.now();
          break;
      }
    });

    conn.on('close', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.scheduleReconnect('ホストとの接続が切れました。再接続中...');
    });

    conn.on('error', () => {
      if (this.destroyed || this.conn !== conn) return;
      this.scheduleReconnect('接続エラーが発生しました。再接続中...');
    });
  }

  private scheduleReconnect(reason: string): void {
    if (this.destroyed || this.reconnectTimer) return;
    this.clearHandshakeTimer();
    this.clearJoinRetry();
    this.callbacks.onStatusChange('reconnecting', reason);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.destroyed) return;
      try {
        this.conn?.close();
      } catch {
        // ignore
      }
      this.conn = null;

      // Reuse healthy open Peer (matches time-auction) to avoid PeerJS cloud rate limits on shared Wi-Fi
      if (this.peer && !this.peer.destroyed && !this.peer.disconnected && this.peer.open) {
        this.attemptCount += 1;
        this.openConnectionToHost();
        return;
      }

      try {
        this.peer?.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
      this.connect();
    }, 1800);
  }

  public draftPhase1(cards: CardNumber[]): void {
    this.send({
      type: 'draft_phase1',
      playerId: this.playerId,
      cards,
    });
  }

  public selectPhase1(cards: [CardNumber, CardNumber]): void {
    this.send({
      type: 'select_phase1',
      playerId: this.playerId,
      cards,
    });
  }

  public draftPhase2(chosenCard: CardNumber | null): void {
    this.send({
      type: 'draft_phase2',
      playerId: this.playerId,
      chosenCard,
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
      const dc = (this.conn as unknown as { dataChannel?: RTCDataChannel } | null)?.dataChannel;
      if (this.conn?.open && (!dc || dc.readyState === 'open')) {
        this.conn.send(msg);
      }
    } catch {
      // will reconnect on close
    }
  }

  private clearHandshakeTimer(): void {
    if (this.handshakeTimer) {
      clearTimeout(this.handshakeTimer);
      this.handshakeTimer = null;
    }
  }

  private clearJoinRetry(): void {
    if (this.joinRetryInterval) {
      clearInterval(this.joinRetryInterval);
      this.joinRetryInterval = null;
    }
  }

  private clearTimers(): void {
    this.clearHandshakeTimer();
    this.clearJoinRetry();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearTimers();
    if (this.boundResumeCheck && typeof window !== 'undefined' && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.boundResumeCheck);
      window.removeEventListener('online', this.boundResumeCheck);
      this.boundResumeCheck = null;
    }
    try {
      this.conn?.close();
    } catch {
      // ignore
    }
    this.conn = null;
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
  }
}
