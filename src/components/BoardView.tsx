import { useEffect, useRef } from 'react';
import {
  Award,
  BarChart3,
  ChevronRight,
  FastForward,
  Flame,
  LogOut,
  Mic2,
  RefreshCw,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getParticipatingPlayers } from '../game/engine';
import { ALL_CARDS, GameState, ROUNDS_PER_SET } from '../game/types';
import { soundEngine } from '../audio/soundEngine';
import { voiceEngine } from '../audio/voiceEngine';
import { RoundStartOverlay } from './GameMasterPanel';
import { getAvatarPalette } from './PlayerAvatar';
import { TableStage3D } from './TableStage3D';
import { TimerBadge } from './TimerBadge';

interface BoardViewProps {
  state: GameState;
  isHost: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onHostAdvance: () => void;
  onForceSubmit: () => void;
  onResetToLobby: () => void;
}

export function BoardView({
  state,
  isHost,
  muted,
  onToggleMute,
  onHostAdvance,
  onForceSubmit,
  onResetToLobby,
}: BoardViewProps) {
  const prevPhaseKeyRef = useRef('');

  useEffect(() => {
    const key = `${state.round}-${state.isSuddenDeath ? 'sd' : 'n'}-${state.phase}`;
    if (prevPhaseKeyRef.current === key) return;
    prevPhaseKeyRef.current = key;

    if (!isHost) return;

    if (state.phase === 'phase1_select') {
      const isSurvivalR =
        state.settings.mode === 'survival' &&
        !state.isSuddenDeath &&
        state.round > 0 &&
        state.round % state.settings.survivalInterval === 0;
      if (state.handJustReset) {
        voiceEngine.play('hand_reset');
      } else if (isSurvivalR) {
        voiceEngine.play('survival_round_start');
      } else {
        voiceEngine.play('round_start');
      }
    } else if (state.phase === 'phase1_reveal') {
      soundEngine.playPhase1Reveal();
      voiceEngine.play('phase1_reveal');
    } else if (state.phase === 'phase2_select') {
      voiceEngine.play('phase2_start');
    } else if (state.phase === 'survival_check' && state.lastSurvivalResult?.survivedPlayerId) {
      soundEngine.playSurvive();
      voiceEngine.play('survival_winner');
    }
  }, [
    isHost,
    state.phase,
    state.round,
    state.isSuddenDeath,
    state.handJustReset,
    state.settings.mode,
    state.settings.survivalInterval,
    state.lastSurvivalResult,
  ]);

  const participants = getParticipatingPlayers(state);
  const activeStandings = state.players
    .map((player, originalIndex) => ({ player, originalIndex }))
    .filter((item) => item.player.status === 'active')
    .sort((a, b) => {
      if (b.player.points !== a.player.points) return b.player.points - a.player.points;
      if (state.settings.mode === 'survival' && b.player.tokens !== a.player.tokens) {
        return b.player.tokens - a.player.tokens;
      }
      return (b.player.lastWinRound ?? 0) - (a.player.lastWinRound ?? 0);
    });

  const maxPoints = Math.max(1, ...activeStandings.map((item) => item.player.points));

  const survivedPlayers = state.players
    .filter((p) => p.status === 'survived')
    .sort((a, b) => (a.survivedOrder ?? 99) - (b.survivedOrder ?? 99));

  const isSurvivalRound =
    state.settings.mode === 'survival' &&
    !state.isSuddenDeath &&
    state.round > 0 &&
    state.round % state.settings.survivalInterval === 0;

  const phaseTitle = (() => {
    if (state.isSuddenDeath && state.phase === 'phase1_select') {
      return 'サドンデス：2枚を選択中';
    }
    if (state.isSuddenDeath && state.phase === 'phase2_select') {
      return 'サドンデス：勝負の1枚を選択中';
    }
    switch (state.phase) {
      case 'phase1_select':
        return 'PHASE 1 — 手札から2枚を選択';
      case 'phase1_reveal':
        return '全員の2枚を一斉公開！';
      case 'phase2_select':
        return 'PHASE 2 — 勝負する1枚を選択';
      case 'phase2_reveal':
        return '一斉オープン ＆ 勝敗判定';
      case 'round_result':
        return `第 ${state.round} ラウンド結果`;
      case 'survival_check':
        return '生存判定（勝ち抜け発表）';
      default:
        return '';
    }
  })();

  const readyCount =
    state.phase === 'phase1_select'
      ? participants.filter((p) => p.hasSelectedPhase1).length
      : state.phase === 'phase2_select'
        ? participants.filter((p) => p.hasSelectedPhase2).length
        : participants.length;

  const canAdvance =
    state.phase === 'phase1_reveal' ||
    state.phase === 'phase2_reveal' ||
    state.phase === 'round_result' ||
    state.phase === 'survival_check';

  const advanceLabel = (() => {
    if (state.phase === 'phase1_reveal') return 'フェーズ2へ';
    if (state.phase === 'phase2_reveal') return state.isSuddenDeath ? 'サドンデス確定' : '結果確認へ';
    if (state.phase === 'round_result') {
      if (state.settings.mode === 'survival' && state.round % state.settings.survivalInterval === 0) {
        return '生存判定へ';
      }
      if (state.settings.mode === 'points' && state.round >= state.settings.totalRounds) {
        return '最終結果へ';
      }
      return `第${state.round + 1}Rへ進む`;
    }
    if (state.phase === 'survival_check') {
      return state.players.filter((p) => p.status === 'active').length <= 1
        ? '最終結果へ'
        : `第${state.round + 1}Rへ進む`;
    }
    return '次へ';
  })();

  const lastResult = state.lastRoundResult;

  return (
    <div className="board-shell">
      <RoundStartOverlay state={state} />

      {/* Ultra-compact Top Control Strip so the 3D table takes maximum screen space */}
      <div
        style={{
          padding: '4px 10px',
          borderRadius: 12,
          background: 'rgba(18, 19, 29, 0.85)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-gold font-mono" style={{ fontSize: '0.72rem', padding: '2px 8px' }}>
            S{state.setNumber}·R{state.round}
            {state.settings.mode === 'points'
              ? `/${state.settings.totalRounds}`
              : ` (${state.roundInSet}/${ROUNDS_PER_SET})`}
          </span>

          {state.isSuddenDeath && (
            <span className="badge badge-crimson" style={{ fontSize: '0.7rem', padding: '2px 7px' }}>
              <Flame size={11} /> SD
            </span>
          )}

          {isSurvivalRound && (
            <span className="badge badge-emerald" style={{ fontSize: '0.7rem', padding: '2px 7px' }}>
              <Sparkles size={11} /> 勝ち抜けR
            </span>
          )}

          {state.handJustReset && state.phase === 'phase1_select' && (
            <span className="badge badge-ice" style={{ fontSize: '0.7rem', padding: '2px 7px' }}>
              <RefreshCw size={10} /> リセット
            </span>
          )}

          <span
            style={{
              fontWeight: 800,
              fontSize: '0.84rem',
              color: state.isSuddenDeath ? '#fca5a5' : 'var(--text-primary)',
            }}
          >
            {phaseTitle}
          </span>

          {(state.phase === 'phase1_select' || state.phase === 'phase2_select') && (
            <span className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--gold-bright)', fontWeight: 700 }}>
              ({readyCount}/{participants.length})
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <TimerBadge endsAt={state.phaseEndsAt} playSound={isHost} />

          {isHost && (state.phase === 'phase1_select' || state.phase === 'phase2_select') && (
            <button
              type="button"
              className="btn-danger"
              onClick={onForceSubmit}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '5px 10px',
                fontSize: '0.76rem',
                borderRadius: 9,
              }}
            >
              <FastForward size={13} />
              強制進行
            </button>
          )}

          {isHost && canAdvance && (
            <button
              type="button"
              className="btn-primary"
              onClick={onHostAdvance}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                padding: '6px 14px',
                fontSize: '0.84rem',
                borderRadius: 9,
              }}
            >
              {advanceLabel}
              <ChevronRight size={15} />
            </button>
          )}

          <button
            type="button"
            className="btn-ghost"
            onClick={onToggleMute}
            title={muted ? '効果音ONにする' : '効果音ミュート'}
            style={{ padding: 5 }}
          >
            {muted ? <VolumeX size={16} color="#fca5a5" /> : <Volume2 size={16} color="var(--gold)" />}
          </button>

          {isHost && (
            <button
              type="button"
              className="btn-ghost"
              title="ロビーへ戻る"
              onClick={() => {
                if (window.confirm('ゲームを中断してロビーに戻りますか？')) {
                  onResetToLobby();
                }
              }}
              style={{ padding: 5, color: 'var(--text-muted)' }}
            >
              <LogOut size={15} />
            </button>
          )}

          <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
            {state.roomCode}
          </span>
        </div>
      </div>

      {/* Main Content: 3D Table + Standings Bar Chart Sidebar (Landscape: Row, Portrait: Column) */}
      <div className="board-main">
        {/* 3D Table Area */}
        <div className="board-table-col">
          <TableStage3D state={state} playAudio={isHost} fillHeight />
        </div>

        {/* Right / Bottom Live Standings Bar Chart & GM Panel */}
        <div className="board-side-col">
          {/* GM Round Result Summary (compact) */}
          {state.phase === 'round_result' && lastResult && (
            <div className="panel-gold soft-fade-in" style={{ padding: '10px 12px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  color: 'var(--gold)',
                  marginBottom: 4,
                }}
              >
                <Mic2 size={12} /> GAME MASTER
              </div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800, lineHeight: 1.5 }}>
                {lastResult.winnerName ? (
                  <>
                    <Trophy size={14} color="var(--gold-bright)" style={{ verticalAlign: '-2px', marginRight: 4 }} />
                    <span style={{ color: 'var(--gold-bright)' }}>{lastResult.winnerName}</span> が
                    「{lastResult.winningCard}」で{' '}
                    <span style={{ color: 'var(--gold-bright)' }}>+{lastResult.winningCard}pt</span>
                    {state.settings.mode === 'survival' ? '＆トークン' : ''}獲得！
                  </>
                ) : (
                  <span style={{ color: '#fca5a5' }}>全員バッティング — 引き分け（得点なし）</span>
                )}
              </div>
            </div>
          )}

          {/* Live Standings Bar Chart */}
          <div className="panel" style={{ padding: '12px 14px', flex: 1, minHeight: 0, overflowY: 'auto' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 10,
                fontSize: '0.82rem',
                fontWeight: 800,
                color: 'var(--gold-bright)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <BarChart3 size={15} />
                現在の順位（スコア）
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                {state.settings.mode === 'survival' ? '1位勝ち抜け' : '合計pt勝負'}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {activeStandings.map(({ player, originalIndex }, rankIdx) => {
                const palette = getAvatarPalette(originalIndex);
                const pct = player.points > 0 ? Math.max(8, Math.round((player.points / maxPoints) * 100)) : 0;
                const isFirst = rankIdx === 0 && player.points > 0;

                return (
                  <div key={player.id}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.8rem',
                        marginBottom: 4,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span
                          className="font-mono"
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: 5,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.7rem',
                            fontWeight: 800,
                            background: isFirst ? 'var(--gold)' : 'rgba(255,255,255,0.08)',
                            color: isFirst ? '#09090f' : 'var(--text-secondary)',
                          }}
                        >
                          {rankIdx + 1}
                        </span>
                        <span
                          style={{
                            fontWeight: 700,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {player.name}
                        </span>
                      </div>

                      <div className="font-mono" style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                        <strong style={{ color: isFirst ? 'var(--gold-bright)' : 'var(--text-primary)' }}>
                          {player.points}pt
                        </strong>
                        {state.settings.mode === 'survival' && (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                            <Award size={11} color="var(--gold)" />
                            {player.tokens}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Horizontal Bar */}
                    <div
                      style={{
                        width: '100%',
                        height: 9,
                        borderRadius: 999,
                        background: 'rgba(255, 255, 255, 0.07)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: isFirst
                            ? 'linear-gradient(90deg, #d99b26, #ffe082)'
                            : palette.bg,
                          boxShadow: isFirst ? '0 0 10px rgba(255, 217, 120, 0.5)' : 'none',
                          transition: 'width 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </div>

                    {/* Inline Card Counting strip when enabled */}
                    {state.settings.showCardCounting && !state.isSuddenDeath && (
                      <div style={{ display: 'flex', gap: 3, marginTop: 4 }}>
                        {ALL_CARDS.map((num) => {
                          const isUsed = player.usedCards.includes(num);
                          const isFrozen = player.frozenCard === num;
                          return (
                            <span
                              key={num}
                              className="font-mono"
                              style={{
                                flex: 1,
                                textAlign: 'center',
                                fontSize: '0.64rem',
                                fontWeight: 700,
                                borderRadius: 3,
                                background: isUsed
                                  ? 'transparent'
                                  : isFrozen
                                    ? 'var(--ice-dim)'
                                    : 'rgba(255,255,255,0.06)',
                                color: isUsed
                                  ? 'var(--text-muted)'
                                  : isFrozen
                                    ? '#7dd3fc'
                                    : 'var(--text-secondary)',
                                textDecoration: isUsed ? 'line-through' : 'none',
                                opacity: isUsed ? 0.32 : 1,
                              }}
                            >
                              {isFrozen ? <Snowflake size={8} style={{ verticalAlign: 'middle' }} /> : num}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Survived Players inside the sidebar */}
            {survivedPlayers.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                <div
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    color: '#6ee7b7',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    marginBottom: 6,
                  }}
                >
                  <ShieldCheck size={13} /> 勝ち抜け確定
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {survivedPlayers.map((p) => (
                    <span
                      key={p.id}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'rgba(16, 185, 129, 0.14)',
                        border: '1px solid rgba(16, 185, 129, 0.32)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        color: '#a7f3d0',
                      }}
                    >
                      #{p.survivedOrder} {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
