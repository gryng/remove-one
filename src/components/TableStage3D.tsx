import { useEffect, useMemo, useState } from 'react';
import { Award, Ban, Flame, Lock, ShieldCheck, Snowflake, Sparkles, Trophy } from 'lucide-react';
import { GameState, PlayerState } from '../game/types';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine } from '../audio/voiceEngine';
import { AvatarMood, PlayerAvatar } from './PlayerAvatar';
import { FlipRevealCard, PlayingCard } from './PlayingCard';

interface TableStage3DProps {
  state: GameState;
  /** If set (mobile player view), rotates the table so this player sits at the bottom foreground. */
  viewerPlayerId?: string | null;
  playAudio?: boolean;
  compact?: boolean;
  /** Stretch to fill parent flex container (for single-screen host scoreboard). */
  fillHeight?: boolean;
}

interface SeatPosition {
  player: PlayerState;
  originalIndex: number;
  seatX: number; // %
  seatY: number; // %
  cardX: number; // %
  cardY: number; // %
}

type RevealStagePhase = 'intro' | 'flipping' | 'lockon' | 'clash' | 'winner';

export function TableStage3D({
  state,
  viewerPlayerId = null,
  playAudio = false,
  compact = false,
  fillHeight = false,
}: TableStage3DProps) {
  // Dramatic showdown choreography during phase2_reveal:
  // 1. intro ("勝負開始" cut-in, 1.85s)
  // 2. flipping (one by one from LARGEST chosen card down to SMALLEST, 850ms each)
  // 3. lockon (clashed cards blink red, 850ms)
  // 4. clash (shockwave shatter, 1.5s)
  // 5. winner (smallest unique card glows gold with crown)
  const [revealPhase, setRevealPhase] = useState<RevealStagePhase>('intro');
  const [revealedCount, setRevealedCount] = useState<number>(0);

  // Order entries by chosenCard DESCENDING (largest card flips first -> smallest last for maximum suspense)
  const revealOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    const entries = state.lastRoundResult?.entries;
    if (!entries) return map;
    const sorted = [...entries].sort((a, b) => b.chosenCard - a.chosenCard);
    sorted.forEach((entry, idx) => {
      map.set(entry.playerId, idx);
    });
    return map;
  }, [state.lastRoundResult]);

  useEffect(() => {
    if (state.phase !== 'phase2_reveal' || !state.lastRoundResult) {
      setRevealPhase('intro');
      setRevealedCount(0);
      return;
    }

    const result = state.lastRoundResult;
    const totalCards = result.entries.length;
    const hasClash = result.clashedNumbers.length > 0;
    const timers: ReturnType<typeof setTimeout>[] = [];

    const INTRO_MS = 3600;
    const FLIP_STEP_MS = 850;
    const POST_FLIP_PAUSE_MS = 1000;
    const LOCKON_MS = 850;
    const CLASH_MS = 4900;

    // Stage 1: "勝負開始" cut-in + tension drumroll
    setRevealPhase('intro');
    setRevealedCount(0);
    if (playAudio) {
      soundEngine.playTensionDrumroll();
      voiceEngine.play('showdown_start');
    }

    // Stage 2: Reveal one card at a time from largest number to smallest
    timers.push(
      setTimeout(() => {
        setRevealPhase('flipping');
      }, INTRO_MS),
    );

    for (let i = 0; i < totalCards; i++) {
      timers.push(
        setTimeout(() => {
          setRevealedCount(i + 1);
          if (playAudio) {
            soundEngine.playCardFlip(0);
          }
        }, INTRO_MS + i * FLIP_STEP_MS),
      );
    }

    const allFlippedAt = INTRO_MS + Math.max(0, totalCards - 1) * FLIP_STEP_MS + 650;

    if (hasClash) {
      // Stage 3: Clash lock-on warning blink
      const lockOnAt = allFlippedAt + POST_FLIP_PAUSE_MS;
      timers.push(
        setTimeout(() => {
          setRevealPhase('lockon');
          if (playAudio) soundEngine.playClashLockOn();
        }, lockOnAt),
      );

      // Stage 4: Clash shockwave shatter + voice
      const clashAt = lockOnAt + LOCKON_MS;
      timers.push(
        setTimeout(() => {
          setRevealPhase('clash');
          if (playAudio) {
            soundEngine.playClash();
            voiceEngine.play('clash');
          }
        }, clashAt),
      );

      // Stage 5: Winner golden spotlight (or draw)
      const winnerAt = clashAt + CLASH_MS;
      timers.push(
        setTimeout(() => {
          setRevealPhase('winner');
          if (playAudio) {
            if (result.winnerId) {
              soundEngine.playWinner();
              voiceEngine.play('round_winner');
            } else {
              soundEngine.playDraw();
              voiceEngine.play('round_draw');
            }
          }
        }, winnerAt),
      );
    } else {
      // No clashes -> pause briefly after last card flips, then declare winner
      const winnerAt = allFlippedAt + POST_FLIP_PAUSE_MS;
      timers.push(
        setTimeout(() => {
          setRevealPhase('winner');
          if (playAudio) {
            if (result.winnerId) {
              soundEngine.playWinner();
              voiceEngine.play('round_winner');
            } else {
              soundEngine.playDraw();
              voiceEngine.play('round_draw');
            }
          }
        }, winnerAt),
      );
    }

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [state.phase, state.lastRoundResult, playAudio]);

  // Compute non-overlapping seat and card coordinates around the 3D oval table
  const seats = useMemo<SeatPosition[]>(() => {
    const players = state.players;
    const n = players.length;
    if (n === 0) return [];

    let ordered = players.map((player, originalIndex) => ({ player, originalIndex }));
    if (viewerPlayerId) {
      const myIdx = ordered.findIndex((item) => item.player.id === viewerPlayerId);
      if (myIdx > 0) {
        ordered = [...ordered.slice(myIdx), ...ordered.slice(0, myIdx)];
      }
    }

    const startAngle = viewerPlayerId ? Math.PI / 2 : -Math.PI / 2;

    // Push seats outward and pull cards cleanly into the inner felt ring so they never overlap
    const rx = compact ? 42 : 43;
    const ry = compact ? 40 : 41;
    const cardPull = compact ? 0.37 : 0.40;

    return ordered.map((item, idx) => {
      const angle = startAngle + (idx / n) * Math.PI * 2;
      const seatX = 50 + Math.cos(angle) * rx;
      const seatY = 50 + Math.sin(angle) * ry;
      const cardX = 50 + Math.cos(angle) * (rx * cardPull);
      const cardY = 50 + Math.sin(angle) * (ry * cardPull);

      return {
        player: item.player,
        originalIndex: item.originalIndex,
        seatX,
        seatY,
        cardX,
        cardY,
      };
    });
  }, [state.players, viewerPlayerId, compact]);

  const participatingSet = useMemo(() => {
    if (state.isSuddenDeath) return new Set(state.suddenDeathPlayerIds);
    return new Set(state.players.filter((p) => p.status === 'active').map((p) => p.id));
  }, [state.isSuddenDeath, state.suddenDeathPlayerIds, state.players]);

  const result = state.lastRoundResult;
  const survival = state.lastSurvivalResult;

  const getPlayerMood = (p: PlayerState): AvatarMood => {
    if (p.status === 'survived') return 'survived';
    if (!participatingSet.has(p.id)) return 'idle';

    if (state.phase === 'phase2_reveal' && result) {
      const entry = result.entries.find((e) => e.playerId === p.id);
      if (entry) {
        if (revealPhase === 'winner' && entry.isWinner) return 'winner';
        if ((revealPhase === 'clash' || revealPhase === 'winner') && entry.isClashed) {
          return 'clashed';
        }
      }
      return 'idle';
    }

    if (state.phase === 'round_result' && result?.winnerId === p.id) {
      return 'winner';
    }

    if (state.phase === 'phase1_select') {
      return p.hasSelectedPhase1 ? 'ready' : 'thinking';
    }

    if (state.phase === 'phase2_select') {
      return p.hasSelectedPhase2 ? 'ready' : 'thinking';
    }

    return 'idle';
  };

  const avatarSize = compact ? 38 : 54;
  const isTensionDim = state.phase === 'phase2_reveal' && revealPhase === 'intro';

  // Dedicated non-overlapping announcement banner rendered BELOW the 3D table so cards are never covered
  const renderOutcomeBanner = () => {
    if (state.phase === 'phase1_reveal') {
      return (
        <div className="badge badge-gold animate-survive" style={{ fontSize: compact ? '0.82rem' : '1rem', padding: '7px 16px' }}>
          <Sparkles size={15} /> 全員の2枚が一斉公開されました！
        </div>
      );
    }

    if (state.phase === 'phase2_reveal' && result) {
      if (revealPhase === 'intro') {
        return (
          <div className="badge badge-gold" style={{ fontSize: compact ? '0.84rem' : '1.05rem', padding: '8px 18px', letterSpacing: '0.12em' }}>
            SHOWDOWN — 勝負開始！大きい数字からオープン...
          </div>
        );
      }
      if (revealPhase === 'flipping') {
        return (
          <div className="badge badge-gold" style={{ fontSize: compact ? '0.84rem' : '1.06rem', padding: '8px 18px' }}>
            大きい数字からオープン中...（{Math.min(revealedCount, result.entries.length)} / {result.entries.length}）
          </div>
        );
      }
      if (revealPhase === 'lockon') {
        return (
          <div className="badge badge-crimson animate-survive" style={{ fontSize: compact ? '0.84rem' : '1.06rem', padding: '8px 18px' }}>
            <Flame size={16} /> 数字 [{result.clashedNumbers.join(', ')}] 被り検知...!!
          </div>
        );
      }
      if (revealPhase === 'clash') {
        return (
          <div className="badge badge-crimson animate-survive" style={{ fontSize: compact ? '0.86rem' : '1.1rem', padding: '8px 20px' }}>
            <Flame size={17} /> CLASH!! [{result.clashedNumbers.join(', ')}] が粉砕消滅！
          </div>
        );
      }
      // winner stage
      if (result.winnerId) {
        return (
          <div
            className="panel-gold animate-survive"
            style={{
              padding: compact ? '8px 14px' : '11px 22px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: compact ? 8 : 12,
            }}
          >
            <Trophy size={compact ? 18 : 24} color="var(--gold-bright)" />
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 900, fontSize: compact ? '0.9rem' : '1.18rem', color: 'var(--gold-bright)' }}>
                {result.winnerName} 勝利！（最小ユニーク数字 {result.winningCard}）
              </div>
              {!result.isSuddenDeath && (
                <div style={{ fontSize: compact ? '0.72rem' : '0.84rem', color: 'var(--text-secondary)' }}>
                  {state.settings.mode === 'survival'
                    ? `+${result.winningCard} ポイント ＆ 勝利トークン +1 獲得`
                    : `+${result.winningCard} ポイント獲得`}
                </div>
              )}
            </div>
          </div>
        );
      }
      return (
        <div
          className="panel animate-survive"
          style={{
            padding: compact ? '8px 14px' : '10px 20px',
            borderColor: 'rgba(239, 68, 68, 0.55)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Ban size={compact ? 16 : 20} color="#fca5a5" />
          <span style={{ fontWeight: 800, fontSize: compact ? '0.86rem' : '1.05rem', color: '#fca5a5' }}>
            全員被り — 引き分け（勝者なし）
          </span>
        </div>
      );
    }

    if (state.phase === 'survival_check' && survival) {
      return (
        <div
          className="panel-gold animate-survive"
          style={{
            padding: compact ? '10px 14px' : '14px 24px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          {survival.survivedPlayerName ? (
            <>
              <span className="badge badge-emerald">
                <ShieldCheck size={14} /> SURVIVED
              </span>
              <span style={{ fontSize: compact ? '1.05rem' : '1.45rem', fontWeight: 900, color: 'var(--gold-bright)' }}>
                {survival.survivedPlayerName} が勝ち抜け確定！
              </span>
              {!compact && (
                <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  （
                  {survival.reason === 'points' && 'ポイント単独1位'}
                  {survival.reason === 'tokens' && '勝利トークン数優先'}
                  {survival.reason === 'last_win' && '直近ラウンド勝利優先'}
                  {survival.reason === 'sudden_death' && 'サドンデス勝利'}
                  {survival.reason === 'random' && 'ランダム抽選'}
                  ）
                </span>
              )}
            </>
          ) : (
            <span style={{ fontWeight: 800, color: '#fca5a5', fontSize: compact ? '0.88rem' : '1.05rem' }}>
              完全同点のため今回の勝ち抜けなし（ポイント持ち越し）
            </span>
          )}
        </div>
      );
    }

    return null;
  };

  const outcomeBanner = renderOutcomeBanner();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 6 : 10,
        ...(fillHeight ? { flex: 1, minHeight: 0, height: '100%' } : {}),
      }}
    >
      {/* Main 3D Oval Table Stage (completely free of center banners so cards are NEVER obstructed) */}
      <div
        className="stage-3d-wrapper"
        style={
          fillHeight
            ? { flex: 1, minHeight: 260 }
            : { height: compact ? 245 : 'clamp(460px, 60vh, 620px)' }
        }
      >
        {/* Overhead Volumetric Spotlight */}
        <div
          className="stage-spotlight-beam"
          style={{
            opacity: isTensionDim ? 0.35 : 1,
            transition: 'opacity 0.4s ease',
          }}
        />

        {/* Suspense Vignette Dim during Showdown Intro */}
        <div
          className="stage-tension-vignette"
          style={{ opacity: isTensionDim ? 1 : 0 }}
        />

        {/* Dramatic "勝負開始" Cut-In right before cards begin flipping */}
        {isTensionDim && (
          <div className="showdown-cutin">
            <div
              className="font-display"
              style={{
                fontSize: compact ? '0.72rem' : '0.95rem',
                color: 'var(--gold)',
                letterSpacing: '0.28em',
                marginBottom: 4,
              }}
            >
              SHOWDOWN
            </div>
            <div
              style={{
                fontSize: compact ? '1.55rem' : '2.45rem',
                fontWeight: 900,
                color: 'var(--gold-bright)',
                textShadow: '0 0 28px rgba(255, 217, 120, 0.75)',
              }}
            >
              勝負開始
            </div>
          </div>
        )}

        {/* 3D Tilted Felt & Brass Rim Table */}
        <div className="table-3d-scene">
          <div className="table-3d-surface">
            <div className="table-3d-inner-ring" />
            <div className="table-3d-center-emblem">
              <div
                className="font-display"
                style={{
                  fontSize: compact ? '0.85rem' : '1.65rem',
                  fontWeight: 900,
                  letterSpacing: '0.22em',
                  color: '#e6b84c',
                }}
              >
                REMOVE ONE
              </div>
              <div
                className="font-mono"
                style={{
                  fontSize: compact ? '0.52rem' : '0.76rem',
                  letterSpacing: '0.24em',
                  color: '#d4b66a',
                  marginTop: 2,
                }}
              >
                PRISON MATCH ARENA
              </div>
            </div>
          </div>
        </div>

        {/* Cards Placed on the Felt Surface (higher zIndex than nameplates so cards are always crisp and visible) */}
        {seats.map(({ player, cardX, cardY }) => {
          if (!participatingSet.has(player.id)) return null;

          const isPhase1Ready = state.phase === 'phase1_select' && player.hasSelectedPhase1;
          const showRevealedTwo =
            (state.phase === 'phase1_reveal' || state.phase === 'phase2_select') &&
            player.selectedTwo !== null;
          const isPhase2Reveal = state.phase === 'phase2_reveal' && result;
          const isRoundResult = state.phase === 'round_result' && result;

          const entry = result?.entries.find((e) => e.playerId === player.id);

          const revealRank = revealOrderMap.get(player.id) ?? 0;
          const isFlipped =
            revealPhase === 'lockon' ||
            revealPhase === 'clash' ||
            revealPhase === 'winner' ||
            (revealPhase === 'flipping' && revealRank < revealedCount);
          const isWaitingToFlip =
            revealPhase === 'intro' || (revealPhase === 'flipping' && !isFlipped);
          const isClashLockOn = revealPhase === 'lockon' && Boolean(entry?.isClashed);
          const revealFrontVariant: 'normal' | 'clashed' | 'winner' =
            (revealPhase === 'clash' || revealPhase === 'winner') && entry?.isClashed
              ? 'clashed'
              : revealPhase === 'winner' && entry?.isWinner
                ? 'winner'
                : 'normal';

          return (
            <div
              key={`cards-${player.id}`}
              style={{
                position: 'absolute',
                left: `${cardX}%`,
                top: `${cardY}%`,
                transform: 'translate(-50%, -50%)',
                zIndex: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: compact ? 4 : 8,
              }}
            >
              {/* Phase 1: Slid facedown pair */}
              {isPhase1Ready && (
                <>
                  <PlayingCard
                    variant="facedown"
                    size={compact ? 'xs' : 'sm'}
                    className="card-slide-in"
                    style={{ transform: 'rotate(-7deg)' }}
                  />
                  <PlayingCard
                    variant="facedown"
                    size={compact ? 'xs' : 'sm'}
                    className="card-slide-in"
                    style={{ transform: 'rotate(7deg)' }}
                  />
                </>
              )}

              {/* Phase 1 Reveal & Phase 2: Two revealed ivory playing cards on felt */}
              {showRevealedTwo && player.selectedTwo && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <div style={{ display: 'flex', gap: compact ? 4 : 8 }}>
                    {player.selectedTwo.map((num, idx) => (
                      <PlayingCard
                        key={num}
                        value={num}
                        variant="normal"
                        size={compact ? 'xs' : 'sm'}
                        className="animate-flip-in"
                        style={{
                          transform: idx === 0 ? 'rotate(-4deg)' : 'rotate(4deg)',
                          borderColor: player.hasSelectedPhase2 ? '#10b981' : undefined,
                        }}
                      />
                    ))}
                  </div>
                  {state.phase === 'phase2_select' && player.hasSelectedPhase2 && (
                    <div
                      style={{
                        background: '#10b981',
                        color: '#052e16',
                        borderRadius: 999,
                        padding: '1px 7px',
                        fontSize: compact ? '0.56rem' : '0.66rem',
                        fontWeight: 900,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        whiteSpace: 'nowrap',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.6)',
                      }}
                    >
                      <Lock size={compact ? 8 : 10} /> LOCKED
                    </div>
                  )}
                </div>
              )}

              {/* Phase 2 Reveal: True 3D Two-Sided Flip + Suspense Showdown Choreography */}
              {isPhase2Reveal && entry && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                  <FlipRevealCard
                    value={entry.chosenCard}
                    size={compact ? 'sm' : 'md'}
                    isFlipped={isFlipped}
                    flipDelayMs={0}
                    tension={isWaitingToFlip}
                    clashLockOn={isClashLockOn}
                    frontVariant={revealFrontVariant}
                  />
                  {!compact && isFlipped && (
                    <span
                      className="font-mono"
                      style={{
                        fontSize: '0.68rem',
                        color: '#7dd3fc',
                        background: 'rgba(9,9,15,0.82)',
                        padding: '2px 7px',
                        borderRadius: 6,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                      }}
                    >
                      <Snowflake size={10} /> {entry.removedCard}
                    </span>
                  )}
                </div>
              )}

              {/* Round Result: settled chosen card & next-round frozen badge */}
              {isRoundResult && entry && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <PlayingCard
                    value={entry.chosenCard}
                    variant={entry.isWinner ? 'winner' : entry.isClashed ? 'clashed' : 'normal'}
                    size={compact ? 'xs' : 'sm'}
                  />
                  <span
                    className="font-mono"
                    style={{
                      fontSize: compact ? '0.56rem' : '0.68rem',
                      color: '#7dd3fc',
                      background: 'rgba(9,9,15,0.82)',
                      padding: '1px 6px',
                      borderRadius: 6,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                  >
                    <Snowflake size={compact ? 8 : 10} /> {entry.removedCard}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        {/* Seated Players Around the Table Rim */}
        {seats.map(({ player, originalIndex, seatX, seatY }) => {
          const mood = getPlayerMood(player);
          const isMe = viewerPlayerId !== null && player.id === viewerPlayerId;
          const isSurvived = player.status === 'survived';

          return (
            <div
              key={`seat-${player.id}`}
              style={{
                position: 'absolute',
                left: `${seatX}%`,
                top: `${seatY}%`,
                transform: 'translate(-50%, -50%)',
                zIndex: isMe ? 18 : 15,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: compact ? 2 : 4,
                opacity: isSurvived ? 0.72 : 1,
              }}
            >
              <PlayerAvatar
                name={player.name}
                seatIndex={originalIndex}
                mood={mood}
                connected={player.connected}
                size={avatarSize}
                isMe={isMe}
              />

              {/* Nameplate & Chips */}
              <div
                style={{
                  background: isMe
                    ? 'rgba(30, 24, 12, 0.92)'
                    : mood === 'winner'
                      ? 'rgba(38, 30, 10, 0.94)'
                      : 'rgba(12, 14, 22, 0.88)',
                  border: `1px solid ${
                    mood === 'winner'
                      ? 'var(--gold)'
                      : isSurvived
                        ? 'rgba(16, 185, 129, 0.45)'
                        : isMe
                          ? 'rgba(230, 184, 76, 0.55)'
                          : 'rgba(255, 255, 255, 0.14)'
                  }`,
                  borderRadius: 9,
                  padding: compact ? '2px 7px' : '4px 10px',
                  textAlign: 'center',
                  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.7)',
                  minWidth: compact ? 68 : 98,
                  backdropFilter: 'blur(6px)',
                }}
              >
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: compact ? '0.68rem' : '0.82rem',
                    color: isMe ? 'var(--gold-bright)' : 'var(--text-primary)',
                    maxWidth: compact ? 74 : 110,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {player.name}
                </div>

                <div
                  className="font-mono"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    fontSize: compact ? '0.64rem' : '0.76rem',
                    marginTop: 1,
                  }}
                >
                  {isSurvived ? (
                    <span style={{ color: '#6ee7b7', fontWeight: 800 }}>
                      #{player.survivedOrder} 抜
                    </span>
                  ) : (
                    <>
                      <span style={{ color: 'var(--gold-bright)', fontWeight: 800 }}>
                        {player.points}pt
                      </span>
                      {state.settings.mode === 'survival' && (
                        <span
                          style={{
                            color: 'var(--text-secondary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 2,
                          }}
                        >
                          <Award size={compact ? 10 : 12} color="var(--gold)" />
                          {player.tokens}
                        </span>
                      )}
                      {!state.isSuddenDeath &&
                        player.frozenCard !== null &&
                        (state.phase === 'phase1_select' ||
                          state.phase === 'phase1_reveal' ||
                          state.phase === 'phase2_select') && (
                          <span
                            title="ロック中（今ラウンド使用不可）"
                            style={{
                              color: '#7dd3fc',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                              background: 'rgba(56, 189, 248, 0.16)',
                              border: '1px solid rgba(56, 189, 248, 0.35)',
                              borderRadius: 5,
                              padding: '0 4px',
                              fontWeight: 800,
                            }}
                          >
                            <Snowflake size={compact ? 8 : 10} />
                            {player.frozenCard}
                          </span>
                        )}
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dedicated Non-Overlapping Outcome Banner Below the Table */}
      {outcomeBanner && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: compact ? 42 : 58,
            textAlign: 'center',
          }}
        >
          {outcomeBanner}
        </div>
      )}
    </div>
  );
}
