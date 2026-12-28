export type CardNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const ALL_CARDS: readonly CardNumber[] = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export const ROUNDS_PER_SET = 6;

export type GameMode = 'survival' | 'points';

export type RulePreset = 'show' | 'quick' | 'custom';

export type TiebreakRule = 'sudden_death' | 'random' | 'carry_over';

export type GamePhase =
  | 'lobby'
  | 'phase1_select'
  | 'phase1_reveal'
  | 'phase2_select'
  | 'phase2_reveal'
  | 'round_result'
  | 'survival_check'
  | 'finished';

export interface GameSettings {
  preset: RulePreset;
  mode: GameMode;
  /** In survival mode, trigger a survival check every N rounds (default 3). */
  survivalInterval: number;
  /** In points mode, end the game after N rounds (default 6). */
  totalRounds: number;
  /** Phase 1 timer in seconds (0 = disabled). */
  phase1TimerSec: number;
  /** Phase 2 timer in seconds (0 = disabled). */
  phase2TimerSec: number;
  /** Automatically advance after reveal/result pauses. */
  autoAdvance: boolean;
  /** Show each player's used cards to help card counting. */
  showCardCounting: boolean;
  /** How to resolve an exact tie on points, tokens, and lastWinRound. */
  tiebreakRule: TiebreakRule;
}

export const PRESET_SETTINGS: Record<Exclude<RulePreset, 'custom'>, GameSettings> = {
  show: {
    preset: 'show',
    mode: 'survival',
    survivalInterval: 3,
    totalRounds: 18,
    phase1TimerSec: 60,
    phase2TimerSec: 90,
    autoAdvance: false,
    showCardCounting: false,
    tiebreakRule: 'sudden_death',
  },
  quick: {
    preset: 'quick',
    mode: 'points',
    survivalInterval: 3,
    totalRounds: 6,
    phase1TimerSec: 45,
    phase2TimerSec: 60,
    autoAdvance: true,
    showCardCounting: true,
    tiebreakRule: 'random',
  },
};

export type PlayerStatus = 'active' | 'survived' | 'eliminated';

export interface PlayerState {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  status: PlayerStatus;
  survivedOrder: number | null;
  survivedAtRound: number | null;
  /** Points in the current survival cycle (reset to 0 after each survival check in survival mode). */
  points: number;
  /** Cumulative points across the entire match (for post-game log). */
  totalPoints: number;
  /** Victory tokens (persist across survival resets). */
  tokens: number;
  /** Most recent round number won (used for tiebreak #2). */
  lastWinRound: number | null;
  /** Cards played and discarded in the current 6-round set. */
  usedCards: CardNumber[];
  /** Card removed in the previous round; unavailable for 1 round. */
  frozenCard: CardNumber | null;
  /** Phase 1 selection (2 cards). Null if not yet selected or masked. */
  selectedTwo: [CardNumber, CardNumber] | null;
  /** Whether the player has locked in Phase 1 selection. */
  hasSelectedPhase1: boolean;
  /** Phase 2 selection (1 card to play). Null if not yet selected or masked. */
  chosenCard: CardNumber | null;
  /** The other card from selectedTwo that was removed. */
  removedCard: CardNumber | null;
  /** Whether the player has locked in Phase 2 selection. */
  hasSelectedPhase2: boolean;
}

export interface RoundPlayerEntry {
  playerId: string;
  playerName: string;
  selectedTwo: [CardNumber, CardNumber];
  chosenCard: CardNumber;
  removedCard: CardNumber;
  isClashed: boolean;
  isWinner: boolean;
  pointsEarned: number;
}

export interface RoundResult {
  round: number;
  setNumber: number;
  roundInSet: number;
  isSuddenDeath: boolean;
  entries: RoundPlayerEntry[];
  clashedNumbers: CardNumber[];
  winnerId: string | null;
  winnerName: string | null;
  winningCard: CardNumber | null;
}

export interface SurvivalCheckResult {
  round: number;
  survivedPlayerId: string | null;
  survivedPlayerName: string | null;
  reason: 'points' | 'tokens' | 'last_win' | 'sudden_death' | 'random' | 'carry_over';
  tiedPlayerIds: string[];
  standings: Array<{
    playerId: string;
    playerName: string;
    points: number;
    tokens: number;
    lastWinRound: number | null;
  }>;
}

export interface RoundLogEntry extends RoundResult {
  survivalCheck?: SurvivalCheckResult;
}

export interface GameState {
  roomCode: string;
  phase: GamePhase;
  settings: GameSettings;
  players: PlayerState[];
  /** 1-indexed round number. */
  round: number;
  /** 1-indexed set number (every 6 rounds). */
  setNumber: number;
  /** 1..6 within the current set. */
  roundInSet: number;
  /** True when currently running an isolated 1-round sudden death tiebreaker. */
  isSuddenDeath: boolean;
  /** Player IDs participating in the current sudden death tiebreaker. */
  suddenDeathPlayerIds: string[];
  /** Timestamp (ms) when the current phase timer expires, or null if no timer. */
  phaseEndsAt: number | null;
  /** Result of the most recently resolved round. */
  lastRoundResult: RoundResult | null;
  /** Result of the most recent survival check. */
  lastSurvivalResult: SurvivalCheckResult | null;
  /** Full match history for the post-game review log. */
  logs: RoundLogEntry[];
  /** True when the hand was just reset at the start of this round. */
  handJustReset: boolean;
}
