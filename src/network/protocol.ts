import { CardNumber, GameState } from '../game/types';

export const PEER_PREFIX = 'remove-one-room-';

export const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export const PEER_OPTIONS = {
  debug: 1,
  config: {
    iceServers: ICE_SERVERS,
    iceCandidatePoolSize: 4,
  },
};

/**
 * Normalizes room code input (converts full-width alphanumerics from Japanese Android IMEs,
 * strips spaces/symbols, uppercases).
 */
export function normalizeRoomCode(raw: string): string {
  return raw
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
    )
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function roomCodeToPeerId(roomCode: string): string {
  return `${PEER_PREFIX}${normalizeRoomCode(roomCode)}`;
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
  | { type: 'draft_phase1'; playerId: string; cards: CardNumber[] }
  | { type: 'select_phase1'; playerId: string; cards: [CardNumber, CardNumber] }
  | { type: 'draft_phase2'; playerId: string; chosenCard: CardNumber | null }
  | { type: 'select_phase2'; playerId: string; chosenCard: CardNumber }
  | { type: 'ping' };

export type HostToClientMessage =
  | { type: 'state'; state: GameState }
  | { type: 'error'; message: string }
  | { type: 'kicked' }
  | { type: 'pong' };

const HOST_SESSION_KEY = 'remove_one_host_session_v1';
const HOST_SESSION_TTL_MS = 6 * 60 * 60 * 1000;

export interface StoredHostSession {
  state: GameState;
  hostJoinedAsPlayer: boolean;
  hostViewTab: 'board' | 'player';
  savedAt: number;
}

export function saveHostSession(session: Omit<StoredHostSession, 'savedAt'>): void {
  try {
    const payload: StoredHostSession = { ...session, savedAt: Date.now() };
    localStorage.setItem(HOST_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function loadHostSession(): StoredHostSession | null {
  try {
    const raw = localStorage.getItem(HOST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredHostSession;
    if (!parsed?.state?.roomCode || Date.now() - parsed.savedAt > HOST_SESSION_TTL_MS) {
      localStorage.removeItem(HOST_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearHostSession(): void {
  try {
    localStorage.removeItem(HOST_SESSION_KEY);
  } catch {
    // ignore
  }
}

const GUEST_SESSION_KEY = 'remove_one_guest_session_v1';
const GUEST_SESSION_TTL_MS = 4 * 60 * 60 * 1000;

export interface StoredGuestSession {
  roomCode: string;
  playerName: string;
  savedAt: number;
}

export function saveGuestSession(roomCode: string, playerName: string): void {
  try {
    const payload: StoredGuestSession = {
      roomCode: normalizeRoomCode(roomCode),
      playerName: playerName.trim(),
      savedAt: Date.now(),
    };
    localStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function loadGuestSession(): StoredGuestSession | null {
  try {
    const raw = localStorage.getItem(GUEST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredGuestSession;
    if (!parsed?.roomCode || !parsed?.playerName || Date.now() - parsed.savedAt > GUEST_SESSION_TTL_MS) {
      localStorage.removeItem(GUEST_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearGuestSession(): void {
  try {
    localStorage.removeItem(GUEST_SESSION_KEY);
  } catch {
    // ignore
  }
}
