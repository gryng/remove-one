import {
  ALL_CARDS,
  CardNumber,
  GameSettings,
  GameState,
  PlayerState,
  PRESET_SETTINGS,
  RoundLogEntry,
  RoundPlayerEntry,
  RoundResult,
  ROUNDS_PER_SET,
  SurvivalCheckResult,
} from './types';

export type RngFn = () => number;

export function createInitialPlayer(
  id: string,
  name: string,
  isHost = false,
): PlayerState {
  return {
    id,
    name: name.trim() || 'Player',
    isHost,
    connected: true,
    status: 'active',
    survivedOrder: null,
    survivedAtRound: null,
    points: 0,
    totalPoints: 0,
    tokens: 0,
    lastWinRound: null,
    usedCards: [],
    frozenCard: null,
    selectedTwo: null,
    hasSelectedPhase1: false,
    chosenCard: null,
    removedCard: null,
    hasSelectedPhase2: false,
  };
}

export function createInitialGameState(
  roomCode: string,
  settings: GameSettings = { ...PRESET_SETTINGS.show },
): GameState {
  return {
    roomCode,
    phase: 'lobby',
    settings: { ...settings },
    players: [],
    round: 0,
    setNumber: 1,
    roundInSet: 0,
    isSuddenDeath: false,
    suddenDeathPlayerIds: [],
    phaseEndsAt: null,
    lastRoundResult: null,
    lastSurvivalResult: null,
    logs: [],
    handJustReset: false,
  };
}

export function getParticipatingPlayers(state: GameState): PlayerState[] {
  if (state.isSuddenDeath) {
    const idSet = new Set(state.suddenDeathPlayerIds);
    return state.players.filter((p) => idSet.has(p.id));
  }
  return state.players.filter((p) => p.status === 'active');
}

export function getAvailableCards(
  player: PlayerState,
  isSuddenDeath = false,
): CardNumber[] {
  if (isSuddenDeath) {
    return [...ALL_CARDS];
  }
  const usedSet = new Set(player.usedCards);
  return ALL_CARDS.filter(
    (card) => !usedSet.has(card) && player.frozenCard !== card,
  );
}

export function addOrReconnectPlayer(
  state: GameState,
  id: string,
  name: string,
  isHost = false,
): GameState {
  const existing = state.players.find((p) => p.id === id);
  if (existing) {
    return {
      ...state,
      players: state.players.map((p) =>
        p.id === id
          ? {
              ...p,
              connected: true,
              name: state.phase === 'lobby' && name.trim() ? name.trim() : p.name,
            }
          : p,
      ),
    };
  }
  if (state.phase !== 'lobby') {
    // Cannot join mid-game as a brand new player
    return state;
  }
  if (state.players.length >= 8) {
    return state;
  }
  return {
    ...state,
    players: [...state.players, createInitialPlayer(id, name, isHost)],
  };
}

export function setPlayerConnected(
  state: GameState,
  playerId: string,
  connected: boolean,
): GameState {
  return {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? { ...p, connected } : p,
    ),
  };
}

export function removePlayerFromLobby(
  state: GameState,
  playerId: string,
): GameState {
  if (state.phase !== 'lobby') return state;
  return {
    ...state,
    players: state.players.filter((p) => p.id !== playerId),
  };
}

export function updateSettings(
  state: GameState,
  partial: Partial<GameSettings>,
): GameState {
  if (state.phase !== 'lobby') return state;
  return {
    ...state,
    settings: {
      ...state.settings,
      ...partial,
    },
  };
}

function resetRoundSelections(players: PlayerState[]): PlayerState[] {
  return players.map((p) => ({
    ...p,
    selectedTwo: null,
    hasSelectedPhase1: false,
    chosenCard: null,
    removedCard: null,
    hasSelectedPhase2: false,
  }));
}

export function startGame(state: GameState, now = Date.now()): GameState {
  if (state.phase !== 'lobby') return state;
  if (state.players.length < 2) return state;

  const resetPlayers = state.players.map((p) => ({
    ...createInitialPlayer(p.id, p.name, p.isHost),
    connected: p.connected,
  }));

  return {
    ...state,
    phase: 'phase1_select',
    players: resetPlayers,
    round: 1,
    setNumber: 1,
    roundInSet: 1,
    isSuddenDeath: false,
    suddenDeathPlayerIds: [],
    phaseEndsAt:
      state.settings.phase1TimerSec > 0
        ? now + state.settings.phase1TimerSec * 1000
        : null,
    lastRoundResult: null,
    lastSurvivalResult: null,
    logs: [],
    handJustReset: false,
  };
}

export function selectPhase1Cards(
  state: GameState,
  playerId: string,
  cards: [CardNumber, CardNumber],
  now = Date.now(),
): GameState {
  if (state.phase !== 'phase1_select') return state;

  const participants = getParticipatingPlayers(state);
  const player = participants.find((p) => p.id === playerId);
  if (!player || player.hasSelectedPhase1) return state;

  const [c1, c2] = cards;
  if (c1 === c2) return state;

  const available = getAvailableCards(player, state.isSuddenDeath);
  if (!available.includes(c1) || !available.includes(c2)) return state;

  const sortedPair: [CardNumber, CardNumber] = c1 < c2 ? [c1, c2] : [c2, c1];

  const updatedPlayers = state.players.map((p) =>
    p.id === playerId
      ? { ...p, selectedTwo: sortedPair, hasSelectedPhase1: true }
      : p,
  );

  const nextState: GameState = {
    ...state,
    players: updatedPlayers,
  };

  const allSelected = getParticipatingPlayers(nextState).every(
    (p) => p.hasSelectedPhase1,
  );
  if (allSelected) {
    return {
      ...nextState,
      phase: 'phase1_reveal',
      phaseEndsAt: now + 5200,
    };
  }

  return nextState;
}

export function startPhase2(state: GameState, now = Date.now()): GameState {
  if (state.phase !== 'phase1_reveal') return state;
  return {
    ...state,
    phase: 'phase2_select',
    phaseEndsAt:
      state.settings.phase2TimerSec > 0
        ? now + state.settings.phase2TimerSec * 1000
        : null,
  };
}

export function selectPhase2Card(
  state: GameState,
  playerId: string,
  chosenCard: CardNumber,
): GameState {
  if (state.phase !== 'phase2_select') return state;

  const participants = getParticipatingPlayers(state);
  const player = participants.find((p) => p.id === playerId);
  if (!player || !player.selectedTwo || player.hasSelectedPhase2) return state;

  const [c1, c2] = player.selectedTwo;
  if (chosenCard !== c1 && chosenCard !== c2) return state;

  const removedCard = chosenCard === c1 ? c2 : c1;

  const updatedPlayers = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          chosenCard,
          removedCard,
          hasSelectedPhase2: true,
        }
      : p,
  );

  const nextState: GameState = {
    ...state,
    players: updatedPlayers,
  };

  const allSelected = getParticipatingPlayers(nextState).every(
    (p) => p.hasSelectedPhase2,
  );
  if (allSelected) {
    return resolveRound(nextState);
  }

  return nextState;
}

export interface DraftSelections {
  phase1?: Record<string, CardNumber[]>;
  phase2?: Record<string, CardNumber | null>;
}

/**
 * Auto-submits cards for any participating player who has not yet confirmed.
 * Prefers the player's currently highlighted draft cards if valid, falling back to random.
 * Used on timer expiration or host force-advance.
 */
export function forceSubmitRemaining(
  state: GameState,
  now = Date.now(),
  rng: RngFn = Math.random,
  drafts?: DraftSelections,
): GameState {
  let current = state;
  const participants = getParticipatingPlayers(current);

  if (current.phase === 'phase1_select') {
    for (const p of participants) {
      if (!p.hasSelectedPhase1) {
        const available = getAvailableCards(p, current.isSuddenDeath);
        if (available.length >= 2) {
          const validDraft = (drafts?.phase1?.[p.id] ?? []).filter(
            (c, i, arr) => available.includes(c) && arr.indexOf(c) === i,
          );
          if (validDraft.length >= 2) {
            current = selectPhase1Cards(current, p.id, [validDraft[0], validDraft[1]], now);
          } else if (validDraft.length === 1) {
            const rest = available.filter((c) => c !== validDraft[0]);
            const second = rest[Math.floor(rng() * rest.length)];
            current = selectPhase1Cards(current, p.id, [validDraft[0], second], now);
          } else {
            const pool = [...available];
            const idx1 = Math.floor(rng() * pool.length);
            const first = pool.splice(idx1, 1)[0];
            const idx2 = Math.floor(rng() * pool.length);
            const second = pool[idx2];
            current = selectPhase1Cards(current, p.id, [first, second], now);
          }
        }
      }
    }
  } else if (current.phase === 'phase2_select') {
    for (const p of participants) {
      if (!p.hasSelectedPhase2 && p.selectedTwo) {
        const draftPick = drafts?.phase2?.[p.id] ?? null;
        const pick =
          draftPick !== null && p.selectedTwo.includes(draftPick)
            ? draftPick
            : p.selectedTwo[rng() < 0.5 ? 0 : 1];
        current = selectPhase2Card(current, p.id, pick);
      }
    }
  }

  return current;
}

export function resolveRound(state: GameState): GameState {
  const participants = getParticipatingPlayers(state);

  // Count frequency of each chosen card
  const counts = new Map<CardNumber, number>();
  for (const p of participants) {
    if (p.chosenCard !== null) {
      counts.set(p.chosenCard, (counts.get(p.chosenCard) ?? 0) + 1);
    }
  }

  const clashedNumbers: CardNumber[] = [];
  let winningCard: CardNumber | null = null;

  for (const [card, count] of counts.entries()) {
    if (count >= 2) {
      clashedNumbers.push(card);
    } else if (count === 1) {
      if (winningCard === null || card < winningCard) {
        winningCard = card;
      }
    }
  }
  clashedNumbers.sort((a, b) => a - b);
  const clashedSet = new Set(clashedNumbers);

  let winnerId: string | null = null;
  let winnerName: string | null = null;

  const entries: RoundPlayerEntry[] = participants.map((p) => {
    const chosen = p.chosenCard!;
    const removed = p.removedCard!;
    const selectedTwo = p.selectedTwo!;
    const isClashed = clashedSet.has(chosen);
    const isWinner = !isClashed && winningCard !== null && chosen === winningCard;

    if (isWinner) {
      winnerId = p.id;
      winnerName = p.name;
    }

    return {
      playerId: p.id,
      playerName: p.name,
      selectedTwo,
      chosenCard: chosen,
      removedCard: removed,
      isClashed,
      isWinner,
      pointsEarned: !state.isSuddenDeath && isWinner ? chosen : 0,
    };
  });

  const roundResult: RoundResult = {
    round: state.round,
    setNumber: state.setNumber,
    roundInSet: state.roundInSet,
    isSuddenDeath: state.isSuddenDeath,
    entries,
    clashedNumbers,
    winnerId,
    winnerName,
    winningCard,
  };

  const participantIds = new Set(participants.map((p) => p.id));

  // Update player scores and cards (only in normal rounds; sudden death does not alter main hand/points)
  const updatedPlayers = state.players.map((p) => {
    if (!participantIds.has(p.id) || state.isSuddenDeath) {
      return p;
    }
    const isWinner = p.id === winnerId;
    const earned = isWinner && winningCard !== null ? winningCard : 0;

    return {
      ...p,
      points: p.points + earned,
      totalPoints: p.totalPoints + earned,
      tokens: isWinner ? p.tokens + 1 : p.tokens,
      lastWinRound: isWinner ? state.round : p.lastWinRound,
      usedCards:
        p.chosenCard !== null ? [...p.usedCards, p.chosenCard] : p.usedCards,
      // Previous frozenCard is automatically unfrozen and replaced by this round's removedCard
      frozenCard: p.removedCard,
    };
  });

  const logEntry: RoundLogEntry = { ...roundResult };

  return {
    ...state,
    phase: 'phase2_reveal',
    players: updatedPlayers,
    phaseEndsAt: null,
    lastRoundResult: roundResult,
    logs: [...state.logs, logEntry],
  };
}

export function advanceFromReveal(
  state: GameState,
  now = Date.now(),
): GameState {
  if (state.phase !== 'phase2_reveal') return state;

  if (state.isSuddenDeath) {
    const winnerId = state.lastRoundResult?.winnerId ?? null;
    if (winnerId) {
      // Sudden death produced a winner -> finalize survival check
      return applySurvivalWinner(state, winnerId, 'sudden_death', state.suddenDeathPlayerIds);
    }
    // Sudden death draw -> rematch with the same tied players
    return {
      ...state,
      phase: 'phase1_select',
      players: resetRoundSelections(state.players),
      phaseEndsAt:
        state.settings.phase1TimerSec > 0
          ? now + state.settings.phase1TimerSec * 1000
          : null,
    };
  }

  return {
    ...state,
    phase: 'round_result',
    phaseEndsAt: null,
  };
}

function buildStandings(players: PlayerState[]) {
  return [...players]
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.tokens !== a.tokens) return b.tokens - a.tokens;
      return (b.lastWinRound ?? 0) - (a.lastWinRound ?? 0);
    })
    .map((p) => ({
      playerId: p.id,
      playerName: p.name,
      points: p.points,
      tokens: p.tokens,
      lastWinRound: p.lastWinRound,
    }));
}

function applySurvivalWinner(
  state: GameState,
  winnerId: string | null,
  reason: SurvivalCheckResult['reason'],
  tiedPlayerIds: string[],
): GameState {
  const activePlayers = state.players.filter((p) => p.status === 'active');
  const standings = buildStandings(activePlayers);
  const survivedCount = state.players.filter((p) => p.status === 'survived').length;
  const winner = winnerId ? state.players.find((p) => p.id === winnerId) ?? null : null;

  const updatedPlayers = state.players.map((p) => {
    if (winner && p.id === winner.id) {
      return {
        ...p,
        status: 'survived' as const,
        survivedOrder: survivedCount + 1,
        survivedAtRound: state.round,
      };
    }
    return p;
  });

  const survivalResult: SurvivalCheckResult = {
    round: state.round,
    survivedPlayerId: winner?.id ?? null,
    survivedPlayerName: winner?.name ?? null,
    reason,
    tiedPlayerIds,
    standings,
  };

  // Attach survival check to the latest log entry
  const updatedLogs = [...state.logs];
  if (updatedLogs.length > 0) {
    updatedLogs[updatedLogs.length - 1] = {
      ...updatedLogs[updatedLogs.length - 1],
      survivalCheck: survivalResult,
    };
  }

  return {
    ...state,
    phase: 'survival_check',
    players: updatedPlayers,
    isSuddenDeath: false,
    suddenDeathPlayerIds: [],
    lastSurvivalResult: survivalResult,
    logs: updatedLogs,
    phaseEndsAt: null,
  };
}

export function evaluateSurvivalCheck(
  state: GameState,
  now = Date.now(),
  rng: RngFn = Math.random,
): GameState {
  const activePlayers = state.players.filter((p) => p.status === 'active');
  if (activePlayers.length <= 1) {
    return finishGame(state);
  }

  // Tiebreak 1: highest points
  const maxPoints = Math.max(...activePlayers.map((p) => p.points));
  let candidates = activePlayers.filter((p) => p.points === maxPoints);
  if (candidates.length === 1) {
    return applySurvivalWinner(state, candidates[0].id, 'points', []);
  }

  // Tiebreak 2: highest victory tokens
  const maxTokens = Math.max(...candidates.map((p) => p.tokens));
  candidates = candidates.filter((p) => p.tokens === maxTokens);
  if (candidates.length === 1) {
    return applySurvivalWinner(state, candidates[0].id, 'tokens', []);
  }

  // Tiebreak 3: most recent winning round
  const maxLastWin = Math.max(...candidates.map((p) => p.lastWinRound ?? 0));
  if (maxLastWin > 0) {
    candidates = candidates.filter((p) => (p.lastWinRound ?? 0) === maxLastWin);
    if (candidates.length === 1) {
      return applySurvivalWinner(state, candidates[0].id, 'last_win', []);
    }
  }

  // Exact tie remains
  const tiedIds = candidates.map((p) => p.id);

  if (state.settings.tiebreakRule === 'sudden_death') {
    return {
      ...state,
      phase: 'phase1_select',
      isSuddenDeath: true,
      suddenDeathPlayerIds: tiedIds,
      players: resetRoundSelections(state.players),
      lastSurvivalResult: {
        round: state.round,
        survivedPlayerId: null,
        survivedPlayerName: null,
        reason: 'sudden_death',
        tiedPlayerIds: tiedIds,
        standings: buildStandings(activePlayers),
      },
      phaseEndsAt:
        state.settings.phase1TimerSec > 0
          ? now + state.settings.phase1TimerSec * 1000
          : null,
    };
  }

  if (state.settings.tiebreakRule === 'random') {
    const picked = candidates[Math.floor(rng() * candidates.length)];
    return applySurvivalWinner(state, picked.id, 'random', tiedIds);
  }

  // carry_over: nobody survives this cycle, points are preserved
  return applySurvivalWinner(state, null, 'carry_over', tiedIds);
}

export function advanceFromRoundResult(
  state: GameState,
  now = Date.now(),
  rng: RngFn = Math.random,
): GameState {
  if (state.phase !== 'round_result') return state;

  if (state.settings.mode === 'points') {
    if (state.round >= state.settings.totalRounds) {
      return finishGame(state);
    }
    return startNextRound(state, now, false);
  }

  // Survival mode: check if this round triggers a survival check
  if (state.round % state.settings.survivalInterval === 0) {
    return evaluateSurvivalCheck(state, now, rng);
  }

  return startNextRound(state, now, false);
}

export function advanceFromSurvivalCheck(
  state: GameState,
  now = Date.now(),
): GameState {
  if (state.phase !== 'survival_check') return state;

  const activePlayers = state.players.filter((p) => p.status === 'active');
  if (activePlayers.length <= 1) {
    return finishGame(state);
  }

  const shouldResetPoints =
    state.lastSurvivalResult !== null &&
    state.lastSurvivalResult.survivedPlayerId !== null;

  return startNextRound(state, now, shouldResetPoints);
}

function startNextRound(
  state: GameState,
  now: number,
  resetActivePoints: boolean,
): GameState {
  const nextRound = state.round + 1;
  const shouldResetHand = state.round > 0 && state.round % ROUNDS_PER_SET === 0;
  const nextSetNumber = Math.floor((nextRound - 1) / ROUNDS_PER_SET) + 1;
  const nextRoundInSet = ((nextRound - 1) % ROUNDS_PER_SET) + 1;

  const updatedPlayers = resetRoundSelections(state.players).map((p) => {
    if (p.status !== 'active') return p;
    return {
      ...p,
      points: resetActivePoints ? 0 : p.points,
      usedCards: shouldResetHand ? [] : p.usedCards,
      frozenCard: shouldResetHand ? null : p.frozenCard,
    };
  });

  return {
    ...state,
    phase: 'phase1_select',
    players: updatedPlayers,
    round: nextRound,
    setNumber: nextSetNumber,
    roundInSet: nextRoundInSet,
    isSuddenDeath: false,
    suddenDeathPlayerIds: [],
    phaseEndsAt:
      state.settings.phase1TimerSec > 0
        ? now + state.settings.phase1TimerSec * 1000
        : null,
    handJustReset: shouldResetHand,
  };
}

export function finishGame(state: GameState): GameState {
  const updatedPlayers = state.players.map((p) => {
    if (state.settings.mode === 'survival' && p.status === 'active') {
      return { ...p, status: 'eliminated' as const };
    }
    return p;
  });

  return {
    ...state,
    phase: 'finished',
    players: updatedPlayers,
    phaseEndsAt: null,
    isSuddenDeath: false,
    suddenDeathPlayerIds: [],
  };
}

export function resetToLobby(state: GameState): GameState {
  return {
    ...state,
    phase: 'lobby',
    players: state.players.map((p) => ({
      ...createInitialPlayer(p.id, p.name, p.isHost),
      connected: p.connected,
    })),
    round: 0,
    setNumber: 1,
    roundInSet: 0,
    isSuddenDeath: false,
    suddenDeathPlayerIds: [],
    phaseEndsAt: null,
    lastRoundResult: null,
    lastSurvivalResult: null,
    logs: [],
    handJustReset: false,
  };
}

/**
 * Returns final rankings for the finished screen.
 * - Survival mode: survivedOrder ascending, then eliminated last.
 * - Points mode: points desc -> tokens desc -> lastWinRound desc.
 */
export function getFinalRankings(state: GameState): PlayerState[] {
  const players = [...state.players];
  if (state.settings.mode === 'survival') {
    return players.sort((a, b) => {
      if (a.status === 'survived' && b.status === 'survived') {
        return (a.survivedOrder ?? 999) - (b.survivedOrder ?? 999);
      }
      if (a.status === 'survived') return -1;
      if (b.status === 'survived') return 1;
      return b.totalPoints - a.totalPoints;
    });
  }
  return players.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return (b.lastWinRound ?? 0) - (a.lastWinRound ?? 0);
  });
}

/**
 * Sanitizes game state before sending over P2P to a specific viewer so hidden selections
 * cannot be inspected via network traffic or client state.
 * Pass `viewerPlayerId = null` for a spectator scoreboard.
 */
export function sanitizeStateForViewer(
  state: GameState,
  viewerPlayerId: string | null,
): GameState {
  const hidePhase1Others = state.phase === 'phase1_select';
  const hidePhase2Others =
    state.phase === 'phase1_select' ||
    state.phase === 'phase1_reveal' ||
    state.phase === 'phase2_select';
  const hideCountingOthers =
    !state.settings.showCardCounting && state.phase !== 'finished';

  return {
    ...state,
    players: state.players.map((p) => {
      const isSelf = viewerPlayerId !== null && p.id === viewerPlayerId;
      if (isSelf) return p;

      return {
        ...p,
        selectedTwo: hidePhase1Others ? null : p.selectedTwo,
        chosenCard: hidePhase2Others ? null : p.chosenCard,
        removedCard: hidePhase2Others ? null : p.removedCard,
        usedCards: hideCountingOthers ? [] : p.usedCards,
        // frozenCard (previous round's removed card) is always public information
        frozenCard: p.frozenCard,
      };
    }),
  };
}
