import { useEffect, useRef, useState } from 'react';
import { Award, Crown, Mic2, RefreshCw, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { GameState, PlayerState, ROUNDS_PER_SET } from '../game/types';

function getSortedStandings(players: PlayerState[]): PlayerState[] {
  return players
    .filter((p) => p.status === 'active')
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.tokens !== a.tokens) return b.tokens - a.tokens;
      return (b.lastWinRound ?? 0) - (a.lastWinRound ?? 0);
    });
}

interface RoundStartOverlayProps {
  state: GameState;
}

/**
 * Brief dramatic Game Master announcement banner whenever a new round (or sudden death) begins.
 * Auto-dismisses after 2.6 seconds or on tap.
 */
export function RoundStartOverlay({ state }: RoundStartOverlayProps) {
  const [visible, setVisible] = useState(false);
  const lastKeyRef = useRef<string>('');

  const roundKey = `${state.round}-${state.isSuddenDeath ? 'sd' : 'norm'}-${state.phase === 'phase1_select' ? 'p1' : 'other'}`;

  useEffect(() => {
    if (state.phase !== 'phase1_select') {
      setVisible(false);
      return;
    }
    const triggerKey = `${state.round}-${state.isSuddenDeath ? 'sd' : 'norm'}`;
    if (lastKeyRef.current === triggerKey) return;
    lastKeyRef.current = triggerKey;

    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 3400);
    return () => clearTimeout(timer);
  }, [roundKey, state.phase, state.round, state.isSuddenDeath]);

  if (!visible) return null;

  const isSurvivalRound =
    state.settings.mode === 'survival' &&
    !state.isSuddenDeath &&
    state.round > 0 &&
    state.round % state.settings.survivalInterval === 0;

  return (
    <div
      onClick={() => setVisible(false)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(5, 6, 10, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        cursor: 'pointer',
      }}
    >
      <div
        className="panel-gold animate-survive"
        style={{
          maxWidth: 460,
          width: '100%',
          padding: '28px 24px',
          textAlign: 'center',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.85), 0 0 40px rgba(230, 184, 76, 0.25)',
        }}
      >
        <div
          className="badge badge-gold"
          style={{ marginBottom: 12, fontSize: '0.74rem', letterSpacing: '0.14em' }}
        >
          <Mic2 size={13} /> GAME MASTER
        </div>

        <div
          className="font-display"
          style={{
            fontSize: 'clamp(1.6rem, 6vw, 2.3rem)',
            fontWeight: 900,
            color: 'var(--gold-bright)',
            letterSpacing: '0.08em',
            marginBottom: 10,
          }}
        >
          {state.isSuddenDeath ? 'サドンデス 開始' : `第 ${state.round} ラウンド 開始`}
        </div>

        <div style={{ fontSize: '0.92rem', color: 'var(--text-primary)', lineHeight: 1.7 }}>
          {state.isSuddenDeath ? (
            <>
              完全同点のため、対象プレイヤーによる<br />
              <strong>1〜8 専用手札での1ラウンド決戦</strong>を行います。
            </>
          ) : state.handJustReset ? (
            <>
              <span style={{ color: '#7dd3fc', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <RefreshCw size={14} /> セット終了・手札リセット！
              </span>
              <br />
              全員の手札が <strong>1〜8</strong> に戻りました。2枚を選んでください。
            </>
          ) : isSurvivalRound ? (
            <>
              このラウンド終了後、<strong style={{ color: '#6ee7b7' }}>ポイント1位が勝ち抜け</strong>となります。
              <br />
              運命の2枚を選んでください。
            </>
          ) : (
            <>
              SET {state.setNumber}（{state.roundInSet} / {ROUNDS_PER_SET}）<br />
              手札から公開する <strong>2枚</strong> を選んでください。
            </>
          )}
        </div>

        <div style={{ marginTop: 14, fontSize: '0.72rem', color: 'var(--text-muted)' }}>
          タップで閉じる
        </div>
      </div>
    </div>
  );
}

interface GameMasterResultBoardProps {
  state: GameState;
  compact?: boolean;
}

/**
 * Detailed Game Master narration & live standings shown during round_result and survival_check.
 */
export function GameMasterResultBoard({ state, compact = false }: GameMasterResultBoardProps) {
  const standings = getSortedStandings(state.players);
  const result = state.lastRoundResult;
  const survival = state.lastSurvivalResult;

  if (state.phase === 'round_result' && result) {
    const isNextSurvival =
      state.settings.mode === 'survival' &&
      state.round % state.settings.survivalInterval === 0;
    const isLastPointsRound =
      state.settings.mode === 'points' && state.round >= state.settings.totalRounds;
    const leader = standings[0];

    return (
      <div
        className="panel-gold soft-fade-in"
        style={{
          padding: compact ? '14px 14px' : '18px 22px',
          display: 'flex',
          flexDirection: 'column',
          gap: compact ? 12 : 14,
        }}
      >
        {/* GM Header & Result Narration */}
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.72rem',
              fontWeight: 800,
              letterSpacing: '0.12em',
              color: 'var(--gold)',
              marginBottom: 6,
            }}
          >
            <Mic2 size={13} /> GAME MASTER — 第 {state.round} ラウンド結果
          </div>

          <div
            style={{
              fontSize: compact ? '0.95rem' : '1.12rem',
              fontWeight: 800,
              lineHeight: 1.55,
              color: 'var(--text-primary)',
            }}
          >
            {result.winnerName ? (
              <>
                <Trophy
                  size={compact ? 16 : 19}
                  color="var(--gold-bright)"
                  style={{ verticalAlign: '-3px', marginRight: 6 }}
                />
                <span style={{ color: 'var(--gold-bright)' }}>{result.winnerName}</span> が数字「
                <span className="font-mono">{result.winningCard}</span>」で勝利し、
                <span style={{ color: 'var(--gold-bright)' }}>
                  +{result.winningCard} ポイント
                </span>
                {state.settings.mode === 'survival' ? '（＆勝利トークン1個）' : ''}を獲得しました！
              </>
            ) : (
              <>
                全員の数字がバッティングしたため、第{state.round}ラウンドは
                <span style={{ color: '#fca5a5' }}>引き分け（得点なし）</span>となりました。
              </>
            )}
          </div>
        </div>

        {/* Live Standings Leaderboard */}
        <div
          style={{
            background: 'rgba(9, 9, 15, 0.55)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 12,
            padding: compact ? '10px 12px' : '12px 16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
              fontSize: '0.78rem',
              fontWeight: 700,
              color: 'var(--text-secondary)',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Crown size={14} color="var(--gold)" />
              現在の順位
            </span>
            {leader && (
              <span style={{ color: 'var(--gold-bright)' }}>
                首位：{leader.name}（{leader.points}pt）
              </span>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 6,
            }}
          >
            {standings.map((p, idx) => (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: idx === 0 ? 'rgba(230, 184, 76, 0.14)' : 'rgba(255, 255, 255, 0.04)',
                  border: `1px solid ${idx === 0 ? 'rgba(230, 184, 76, 0.4)' : 'transparent'}`,
                  fontSize: compact ? '0.82rem' : '0.88rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span
                    className="font-mono"
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 5,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '0.74rem',
                      background: idx === 0 ? 'var(--gold)' : 'rgba(255,255,255,0.1)',
                      color: idx === 0 ? '#09090f' : 'var(--text-secondary)',
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span
                    style={{
                      fontWeight: 700,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {p.name}
                  </span>
                </div>

                <div className="font-mono" style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <strong style={{ color: 'var(--gold-bright)' }}>{p.points}pt</strong>
                  {state.settings.mode === 'survival' && (
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                      <Award size={11} color="var(--gold)" />
                      {p.tokens}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Next Step Preview */}
        <div
          style={{
            fontSize: compact ? '0.78rem' : '0.86rem',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <Sparkles size={14} color="var(--gold)" />
          {isNextSurvival
            ? 'このあと、ポイント1位のプレイヤーを決定する「生存判定」を行います。'
            : isLastPointsRound
              ? '全ラウンドが終了しました。最終結果を発表します。'
              : `準備が整い次第、第 ${state.round + 1} ラウンドを開始します。`}
        </div>
      </div>
    );
  }

  if (state.phase === 'survival_check' && survival) {
    return (
      <div
        className="panel-gold soft-fade-in"
        style={{
          padding: compact ? '14px 14px' : '18px 22px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.72rem',
            fontWeight: 800,
            letterSpacing: '0.12em',
            color: 'var(--gold)',
            marginBottom: 6,
          }}
        >
          <Mic2 size={13} /> GAME MASTER — 生存判定アナウンス
        </div>

        {survival.survivedPlayerName ? (
          <div style={{ fontSize: compact ? '0.92rem' : '1.05rem', lineHeight: 1.65 }}>
            <ShieldCheck
              size={18}
              color="#10b981"
              style={{ verticalAlign: '-3px', marginRight: 5 }}
            />
            <strong style={{ color: 'var(--gold-bright)' }}>{survival.survivedPlayerName}</strong> が
            <strong style={{ color: '#6ee7b7' }}>勝ち抜け確定</strong>となりました！
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              残るプレイヤーのポイントは <strong>0</strong> にリセットされます（勝利トークンは引き継がれます）。
            </div>
          </div>
        ) : (
          <div style={{ fontSize: compact ? '0.9rem' : '1rem', color: '#fca5a5', fontWeight: 700 }}>
            完全同点のため、今回の勝ち抜け者はいません。現在のポイントをそのまま持ち越します。
          </div>
        )}
      </div>
    );
  }

  return null;
}
