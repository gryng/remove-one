import { describe, expect, it } from 'vitest';
import {
  addOrReconnectPlayer,
  advanceFromReveal,
  advanceFromRoundResult,
  advanceFromSurvivalCheck,
  createInitialGameState,
  forceSubmitRemaining,
  getAvailableCards,
  getFinalRankings,
  sanitizeStateForViewer,
  selectPhase1Cards,
  selectPhase2Card,
  startGame,
  startPhase2,
  updateSettings,
} from './engine';
import { ALL_CARDS, CardNumber, GameState, PRESET_SETTINGS } from './types';

function setupLobby(names: string[], settings = PRESET_SETTINGS.show): GameState {
  let state = createInitialGameState('TEST', { ...settings });
  names.forEach((name, idx) => {
    state = addOrReconnectPlayer(state, `p${idx + 1}`, name, idx === 0);
  });
  return state;
}

function playFullRound(
  state: GameState,
  picks: Record<string, { two: [CardNumber, CardNumber]; choose: CardNumber }>,
): GameState {
  let s = state;
  for (const [id, { two }] of Object.entries(picks)) {
    s = selectPhase1Cards(s, id, two, 1000);
  }
  expect(s.phase).toBe('phase1_reveal');
  s = startPhase2(s, 2000);
  expect(s.phase).toBe('phase2_select');

  for (const [id, { choose }] of Object.entries(picks)) {
    s = selectPhase2Card(s, id, choose);
  }
  expect(s.phase).toBe('phase2_reveal');
  return s;
}

describe('REMOVE ONE core game engine', () => {
  it('resolves clashed cards as invalid and awards the smallest unique card', () => {
    let state = startGame(setupLobby(['Alice', 'Bob', 'Carol', 'Dave']), 0);

    // Alice & Bob clash on 2; Carol plays 5; Dave plays 3 -> Dave wins with 3
    state = playFullRound(state, {
      p1: { two: [2, 7], choose: 2 },
      p2: { two: [2, 8], choose: 2 },
      p3: { two: [5, 6], choose: 5 },
      p4: { two: [3, 4], choose: 3 },
    });

    const result = state.lastRoundResult!;
    expect(result.clashedNumbers).toEqual([2]);
    expect(result.winnerId).toBe('p4');
    expect(result.winningCard).toBe(3);

    const dave = state.players.find((p) => p.id === 'p4')!;
    expect(dave.points).toBe(3);
    expect(dave.tokens).toBe(1);
    expect(dave.lastWinRound).toBe(1);

    const alice = state.players.find((p) => p.id === 'p1')!;
    expect(alice.points).toBe(0);
    expect(alice.tokens).toBe(0);
  });

  it('handles all-clashed draw with no winner, no points, and no tokens', () => {
    let state = startGame(setupLobby(['A', 'B', 'C', 'D']), 0);

    state = playFullRound(state, {
      p1: { two: [1, 4], choose: 1 },
      p2: { two: [1, 5], choose: 1 },
      p3: { two: [3, 6], choose: 3 },
      p4: { two: [3, 7], choose: 3 },
    });

    expect(state.lastRoundResult!.winnerId).toBeNull();
    expect(state.lastRoundResult!.clashedNumbers).toEqual([1, 3]);
    expect(state.players.every((p) => p.points === 0 && p.tokens === 0)).toBe(true);
  });

  it('tracks used (discarded) and frozen (1-round cooldown) cards and blocks invalid selections', () => {
    let state = startGame(setupLobby(['A', 'B', 'C']), 0);

    // Round 1: A plays 1, removes 8 (8 frozen, 1 used)
    state = playFullRound(state, {
      p1: { two: [1, 8], choose: 1 },
      p2: { two: [2, 7], choose: 2 },
      p3: { two: [3, 6], choose: 3 },
    });
    state = advanceFromReveal(state, 3000);
    state = advanceFromRoundResult(state, 4000);

    const p1R2 = state.players[0];
    expect(p1R2.usedCards).toEqual([1]);
    expect(p1R2.frozenCard).toBe(8);
    expect(getAvailableCards(p1R2)).toEqual([2, 3, 4, 5, 6, 7]);

    // Attempting to pick frozen card 8 or used card 1 must be rejected
    const afterInvalidFrozen = selectPhase1Cards(state, 'p1', [2, 8], 5000);
    expect(afterInvalidFrozen.players[0].hasSelectedPhase1).toBe(false);
    const afterInvalidUsed = selectPhase1Cards(state, 'p1', [1, 2], 5000);
    expect(afterInvalidUsed.players[0].hasSelectedPhase1).toBe(false);

    // Round 2: A plays 2, removes 7 -> 8 unfreezes, 7 becomes frozen, used = [1, 2]
    state = playFullRound(state, {
      p1: { two: [2, 7], choose: 2 },
      p2: { two: [3, 6], choose: 3 },
      p3: { two: [4, 5], choose: 4 },
    });
    state = advanceFromReveal(state, 6000);
    state = advanceFromRoundResult(state, 7000);

    const p1R3 = state.players[0];
    expect(p1R3.usedCards).toEqual([1, 2]);
    expect(p1R3.frozenCard).toBe(7);
    expect(getAvailableCards(p1R3)).toEqual([3, 4, 5, 6, 8]); // 8 is back!
  });

  it('reduces hand count 8->6->5->4->3->2 across 6 rounds and resets to 1..8 on round 7', () => {
    let state = startGame(
      setupLobby(['A', 'B', 'C', 'D'], {
        ...PRESET_SETTINGS.show,
        mode: 'points',
        totalRounds: 8,
      }),
      0,
    );

    const expectedCounts = [8, 6, 5, 4, 3, 2];
    for (let r = 1; r <= 6; r++) {
      expect(state.round).toBe(r);
      expect(state.setNumber).toBe(1);
      expect(state.roundInSet).toBe(r);

      const p1Avail = getAvailableCards(state.players[0]);
      expect(p1Avail.length).toBe(expectedCounts[r - 1]);

      const picks: Record<string, { two: [CardNumber, CardNumber]; choose: CardNumber }> = {};
      for (const p of state.players) {
        const avail = getAvailableCards(p);
        picks[p.id] = { two: [avail[0], avail[1]], choose: avail[0] };
      }
      state = playFullRound(state, picks);
      state = advanceFromReveal(state, r * 1000);
      state = advanceFromRoundResult(state, r * 1000 + 500);
    }

    // Round 7 starts Set 2 with all cards reset to 1..8
    expect(state.round).toBe(7);
    expect(state.setNumber).toBe(2);
    expect(state.roundInSet).toBe(1);
    expect(state.handJustReset).toBe(true);
    for (const p of state.players) {
      expect(p.usedCards).toEqual([]);
      expect(p.frozenCard).toBeNull();
      expect(getAvailableCards(p)).toEqual([...ALL_CARDS]);
    }
  });

  it('survives top player every 3 rounds, resets active points to 0, and preserves tokens', () => {
    let state = startGame(setupLobby(['Alice', 'Bob', 'Carol']), 0);

    // R1: Alice wins with 4 (4pt, 1 token)
    state = playFullRound(state, {
      p1: { two: [4, 8], choose: 4 },
      p2: { two: [5, 8], choose: 5 },
      p3: { two: [6, 8], choose: 6 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    // R2: Bob wins with 3 (3pt, 1 token)
    state = playFullRound(state, {
      p1: { two: [5, 7], choose: 5 },
      p2: { two: [3, 7], choose: 3 },
      p3: { two: [4, 7], choose: 4 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    // R3: Carol wins with 2 (2pt, 1 token) -> Alice has 4pt -> Alice survives!
    state = playFullRound(state, {
      p1: { two: [6, 8], choose: 6 },
      p2: { two: [4, 8], choose: 4 },
      p3: { two: [2, 8], choose: 2 },
    });
    state = advanceFromReveal(state);
    state = advanceFromRoundResult(state);

    expect(state.phase).toBe('survival_check');
    expect(state.lastSurvivalResult!.survivedPlayerId).toBe('p1');
    expect(state.lastSurvivalResult!.reason).toBe('points');

    // Advance into R4: Alice is survived, Bob & Carol have points reset to 0 but keep 1 token each
    state = advanceFromSurvivalCheck(state);
    expect(state.phase).toBe('phase1_select');
    expect(state.round).toBe(4);

    const alice = state.players.find((p) => p.id === 'p1')!;
    const bob = state.players.find((p) => p.id === 'p2')!;
    const carol = state.players.find((p) => p.id === 'p3')!;

    expect(alice.status).toBe('survived');
    expect(alice.survivedOrder).toBe(1);
    expect(bob.points).toBe(0);
    expect(bob.tokens).toBe(1);
    expect(carol.points).toBe(0);
    expect(carol.tokens).toBe(1);
  });

  it('breaks ties by victory tokens first, then most recent win round', () => {
    let state = startGame(setupLobby(['Alice', 'Bob', 'Carol']), 0);

    // R1: Alice wins with 1 (1pt, 1 token)
    state = playFullRound(state, {
      p1: { two: [1, 8], choose: 1 },
      p2: { two: [2, 8], choose: 2 },
      p3: { two: [3, 8], choose: 3 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    // R2: Alice wins with 2 (3pt, 2 tokens)
    state = playFullRound(state, {
      p1: { two: [2, 7], choose: 2 },
      p2: { two: [4, 7], choose: 4 },
      p3: { two: [5, 7], choose: 5 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    // R3: Bob wins with 3 (3pt, 1 token) -> Tied at 3pt, Alice has 2 tokens vs Bob 1 token
    state = playFullRound(state, {
      p1: { two: [6, 8], choose: 6 },
      p2: { two: [3, 8], choose: 3 },
      p3: { two: [4, 8], choose: 4 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    expect(state.phase).toBe('survival_check');
    expect(state.lastSurvivalResult!.survivedPlayerId).toBe('p1');
    expect(state.lastSurvivalResult!.reason).toBe('tokens');
  });

  it('supports random and carry_over tiebreak rules on exact ties', () => {
    // Random tiebreak
    let randomState = startGame(
      setupLobby(['Alice', 'Bob', 'Carol'], {
        ...PRESET_SETTINGS.show,
        tiebreakRule: 'random',
      }),
      0,
    );
    for (let r = 1; r <= 3; r++) {
      const avail = getAvailableCards(randomState.players[0]);
      randomState = playFullRound(randomState, {
        p1: { two: [avail[0], avail[1]], choose: avail[0] },
        p2: { two: [avail[0], avail[1]], choose: avail[0] },
        p3: { two: [avail[0], avail[1]], choose: avail[0] },
      });
      randomState = advanceFromReveal(randomState);
      randomState = advanceFromRoundResult(randomState, r * 1000, () => 0.4); // index 1 -> Bob
    }
    expect(randomState.phase).toBe('survival_check');
    expect(randomState.lastSurvivalResult!.reason).toBe('random');
    expect(randomState.lastSurvivalResult!.survivedPlayerId).toBe('p2');

    // Carry-over tiebreak: nobody survives and points are NOT reset
    let carryState = startGame(
      setupLobby(['Alice', 'Bob', 'Carol'], {
        ...PRESET_SETTINGS.show,
        tiebreakRule: 'carry_over',
      }),
      0,
    );
    for (let r = 1; r <= 3; r++) {
      const avail = getAvailableCards(carryState.players[0]);
      carryState = playFullRound(carryState, {
        p1: { two: [avail[0], avail[1]], choose: avail[0] },
        p2: { two: [avail[0], avail[1]], choose: avail[0] },
        p3: { two: [avail[0], avail[1]], choose: avail[0] },
      });
      carryState = advanceFromReveal(carryState);
      carryState = advanceFromRoundResult(carryState);
    }
    expect(carryState.phase).toBe('survival_check');
    expect(carryState.lastSurvivalResult!.reason).toBe('carry_over');
    expect(carryState.lastSurvivalResult!.survivedPlayerId).toBeNull();
    carryState = advanceFromSurvivalCheck(carryState);
    expect(carryState.players.every((p) => p.status === 'active')).toBe(true);
  });

  it('finishes quick points mode after totalRounds and ranks by points', () => {
    let state = startGame(
      setupLobby(['Alice', 'Bob', 'Carol'], {
        ...PRESET_SETTINGS.quick,
        totalRounds: 2,
      }),
      0,
    );

    // R1: Alice wins with 4
    state = playFullRound(state, {
      p1: { two: [4, 8], choose: 4 },
      p2: { two: [5, 8], choose: 5 },
      p3: { two: [6, 8], choose: 6 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));
    expect(state.round).toBe(2);

    // R2: Bob wins with 2
    state = playFullRound(state, {
      p1: { two: [5, 7], choose: 5 },
      p2: { two: [2, 7], choose: 2 },
      p3: { two: [3, 7], choose: 3 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));
    expect(state.phase).toBe('finished');

    const rankings = getFinalRankings(state);
    expect(rankings.map((p) => p.name)).toEqual(['Alice', 'Bob', 'Carol']);
  });

  it('breaks equal points and equal tokens using most recent winning round', () => {
    let state = startGame(setupLobby(['Alice', 'Bob', 'Carol']), 0);

    // R1: Alice wins with 3 (3pt, 1 token, lastWin=1)
    state = playFullRound(state, {
      p1: { two: [3, 8], choose: 3 },
      p2: { two: [4, 8], choose: 4 },
      p3: { two: [5, 8], choose: 5 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    // R2: Draw (all clash on 6)
    state = playFullRound(state, {
      p1: { two: [6, 7], choose: 6 },
      p2: { two: [6, 7], choose: 6 },
      p3: { two: [6, 7], choose: 6 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    // R3: Bob wins with 3 (3pt, 1 token, lastWin=3) -> Same points (3) & tokens (1), Bob won more recently!
    state = playFullRound(state, {
      p1: { two: [5, 8], choose: 5 },
      p2: { two: [3, 8], choose: 3 },
      p3: { two: [4, 8], choose: 4 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    expect(state.phase).toBe('survival_check');
    expect(state.lastSurvivalResult!.survivedPlayerId).toBe('p2');
    expect(state.lastSurvivalResult!.reason).toBe('last_win');
  });

  it('runs an isolated sudden death round on exact tie without altering main hands or points', () => {
    let state = startGame(setupLobby(['Alice', 'Bob', 'Carol']), 0);

    // 3 consecutive draws -> everyone has 0pt, 0 tokens, lastWin=null
    for (let r = 1; r <= 3; r++) {
      const avail = getAvailableCards(state.players[0]);
      state = playFullRound(state, {
        p1: { two: [avail[0], avail[1]], choose: avail[0] },
        p2: { two: [avail[0], avail[1]], choose: avail[0] },
        p3: { two: [avail[0], avail[1]], choose: avail[0] },
      });
      state = advanceFromReveal(state);
      state = advanceFromRoundResult(state);
    }

    // Should enter sudden death with all 3 tied players
    expect(state.isSuddenDeath).toBe(true);
    expect(state.phase).toBe('phase1_select');
    expect(state.suddenDeathPlayerIds).toEqual(['p1', 'p2', 'p3']);

    // Snapshot main usedCards before sudden death
    const usedBefore = state.players.map((p) => [...p.usedCards]);
    const frozenBefore = state.players.map((p) => p.frozenCard);

    // In sudden death, all 1..8 cards are available
    expect(getAvailableCards(state.players[0], true)).toEqual([...ALL_CARDS]);

    // First sudden death attempt: draw -> stays in sudden death
    state = playFullRound(state, {
      p1: { two: [1, 2], choose: 1 },
      p2: { two: [1, 3], choose: 1 },
      p3: { two: [1, 4], choose: 1 },
    });
    state = advanceFromReveal(state);
    expect(state.isSuddenDeath).toBe(true);
    expect(state.phase).toBe('phase1_select');

    // Second sudden death attempt: Carol wins with 2 (Alice & Bob clash on 1)
    state = playFullRound(state, {
      p1: { two: [1, 8], choose: 1 },
      p2: { two: [1, 7], choose: 1 },
      p3: { two: [2, 6], choose: 2 },
    });
    state = advanceFromReveal(state);

    expect(state.isSuddenDeath).toBe(false);
    expect(state.phase).toBe('survival_check');
    expect(state.lastSurvivalResult!.survivedPlayerId).toBe('p3');
    expect(state.lastSurvivalResult!.reason).toBe('sudden_death');

    // Main hands and tokens were NOT mutated by sudden death
    expect(state.players.map((p) => p.usedCards)).toEqual(usedBefore);
    expect(state.players.map((p) => p.frozenCard)).toEqual(frozenBefore);
    expect(state.players.every((p) => p.tokens === 0)).toBe(true);
  });

  it('finishes survival game when only 1 active player remains', () => {
    let state = startGame(setupLobby(['Alice', 'Bob']), 0);

    // 2 players: R1..R3, Alice wins R1, Bob wins R2, Alice wins R3
    state = playFullRound(state, {
      p1: { two: [1, 8], choose: 1 },
      p2: { two: [2, 8], choose: 2 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    state = playFullRound(state, {
      p1: { two: [5, 7], choose: 5 },
      p2: { two: [3, 7], choose: 3 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    state = playFullRound(state, {
      p1: { two: [4, 8], choose: 4 },
      p2: { two: [5, 8], choose: 5 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    expect(state.phase).toBe('survival_check');
    expect(state.lastSurvivalResult!.survivedPlayerId).toBe('p1');

    state = advanceFromSurvivalCheck(state);
    expect(state.phase).toBe('finished');

    const rankings = getFinalRankings(state);
    expect(rankings[0].id).toBe('p1');
    expect(rankings[0].status).toBe('survived');
    expect(rankings[1].id).toBe('p2');
    expect(rankings[1].status).toBe('eliminated');
  });

  it('supports forceSubmitRemaining on timer expiration and prefers draft selections', () => {
    let state = startGame(setupLobby(['A', 'B', 'C']), 0);
    state = selectPhase1Cards(state, 'p1', [1, 2], 100);

    // p2 drafted [4, 7] without confirming; p3 drafted only [6]
    state = forceSubmitRemaining(state, 200, () => 0, {
      phase1: {
        p2: [4, 7],
        p3: [6],
      },
    });
    expect(state.phase).toBe('phase1_reveal');
    expect(state.players.find((p) => p.id === 'p2')!.selectedTwo).toEqual([4, 7]);
    expect(state.players.find((p) => p.id === 'p3')!.selectedTwo).toContain(6);

    state = startPhase2(state, 300);
    // p2 drafted 7 out of [4, 7] without confirming
    state = forceSubmitRemaining(state, 400, () => 0, {
      phase2: {
        p2: 7,
      },
    });
    expect(state.phase).toBe('phase2_reveal');
    expect(state.players.find((p) => p.id === 'p2')!.chosenCard).toBe(7);
    expect(state.lastRoundResult).not.toBeNull();
  });

  it('sanitizes hidden selections and card counting data for other viewers', () => {
    let state = setupLobby(['Alice', 'Bob', 'Carol']);
    state = updateSettings(state, { showCardCounting: false });
    state = startGame(state, 0);

    state = selectPhase1Cards(state, 'p1', [2, 5], 100);

    // Bob should not see Alice's selectedTwo during phase1_select
    const forBob = sanitizeStateForViewer(state, 'p2');
    expect(forBob.players[0].hasSelectedPhase1).toBe(true);
    expect(forBob.players[0].selectedTwo).toBeNull();

    // Alice can still see her own selectedTwo
    const forAlice = sanitizeStateForViewer(state, 'p1');
    expect(forAlice.players[0].selectedTwo).toEqual([2, 5]);

    // Spectator board also hides phase1 selections
    const forBoard = sanitizeStateForViewer(state, null);
    expect(forBoard.players[0].selectedTwo).toBeNull();

    // After a round, frozenCard is always public while usedCards remains hidden when showCardCounting=false
    state = playFullRound(state, {
      p1: { two: [2, 5], choose: 2 },
      p2: { two: [3, 6], choose: 3 },
      p3: { two: [4, 7], choose: 4 },
    });
    state = advanceFromRoundResult(advanceFromReveal(state));

    const bobInR2 = sanitizeStateForViewer(state, 'p2');
    expect(bobInR2.players[0].frozenCard).toBe(5); // public!
    expect(bobInR2.players[0].usedCards).toEqual([]); // hidden when showCardCounting=false
  });

  it('ignores duplicate Phase 1 and Phase 2 submissions after a player has locked in', () => {
    let state = startGame(setupLobby(['Alice', 'Bob', 'Carol']), 0);

    state = selectPhase1Cards(state, 'p1', [2, 5], 100);
    // Duplicate attempt to overwrite Alice's locked pair must be ignored
    state = selectPhase1Cards(state, 'p1', [7, 8], 120);
    expect(state.players[0].selectedTwo).toEqual([2, 5]);

    state = selectPhase1Cards(state, 'p2', [3, 6], 130);
    state = selectPhase1Cards(state, 'p3', [4, 7], 140);
    state = startPhase2(state, 200);

    state = selectPhase2Card(state, 'p1', 2);
    // Duplicate attempt to overwrite Alice's locked choice must be ignored
    state = selectPhase2Card(state, 'p1', 5);
    expect(state.players[0].chosenCard).toBe(2);
    expect(state.players[0].removedCard).toBe(5);
  });
});
