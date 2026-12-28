import { useEffect, useRef } from 'react';
import {
  ChevronRight,
  FastForward,
  Flame,
  RefreshCw,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getParticipatingPlayers } from '../game/engine';
import { ALL_CARDS, GameState, ROUNDS_PER_SET } from '../game/types';
import { soundEngine } from '../audio/soundEngine';
import { GameMasterResultBoard, RoundStartOverlay } from './GameMasterPanel';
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
  const prevPhaseRef = useRef(state.phase);

  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = state.phase;
    if (prev === state.phase) return;

    if (state.phase === 'phase1_reveal') {
      soundEngine.playPhase1Reveal();
    } else if (state.phase === 'survival_check' && state.lastSurvivalResult?.survivedPlayerId) {
      soundEngine.playSurvive();
    }
  }, [state.phase, state.lastSurvivalResult]);

  const participants = getParticipatingPlayers(state);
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
        return 'PHASE 2 — 勝負する1枚を選択（REMOVE ONE）';
      case 'phase2_reveal':
        return '一斉オープン ＆ 勝敗判定';
      case 'round_result':
        return `ROUND ${state.round} 結果`;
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

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', padding: '14px 20px 32px' }}>
      <RoundStartOverlay state={state} />

      {/* Top Scoreboard Header */}
      <div
        className="panel"
        style={{
          padding: '12px 18px',
          marginBottom: 14,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div
            className="font-display"
            style={{
              fontWeight: 900,
              fontSize: '1.2rem',
              color: 'var(--gold-bright)',
              letterSpacing: '0.08em',
            }}
          >
            REMOVE ONE
          </div>

          <div className="font-mono" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-gold">
              SET {state.setNumber} · R{state.round}
              {state.settings.mode === 'points'
                ? ` / ${state.settings.totalRounds}`
                : ` (${state.roundInSet}/${ROUNDS_PER_SET})`}
            </span>

            {state.isSuddenDeath && (
              <span className="badge badge-crimson">
                <Flame size={13} /> SUDDEN DEATH
              </span>
            )}

            {isSurvivalRound && (
              <span className="badge badge-emerald">
                <Sparkles size={13} /> 勝ち抜け判定ラウンド
              </span>
            )}

            {state.handJustReset && state.phase === 'phase1_select' && (
              <span className="badge badge-ice">
                <RefreshCw size={12} /> 手札1〜8リセット
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TimerBadge endsAt={state.phaseEndsAt} playSound={isHost} large />
          <button
            type="button"
            className="btn-ghost"
            onClick={onToggleMute}
            title={muted ? '効果音ONにする' : '効果音ミュート'}
            style={{ padding: 8 }}
          >
            {muted ? <VolumeX size={20} color="#fca5a5" /> : <Volume2 size={20} color="var(--gold)" />}
          </button>
          <span
            className="font-mono"
            style={{ fontSize: '0.82rem', color: 'var(--text-muted)', paddingLeft: 4 }}
          >
            ROOM {state.roomCode}
          </span>
        </div>
      </div>

      {/* Phase Title Bar */}
      <div
        style={{
          textAlign: 'center',
          marginBottom: 14,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h2
            style={{
              margin: 0,
              fontSize: 'clamp(1.1rem, 2.5vw, 1.55rem)',
              fontWeight: 900,
              letterSpacing: '0.04em',
              color: state.isSuddenDeath ? '#fca5a5' : 'var(--text-primary)',
            }}
          >
            {phaseTitle}
          </h2>
          {(state.phase === 'phase1_select' || state.phase === 'phase2_select') && (
            <span className="badge badge-gold font-mono" style={{ fontSize: '0.86rem' }}>
              完了 {readyCount} / {participants.length}
            </span>
          )}
        </div>
        {state.phase === 'phase2_select' && (
          <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            勝負する1枚を選べ。最少のカードが勝利する。ただし数字がバッティングしたら得点を獲得できない。
          </div>
        )}
      </div>

      {/* Main 3D Prison Match Table Stage */}
      <div style={{ marginBottom: 16 }}>
        <TableStage3D state={state} playAudio={isHost} />
      </div>

      {/* Game Master Narration & Live Standings (Round Result / Survival Check) */}
      {(state.phase === 'round_result' || state.phase === 'survival_check') && (
        <div style={{ marginBottom: 16 }}>
          <GameMasterResultBoard state={state} />
        </div>
      )}

      {/* Optional Card Counting Strip (when enabled in settings) */}
      {state.settings.showCardCounting && !state.isSuddenDeath && (
        <div
          className="panel"
          style={{
            padding: '12px 16px',
            marginBottom: 14,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 10,
          }}
        >
          {participants.map((p) => (
            <div
              key={p.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '6px 10px',
                borderRadius: 10,
                background: 'var(--bg-elevated)',
              }}
            >
              <span
                style={{
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  maxWidth: 80,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {p.name}
              </span>
              <div style={{ display: 'flex', gap: 3 }}>
                {ALL_CARDS.map((num) => {
                  const isUsed = p.usedCards.includes(num);
                  const isFrozen = p.frozenCard === num;
                  return (
                    <span
                      key={num}
                      className="font-mono"
                      style={{
                        width: 19,
                        textAlign: 'center',
                        padding: '2px 0',
                        borderRadius: 4,
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        background: isUsed
                          ? 'rgba(255,255,255,0.03)'
                          : isFrozen
                            ? 'var(--ice-dim)'
                            : 'rgba(255,255,255,0.1)',
                        color: isUsed
                          ? 'var(--text-muted)'
                          : isFrozen
                            ? '#7dd3fc'
                            : 'var(--text-primary)',
                        textDecoration: isUsed ? 'line-through' : 'none',
                        opacity: isUsed ? 0.35 : 1,
                      }}
                    >
                      {isFrozen ? <Snowflake size={9} style={{ verticalAlign: 'middle' }} /> : num}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Survived Players Bar */}
      {survivedPlayers.length > 0 && (
        <div
          className="panel"
          style={{
            padding: '10px 16px',
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span className="badge badge-emerald">
            <ShieldCheck size={14} /> 勝ち抜け確定
          </span>
          {survivedPlayers.map((p) => (
            <span
              key={p.id}
              style={{
                padding: '4px 12px',
                borderRadius: 999,
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                fontSize: '0.84rem',
                fontWeight: 700,
                color: '#a7f3d0',
              }}
            >
              #{p.survivedOrder} {p.name} (R{p.survivedAtRound})
            </span>
          ))}
        </div>
      )}

      {/* Host Control Bar */}
      {isHost && (
        <div
          className="panel"
          style={{
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              if (window.confirm('ゲームを中断してロビーに戻りますか？')) {
                onResetToLobby();
              }
            }}
            style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}
          >
            ロビーへ戻る
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {(state.phase === 'phase1_select' || state.phase === 'phase2_select') && (
              <button
                type="button"
                className="btn-danger"
                onClick={onForceSubmit}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}
              >
                <FastForward size={15} />
                未選択者をランダム強制進行
              </button>
            )}

            {(state.phase === 'phase1_reveal' ||
              state.phase === 'phase2_reveal' ||
              state.phase === 'round_result' ||
              state.phase === 'survival_check') && (
              <button
                type="button"
                className="btn-primary"
                onClick={onHostAdvance}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '11px 22px' }}
              >
                {state.phase === 'phase1_reveal' && 'フェーズ2へ進む'}
                {state.phase === 'phase2_reveal' && (state.isSuddenDeath ? 'サドンデス結果を確定' : '結果確認へ進む')}
                {state.phase === 'round_result' &&
                  (state.settings.mode === 'survival' &&
                  state.round % state.settings.survivalInterval === 0
                    ? '生存判定へ進む'
                    : state.settings.mode === 'points' && state.round >= state.settings.totalRounds
                      ? '最終結果を見る'
                      : '次のラウンドへ')}
                {state.phase === 'survival_check' &&
                  (state.players.filter((p) => p.status === 'active').length <= 1
                    ? '最終結果を見る'
                    : '次のラウンドへ')}
                <ChevronRight size={18} />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
