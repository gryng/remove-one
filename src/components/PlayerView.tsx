import { useEffect, useState } from 'react';
import {
  Award,
  Check,
  Eye,
  EyeOff,
  Flame,
  Lock,
  ShieldCheck,
  Snowflake,
} from 'lucide-react';
import { getAvailableCards, getParticipatingPlayers } from '../game/engine';
import { ALL_CARDS, CardNumber, GameState, ROUNDS_PER_SET } from '../game/types';
import { soundEngine } from '../audio/soundEngine';
import { GameMasterResultBoard, RoundStartOverlay } from './GameMasterPanel';
import { PlayingCard } from './PlayingCard';
import { TableStage3D } from './TableStage3D';
import { TimerBadge } from './TimerBadge';

interface PlayerViewProps {
  state: GameState;
  playerId: string;
  onSelectPhase1: (cards: [CardNumber, CardNumber]) => void;
  onSelectPhase2: (chosenCard: CardNumber) => void;
}

export function PlayerView({
  state,
  playerId,
  onSelectPhase1,
  onSelectPhase2,
}: PlayerViewProps) {
  const me = state.players.find((p) => p.id === playerId);
  const participants = getParticipatingPlayers(state);
  const isParticipating = participants.some((p) => p.id === playerId);

  const [draftTwo, setDraftTwo] = useState<CardNumber[]>([]);
  const [draftOne, setDraftOne] = useState<CardNumber | null>(null);
  const [peeking, setPeeking] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'counting'>('table');

  // Reset local drafts on phase / round changes; auto-preselect on R6 when only 2 cards remain
  useEffect(() => {
    setPeeking(false);
    setDraftOne(null);
    if (state.phase === 'phase1_select' && me && isParticipating) {
      const avail = getAvailableCards(me, state.isSuddenDeath);
      if (avail.length === 2) {
        setDraftTwo([avail[0], avail[1]]);
      } else {
        setDraftTwo([]);
      }
    } else {
      setDraftTwo([]);
    }
  }, [state.phase, state.round, state.isSuddenDeath, isParticipating, me?.id]);

  if (!me) {
    return (
      <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-secondary)' }}>
        プレイヤー情報を読み込み中...
      </div>
    );
  }

  const availableCards = getAvailableCards(me, state.isSuddenDeath);

  const toggleDraftCard = (card: CardNumber) => {
    if (!availableCards.includes(card)) return;
    soundEngine.playCardTap();
    setDraftTwo((prev) => {
      if (prev.includes(card)) {
        return prev.filter((c) => c !== card);
      }
      if (prev.length >= 2) {
        return [prev[1], card];
      }
      return [...prev, card];
    });
  };

  const handleConfirmPhase1 = () => {
    if (draftTwo.length !== 2) return;
    soundEngine.playLockIn();
    onSelectPhase1([draftTwo[0], draftTwo[1]]);
  };

  const handleConfirmPhase2 = () => {
    if (draftOne === null) return;
    soundEngine.playLockIn();
    onSelectPhase2(draftOne);
  };

  const others = participants.filter((p) => p.id !== playerId);
  const othersWithLockedCard = !state.isSuddenDeath
    ? others.filter((p) => p.frozenCard !== null)
    : [];

  return (
    <div
      style={{
        maxWidth: 520,
        margin: '0 auto',
        padding: '10px 12px 36px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <RoundStartOverlay state={state} />

      {/* Top Player Status Bar */}
      <div
        className="panel"
        style={{
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontWeight: 800, fontSize: '0.98rem' }}>{me.name}</span>
            {me.status === 'survived' && (
              <span className="badge badge-emerald" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                勝ち抜け済
              </span>
            )}
          </div>
          <div className="font-mono" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
            SET {state.setNumber} · R{state.round}
            {state.settings.mode === 'points'
              ? `/${state.settings.totalRounds}`
              : ` (${state.roundInSet}/${ROUNDS_PER_SET})`}
            {state.isSuddenDeath && ' · SD'}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <TimerBadge endsAt={state.phaseEndsAt} />
          <div style={{ textAlign: 'right' }}>
            <div className="font-mono" style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--gold-bright)' }}>
              {me.points}pt
            </div>
            <div
              className="font-mono"
              style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 3 }}
            >
              <Award size={12} color="var(--gold)" /> {me.tokens}
            </div>
          </div>
        </div>
      </div>

      {/* Sudden death banner */}
      {state.isSuddenDeath && (
        <div
          className="badge badge-crimson"
          style={{ justifyContent: 'center', padding: '7px 12px', fontSize: '0.84rem' }}
        >
          <Flame size={15} />
          {isParticipating
            ? 'サドンデス！1〜8の専用手札で1R勝負！'
            : '同点プレイヤーによるサドンデス実施中（観戦）'}
        </div>
      )}

      {/* First-Person 3D Table View */}
      <div>
        {state.settings.showCardCounting && !state.isSuddenDeath && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginBottom: 6 }}>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: '0.74rem',
                fontWeight: 700,
                background: viewMode === 'table' ? 'var(--gold-dim)' : 'var(--bg-surface)',
                color: viewMode === 'table' ? 'var(--gold-bright)' : 'var(--text-muted)',
                border: `1px solid ${viewMode === 'table' ? 'rgba(230,184,76,0.4)' : 'var(--border-subtle)'}`,
              }}
            >
              3Dテーブル
            </button>
            <button
              type="button"
              onClick={() => setViewMode('counting')}
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                fontSize: '0.74rem',
                fontWeight: 700,
                background: viewMode === 'counting' ? 'var(--gold-dim)' : 'var(--bg-surface)',
                color: viewMode === 'counting' ? 'var(--gold-bright)' : 'var(--text-muted)',
                border: `1px solid ${viewMode === 'counting' ? 'rgba(230,184,76,0.4)' : 'var(--border-subtle)'}`,
              }}
            >
              使用済み一覧
            </button>
          </div>
        )}

        {viewMode === 'table' ? (
          <TableStage3D state={state} viewerPlayerId={playerId} compact />
        ) : (
          <div className="panel" style={{ padding: 14 }}>
            <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 10, color: 'var(--gold)' }}>
              他プレイヤーの使用済みカード
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {others.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'var(--bg-elevated)',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>{p.name}</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {ALL_CARDS.map((n) => {
                      const used = p.usedCards.includes(n);
                      return (
                        <span
                          key={n}
                          className="font-mono"
                          style={{
                            width: 19,
                            textAlign: 'center',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            color: used ? 'var(--text-muted)' : 'var(--text-primary)',
                            textDecoration: used ? 'line-through' : 'none',
                            opacity: used ? 0.35 : 1,
                          }}
                        >
                          {n}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Game Master Narration & Standings during round_result / survival_check */}
      {(state.phase === 'round_result' || state.phase === 'survival_check') && (
        <GameMasterResultBoard state={state} compact />
      )}

      {/* Survived / Non-participating Spectator Notice */}
      {!isParticipating && state.phase !== 'phase2_reveal' && state.phase !== 'survival_check' && state.phase !== 'round_result' && (
        <div className="panel-gold" style={{ padding: 16, textAlign: 'center' }}>
          <ShieldCheck size={26} color="#10b981" style={{ marginBottom: 6 }} />
          <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#6ee7b7' }}>
            {me.status === 'survived' ? 'あなたは勝ち抜け確定済みです！' : 'サドンデス観戦中'}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            テーブル上の攻防を観戦しましょう。
          </div>
        </div>
      )}

      {/* PHASE 1: Select 2 cards from a single horizontal scrollable row */}
      {state.phase === 'phase1_select' && isParticipating && (
        <div className="panel" style={{ padding: 14 }}>
          {/* Other players' currently locked (frozen) cards reference */}
          {othersWithLockedCard.length > 0 && (
            <div
              style={{
                marginBottom: 12,
                padding: '9px 11px',
                borderRadius: 10,
                background: 'rgba(56, 189, 248, 0.08)',
                border: '1px solid rgba(56, 189, 248, 0.28)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  color: '#7dd3fc',
                  marginBottom: 6,
                }}
              >
                <Snowflake size={13} />
                他プレイヤーのロック中（今R使用不可）
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {othersWithLockedCard.map((p) => (
                  <span
                    key={p.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '3px 8px',
                      borderRadius: 999,
                      background: 'rgba(9, 9, 15, 0.65)',
                      border: '1px solid rgba(56, 189, 248, 0.3)',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                    }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{p.name}</span>
                    <strong className="font-mono" style={{ color: '#bae6fd' }}>
                      {p.frozenCard}
                    </strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--gold-bright)' }}>
                PHASE 1：公開する2枚を選択
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                {availableCards.length === 2
                  ? 'セット最終Rのため残り2枚が自動選択されています'
                  : '手札を横にスクロールして2枚選んでください'}
              </div>
            </div>
            <span className="font-mono badge badge-gold">{draftTwo.length} / 2</span>
          </div>

          {me.hasSelectedPhase1 ? (
            /* Stealth Locked Mask to prevent peeking */
            <div
              style={{
                padding: '20px 14px',
                borderRadius: 14,
                background: '#0b0c12',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                textAlign: 'center',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginBottom: 14 }}>
                {peeking && me.selectedTwo ? (
                  me.selectedTwo.map((c) => (
                    <PlayingCard key={c} value={c} variant="selected" size="md" />
                  ))
                ) : (
                  <>
                    <PlayingCard variant="facedown" size="md" style={{ transform: 'rotate(-5deg)' }} />
                    <PlayingCard variant="facedown" size="md" style={{ transform: 'rotate(5deg)' }} />
                  </>
                )}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#6ee7b7', fontSize: '0.9rem', marginBottom: 4 }}>
                <Lock size={15} color="#10b981" />
                2枚をテーブルへ伏せました（覗き見防止）
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 12 }}>
                他プレイヤーの選択完了を待っています...
              </div>

              <button
                type="button"
                className="btn-secondary"
                onPointerDown={() => setPeeking(true)}
                onPointerUp={() => setPeeking(false)}
                onPointerLeave={() => setPeeking(false)}
                onPointerCancel={() => setPeeking(false)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', padding: '7px 14px' }}
              >
                {peeking ? <EyeOff size={14} /> : <Eye size={14} />}
                長押しで自分の選択を確認
              </button>
            </div>
          ) : (
            <>
              {/* Single-row horizontal scrollable hand */}
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  flexWrap: 'nowrap',
                  overflowX: 'auto',
                  gap: 10,
                  padding: '14px 4px 12px',
                  marginBottom: 12,
                  scrollSnapType: 'x proximity',
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                {ALL_CARDS.map((card) => {
                  const isUsed = !state.isSuddenDeath && me.usedCards.includes(card);
                  const isFrozen = !state.isSuddenDeath && me.frozenCard === card;
                  const isSelected = draftTwo.includes(card);
                  const disabled = isUsed || isFrozen;

                  const variant = isUsed
                    ? 'used'
                    : isFrozen
                      ? 'frozen'
                      : isSelected
                        ? 'selected'
                        : 'normal';

                  return (
                    <div key={card} style={{ scrollSnapAlign: 'center', flexShrink: 0 }}>
                      <PlayingCard
                        value={card}
                        variant={variant}
                        size="lg"
                        disabled={disabled}
                        onClick={() => toggleDraftCard(card)}
                      />
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="btn-primary"
                disabled={draftTwo.length !== 2}
                onClick={handleConfirmPhase1}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '13px 16px',
                }}
              >
                <Check size={18} />
                {draftTwo.length === 2
                  ? `[${[...draftTwo].sort((a, b) => a - b).join(' と ')}] をテーブルへ出す`
                  : '手札から2枚選んでください'}
              </button>
            </>
          )}
        </div>
      )}

      {/* PHASE 2: Pick 1 card to play */}
      {state.phase === 'phase2_select' && isParticipating && me.selectedTwo && (
        <div className="panel-gold" style={{ padding: 14 }}>
          <div style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--gold-bright)', marginBottom: 6 }}>
            PHASE 2：勝負する1枚を選べ
          </div>
          <div
            style={{
              fontSize: '0.82rem',
              color: 'var(--text-primary)',
              lineHeight: 1.6,
              padding: '9px 12px',
              borderRadius: 10,
              background: 'rgba(9, 9, 15, 0.55)',
              border: '1px solid rgba(230, 184, 76, 0.28)',
              marginBottom: 14,
            }}
          >
            勝負する1枚を選べ。最少のカードが勝利する。ただし数字がバッティングしたら得点を獲得できない。
          </div>

          {me.hasSelectedPhase2 ? (
            <div
              style={{
                padding: '18px 14px',
                borderRadius: 14,
                background: '#0b0c12',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                textAlign: 'center',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
                {peeking && me.chosenCard !== null ? (
                  <PlayingCard value={me.chosenCard} variant="selected" size="lg" />
                ) : (
                  <PlayingCard variant="facedown" size="lg" />
                )}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#6ee7b7', fontSize: '0.9rem', marginBottom: 4 }}>
                <Lock size={15} color="#10b981" />
                勝負カード確定済み（覗き見防止マスク中）
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 12 }}>
                全員が揃うと一斉オープン！
              </div>

              <button
                type="button"
                className="btn-secondary"
                onPointerDown={() => setPeeking(true)}
                onPointerUp={() => setPeeking(false)}
                onPointerLeave={() => setPeeking(false)}
                onPointerCancel={() => setPeeking(false)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', padding: '7px 14px' }}
              >
                {peeking ? <EyeOff size={14} /> : <Eye size={14} />}
                長押しで自分の勝負カードを確認
              </button>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'flex-start',
                  gap: 28,
                  padding: '14px 0 18px',
                }}
              >
                {me.selectedTwo.map((card, idx) => {
                  const isPicked = draftOne === card;
                  const isRemovedPreview = draftOne !== null && draftOne !== card;
                  return (
                    <div
                      key={card}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <PlayingCard
                        value={card}
                        variant={isPicked ? 'selected' : isRemovedPreview ? 'frozen' : 'normal'}
                        size="xl"
                        onClick={() => {
                          soundEngine.playCardTap();
                          setDraftOne(card);
                        }}
                        style={{
                          transform: isPicked
                            ? 'translateY(-10px) scale(1.04)'
                            : isRemovedPreview
                              ? `rotate(${idx === 0 ? -6 : 6}deg) scale(0.92)`
                              : `rotate(${idx === 0 ? -3 : 3}deg)`,
                        }}
                      />
                      <span
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 800,
                          padding: '3px 10px',
                          borderRadius: 999,
                          background: isPicked
                            ? 'var(--gold-dim)'
                            : isRemovedPreview
                              ? 'var(--ice-dim)'
                              : 'rgba(255,255,255,0.06)',
                          color: isPicked
                            ? 'var(--gold-bright)'
                            : isRemovedPreview
                              ? '#7dd3fc'
                              : 'var(--text-muted)',
                          border: `1px solid ${
                            isPicked
                              ? 'rgba(230,184,76,0.45)'
                              : isRemovedPreview
                                ? 'rgba(56,189,248,0.4)'
                                : 'transparent'
                          }`,
                        }}
                      >
                        {isPicked
                          ? '★ これで勝負'
                          : isRemovedPreview
                            ? '❄️ 取り除く（次R凍結）'
                            : 'タップで選択'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="btn-primary"
                disabled={draftOne === null}
                onClick={handleConfirmPhase2}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '13px 16px',
                }}
              >
                <Check size={18} />
                {draftOne !== null
                  ? `「${draftOne}」で勝負する（もう1枚を除外）`
                  : '勝負に使う1枚を選んでください'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
