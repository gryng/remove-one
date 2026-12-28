import { CardNumber, GameState } from '../game/types';

export const PEER_PREFIX = 'remove-one-room-';

export function roomCodeToPeerId(roomCode: string): string {
  return `${PEER_PREFIX}${roomCode.trim().toUpperCase()}`;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function getOrCreateLocalPlayerId(): string {
  const key = 'remove_one_player_id';
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(key, created);
    return created;
  } catch {
    return `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

export type ClientToHostMessage =
  | { type: 'join'; playerId: string; name: string }
  | { type: 'select_phase1'; playerId: string; cards: [CardNumber, CardNumber] }
  | { type: 'select_phase2'; playerId: string; chosenCard: CardNumber }
  | { type: 'ping' };

export type HostToClientMessage =
  | { type: 'state'; state: GameState }
  | { type: 'error'; message: string }
  | { type: 'kicked' }
  | { type: 'pong' };
