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
  onDraftPhase1: (cards: CardNumber[]) => void;
  onSelectPhase1: (cards: [CardNumber, CardNumber]) => void;
  onDraftPhase2: (chosenCard: CardNumber | null) => void;
  onSelectPhase2: (chosenCard: CardNumber) => void;
}

export function PlayerView({
  state,
  playerId,
  onDraftPhase1,
  onSelectPhase1,
  onDraftPhase2,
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
        const pair: CardNumber[] = [avail[0], avail[1]];
        setDraftTwo(pair);
        onDraftPhase1(pair);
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
    soundEngine.unlock();
    soundEngine.playCardTap();
    setDraftTwo((prev) => {
      let next: CardNumber[];
      if (prev.includes(card)) {
        next = prev.filter((c) => c !== card);
      } else if (prev.length >= 2) {
        next = [prev[1], card];
      } else {
        next = [...prev, card];
      }
      onDraftPhase1(next);
      return next;
    });
  };

  const handlePickPhase2Draft = (card: CardNumber) => {
    soundEngine.unlock();
    soundEngine.playCardTap();
    setDraftOne(card);
    onDraftPhase2(card);
  };

  const handleConfirmPhase1 = () => {
    if (draftTwo.length !== 2) return;
    soundEngine.unlock();
    soundEngine.playLockIn();
    onSelectPhase1([draftTwo[0], draftTwo[1]]);
  };

  const handleConfirmPhase2 = () => {
    if (draftOne === null) return;
    soundEngine.unlock();
    soundEngine.playLockIn();
    onSelectPhase2(draftOne);
  };

  const others = participants.filter((p) => p.id !== playerId);

  const showStickyPhase1Action =
    state.phase === 'phase1_select' && isParticipating && !me.hasSelectedPhase1;
  const showStickyPhase2Action =
    state.phase === 'phase2_select' && isParticipating && !me.hasSelectedPhase2 && me.selectedTwo !== null;
  const hasStickyFooter = showStickyPhase1Action || showStickyPhase2Action;

  return (
    <div
      style={{
        maxWidth: 520,
        margin: '0 auto',
        padding: hasStickyFooter ? '8px 12px 92px' : '8px 12px 28px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <RoundStartOverlay state={state} />

      {/* Top Player Status Bar */}
      <div
        className="panel"
        style={{
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontWeight: 800, fontSize: '0.96rem' }}>{me.name}</span>
            {me.status === 'survived' && (
              <span className="badge badge-emerald" style={{ fontSize: '0.68rem', padding: '2px 7px' }}>
                勝ち抜け済
              </span>
            )}
          </div>
          <div className="font-mono" style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 1 }}>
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
            {state.settings.mode === 'survival' && (
              <div
                className="font-mono"
                style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 3 }}
              >
                <Award size={12} color="var(--gold)" /> {me.tokens}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sudden death banner */}
      {state.isSuddenDeath && (
        <div
          className="badge badge-crimson"
          style={{ justifyContent: 'center', padding: '6px 12px', fontSize: '0.82rem' }}
        >
          <Flame size={14} />
          {isParticipating
            ? 'サドンデス！1〜8の専用手札で1R勝負！'
            : '同点プレイヤーによるサドンデス実施中（観戦）'}
        </div>
      )}

      {/* First-Person 3D Table View / Used & Frozen Counting View */}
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
              使用済・凍結一覧
            </button>
          </div>
        )}

        {viewMode === 'table' ? (
          <TableStage3D state={state} viewerPlayerId={playerId} compact />
        ) : (
          <div className="panel" style={{ padding: 12 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 10,
                fontSize: '0.8rem',
              }}
            >
              <span style={{ fontWeight: 700, color: 'var(--gold)' }}>
                他プレイヤーのカード状況
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                打消=使用済 / <span style={{ color: '#7dd3fc' }}>❄️=凍結中</span>
              </span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {others.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    padding: '7px 10px',
                    borderRadius: 10,
                    background: 'var(--bg-elevated)',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '0.84rem', minWidth: 60 }}>{p.name}</span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {ALL_CARDS.map((n) => {
                      const used = p.usedCards.includes(n);
                      const frozen = p.frozenCard === n;
                      return (
                        <span
                          key={n}
                          className="font-mono"
                          title={used ? '使用済み' : frozen ? '凍結中（今R使用不可）' : '使用可能'}
                          style={{
                            minWidth: 23,
                            padding: '2px 3px',
                            borderRadius: 5,
                            textAlign: 'center',
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 1,
                            background: frozen
                              ? 'rgba(56, 189, 248, 0.2)'
                              : used
                                ? 'transparent'
                                : 'rgba(255, 255, 255, 0.06)',
                            border: frozen ? '1px solid rgba(56, 189, 248, 0.5)' : '1px solid transparent',
                            color: frozen
                              ? '#bae6fd'
                              : used
                                ? 'var(--text-muted)'
                                : 'var(--text-primary)',
                            textDecoration: used ? 'line-through' : 'none',
                            opacity: used ? 0.35 : 1,
                          }}
                        >
                          {frozen && <Snowflake size={9} />}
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
        <div className="panel-gold" style={{ padding: 14, textAlign: 'center' }}>
          <ShieldCheck size={24} color="#10b981" style={{ marginBottom: 4 }} />
          <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#6ee7b7' }}>
            {me.status === 'survived' ? 'あなたは勝ち抜け確定済みです！' : 'サドンデス観戦中'}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            テーブル上の攻防を観戦しましょう。
          </div>
        </div>
      )}

      {/* PHASE 1: Select 2 cards from a single horizontal scrollable row */}
      {state.phase === 'phase1_select' && isParticipating && (
        <div className="panel" style={{ padding: '12px 12px 10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--gold-bright)' }}>
                PHASE 1：公開する2枚を選択
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 1 }}>
                {availableCards.length === 2
                  ? 'セット最終Rのため残り2枚が自動選択されています'
                  : '手札を横にスクロールして2枚タップ'}
              </div>
            </div>
            <span className="font-mono badge badge-gold">{draftTwo.length} / 2</span>
          </div>

          {me.hasSelectedPhase1 ? (
            /* Stealth Locked Mask to prevent peeking */
            <div
              style={{
                padding: '16px 12px',
                borderRadius: 14,
                background: '#0b0c12',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                textAlign: 'center',
                marginTop: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'center', gap: 14, marginBottom: 12 }}>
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

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#6ee7b7', fontSize: '0.88rem', marginBottom: 4 }}>
                <Lock size={14} color="#10b981" />
                2枚をテーブルへ伏せました（覗き見防止）
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                他プレイヤーの選択完了を待っています...
              </div>

              <button
                type="button"
                className="btn-secondary"
                onPointerDown={() => setPeeking(true)}
                onPointerUp={() => setPeeking(false)}
                onPointerLeave={() => setPeeking(false)}
                onPointerCancel={() => setPeeking(false)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', padding: '7px 14px' }}
              >
                {peeking ? <EyeOff size={14} /> : <Eye size={14} />}
                長押しで自分の選択を確認
              </button>
            </div>
          ) : (
            /* Single-row horizontal scrollable hand */
            <div
              style={{
                display: 'flex',
                flexDirection: 'row',
                flexWrap: 'nowrap',
                overflowX: 'auto',
                gap: 10,
                padding: '12px 4px 8px',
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
          )}
        </div>
      )}

      {/* PHASE 2: Pick 1 card to play */}
      {state.phase === 'phase2_select' && isParticipating && me.selectedTwo && (
        <div className="panel-gold" style={{ padding: '12px 12px 10px' }}>
          <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--gold-bright)', marginBottom: 6 }}>
            PHASE 2：勝負する1枚を選べ
          </div>
          <div
            style={{
              fontSize: '0.78rem',
              color: 'var(--text-primary)',
              lineHeight: 1.55,
              padding: '7px 10px',
              borderRadius: 10,
              background: 'rgba(9, 9, 15, 0.55)',
              border: '1px solid rgba(230, 184, 76, 0.28)',
              marginBottom: 10,
            }}
          >
            勝負する1枚を選べ。最少のカードが勝利する。ただし数字がバッティングしたら得点を獲得できない。
          </div>

          {me.hasSelectedPhase2 ? (
            <div
              style={{
                padding: '16px 12px',
                borderRadius: 14,
                background: '#0b0c12',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                textAlign: 'center',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
                {peeking && me.chosenCard !== null ? (
                  <PlayingCard value={me.chosenCard} variant="selected" size="lg" />
                ) : (
                  <PlayingCard variant="facedown" size="lg" />
                )}
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#6ee7b7', fontSize: '0.88rem', marginBottom: 4 }}>
                <Lock size={14} color="#10b981" />
                勝負カード確定済み（覗き見防止マスク中）
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                全員が揃うと一斉オープン！
              </div>

              <button
                type="button"
                className="btn-secondary"
                onPointerDown={() => setPeeking(true)}
                onPointerUp={() => setPeeking(false)}
                onPointerLeave={() => setPeeking(false)}
                onPointerCancel={() => setPeeking(false)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', padding: '7px 14px' }}
              >
                {peeking ? <EyeOff size={14} /> : <Eye size={14} />}
                長押しで自分の勝負カードを確認
              </button>
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'flex-start',
                gap: 24,
                padding: '10px 0 8px',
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
                      gap: 8,
                    }}
                  >
                    <PlayingCard
                      value={card}
                      variant={isPicked ? 'selected' : isRemovedPreview ? 'frozen' : 'normal'}
                      size="lg"
                      onClick={() => handlePickPhase2Draft(card)}
                      style={{
                        transform: isPicked
                          ? 'translateY(-8px) scale(1.06)'
                          : isRemovedPreview
                            ? `rotate(${idx === 0 ? -6 : 6}deg) scale(0.92)`
                            : `rotate(${idx === 0 ? -3 : 3}deg)`,
                      }}
                    />
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 800,
                        padding: '3px 9px',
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
          )}
        </div>
      )}

      {/* Fixed Bottom Action Bar — always visible without scrolling */}
      {hasStickyFooter && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 28,
            background: 'linear-gradient(180deg, rgba(9, 9, 15, 0) 0%, rgba(9, 9, 15, 0.94) 22%, #09090f 100%)',
            padding: '14px 14px calc(12px + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div style={{ maxWidth: 496, margin: '0 auto' }}>
            {showStickyPhase1Action && (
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
                  padding: '14px 16px',
                  fontSize: '0.98rem',
                }}
              >
                <Check size={18} />
                {draftTwo.length === 2
                  ? `[${[...draftTwo].sort((a, b) => a - b).join(' と ')}] をテーブルへ出す`
                  : `手札からあと ${2 - draftTwo.length} 枚選んでください`}
              </button>
            )}

            {showStickyPhase2Action && (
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
                  padding: '14px 16px',
                  fontSize: '0.98rem',
                }}
              >
                <Check size={18} />
                {draftOne !== null
                  ? `「${draftOne}」で勝負する（もう1枚を除外）`
                  : '勝負に使う1枚を選んでください'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
