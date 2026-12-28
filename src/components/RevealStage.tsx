import { useEffect, useState } from 'react';
import { Flame, Trophy, Ban } from 'lucide-react';
import { RoundResult } from '../game/types';
import { soundEngine } from '../audio/soundEngine';

interface RevealStageProps {
  result: RoundResult;
  playAudio?: boolean;
  compact?: boolean;
}

/**
 * Dramatic 3-step reveal animation:
 * Step 0 (0ms): All chosen cards flip open simultaneously.
 * Step 1 (1100ms): Clashed duplicate numbers shake & shatter in crimson.
 * Step 2 (2200ms): Smallest unique card glows in gold and declares the winner (or Draw).
 */
export function RevealStage({ result, playAudio = false, compact = false }: RevealStageProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    setStep(0);
    if (playAudio) soundEngine.playRevealFlip();

    const hasClash = result.clashedNumbers.length > 0;
    const t1 = setTimeout(() => {
      setStep(1);
      if (playAudio && hasClash) {
        soundEngine.playClash();
      }
    }, 1050);

    const t2 = setTimeout(() => {
      setStep(2);
      if (playAudio) {
        if (result.winnerId) {
          soundEngine.playWinner();
        } else {
          soundEngine.playDraw();
        }
      }
    }, hasClash ? 2250 : 1450);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [result, playAudio]);

  return (
    <div style={{ width: '100%' }}>
      {/* Cards Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: compact
            ? 'repeat(auto-fit, minmax(92px, 1fr))'
            : 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: compact ? 10 : 16,
          marginBottom: compact ? 16 : 24,
        }}
      >
        {result.entries.map((entry) => {
          const showClash = step >= 1 && entry.isClashed;
          const showWinner = step >= 2 && entry.isWinner;

          let cardClass = 'game-card animate-flip-in';
          if (showClash) cardClass += ' clashed';
          else if (showWinner) cardClass += ' winner';

          return (
            <div
              key={entry.playerId}
              className="panel"
              style={{
                padding: compact ? '12px 8px' : '18px 14px',
                textAlign: 'center',
                borderColor: showWinner
                  ? 'var(--gold)'
                  : showClash
                    ? 'rgba(239, 68, 68, 0.5)'
                    : 'var(--border-subtle)',
                background: showWinner
                  ? 'linear-gradient(180deg, rgba(230,184,76,0.16), rgba(18,19,29,0.95))'
                  : 'var(--bg-surface)',
                transition: 'border-color 0.3s ease, background 0.3s ease',
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: compact ? '0.82rem' : '1rem',
                  marginBottom: compact ? 8 : 12,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: showWinner ? 'var(--gold-bright)' : 'var(--text-primary)',
                }}
              >
                {entry.playerName}
              </div>

              <div
                className={cardClass}
                style={{
                  width: compact ? 58 : 84,
                  height: compact ? 78 : 112,
                  fontSize: compact ? '1.85rem' : '2.7rem',
                  margin: '0 auto',
                }}
              >
                {entry.chosenCard}
                {showClash && (
                  <span
                    style={{
                      position: 'absolute',
                      bottom: 4,
                      fontSize: compact ? '0.58rem' : '0.68rem',
                      fontWeight: 800,
                      letterSpacing: '0.06em',
                      color: '#fecaca',
                    }}
                  >
                    CLASH
                  </span>
                )}
              </div>

              <div
                style={{
                  marginTop: compact ? 6 : 10,
                  fontSize: compact ? '0.7rem' : '0.78rem',
                  color: 'var(--text-muted)',
                }}
              >
                除外: <span className="font-mono">{entry.removedCard}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Outcome Banner */}
      <div style={{ minHeight: compact ? 64 : 84, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {step === 0 && (
          <div className="badge badge-gold" style={{ fontSize: compact ? '0.9rem' : '1.1rem', padding: '8px 18px' }}>
            OPEN!!
          </div>
        )}

        {step === 1 && result.clashedNumbers.length > 0 && (
          <div className="badge badge-crimson" style={{ fontSize: compact ? '0.92rem' : '1.15rem', padding: '10px 20px' }}>
            <Flame size={18} />
            数字 [{result.clashedNumbers.join(', ')}] が被って消滅！
          </div>
        )}

        {step >= 2 && (
          result.winnerId ? (
            <div
              className="panel-gold animate-survive"
              style={{
                padding: compact ? '12px 18px' : '16px 28px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
                justifyContent: 'center',
              }}
            >
              <Trophy size={compact ? 22 : 28} color="var(--gold-bright)" />
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: compact ? '1rem' : '1.35rem', fontWeight: 900, color: 'var(--gold-bright)' }}>
                  {result.winnerName} が勝利！（数字 {result.winningCard}）
                </div>
                {!result.isSuddenDeath && (
                  <div style={{ fontSize: compact ? '0.8rem' : '0.92rem', color: 'var(--text-secondary)' }}>
                    +{result.winningCard} ポイント ＆ 勝利トークン +1 獲得
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              className="panel animate-survive"
              style={{
                padding: compact ? '12px 18px' : '16px 28px',
                borderColor: 'rgba(239, 68, 68, 0.45)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <Ban size={22} color="#fca5a5" />
              <span style={{ fontWeight: 800, fontSize: compact ? '0.95rem' : '1.2rem', color: '#fca5a5' }}>
                全員被り — 引き分け（勝者なし）
              </span>
            </div>
          )
        )}
      </div>
    </div>
  );
}
