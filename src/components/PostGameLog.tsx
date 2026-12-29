import { useEffect } from 'react';
import { Award, Crown, RotateCcw, Skull, ScrollText } from 'lucide-react';
import { getFinalRankings } from '../game/engine';
import { GameState } from '../game/types';
import { voiceEngine } from '../audio/voiceEngine';

interface PostGameLogProps {
  state: GameState;
  isHost: boolean;
  onPlayAgain: () => void;
  onLeaveRoom: () => void;
}

export function PostGameLog({ state, isHost, onPlayAgain, onLeaveRoom }: PostGameLogProps) {
  const rankings = getFinalRankings(state);
  const isSurvival = state.settings.mode === 'survival';

  useEffect(() => {
    if (isHost) {
      voiceEngine.play('final_result');
    }
  }, [isHost]);

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: '24px 16px 56px' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: 28 }}>
        <div className="badge badge-gold" style={{ marginBottom: 10 }}>
          GAME FINISHED
        </div>
        <h1
          className="font-display"
          style={{
            margin: 0,
            fontSize: 'clamp(1.8rem, 5vw, 2.7rem)',
            color: 'var(--gold-bright)',
            letterSpacing: '0.08em',
          }}
        >
          最終結果 ＆ 感想戦ログ
        </h1>
      </div>

      {/* Final Standings */}
      <div className="panel-gold" style={{ padding: 20, marginBottom: 24 }}>
        <div style={{ fontWeight: 800, fontSize: '1rem', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Crown size={19} color="var(--gold-bright)" />
          最終順位
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {rankings.map((p, idx) => {
            const isEliminated = isSurvival && p.status === 'eliminated';
            const isTop = idx === 0;
            return (
              <div
                key={p.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 16px',
                  borderRadius: 12,
                  background: isEliminated
                    ? 'rgba(239, 68, 68, 0.14)'
                    : isTop
                      ? 'rgba(230, 184, 76, 0.15)'
                      : 'var(--bg-elevated)',
                  border: `1px solid ${
                    isEliminated
                      ? 'rgba(239, 68, 68, 0.45)'
                      : isTop
                        ? 'rgba(230, 184, 76, 0.45)'
                        : 'var(--border-subtle)'
                  }`,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span
                    className="font-mono"
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 8,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      background: isEliminated
                        ? 'rgba(239, 68, 68, 0.25)'
                        : isTop
                          ? 'var(--gold)'
                          : 'rgba(255,255,255,0.08)',
                      color: isTop ? '#09090f' : isEliminated ? '#fca5a5' : 'var(--text-primary)',
                    }}
                  >
                    {isEliminated ? <Skull size={16} /> : idx + 1}
                  </span>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1.02rem' }}>{p.name}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {isSurvival
                        ? isEliminated
                          ? '脱落（最終敗者）'
                          : `R${p.survivedAtRound} で勝ち抜け（${p.survivedOrder}番目）`
                        : `${idx + 1}位`}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: '0.9rem' }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>累計pt </span>
                    <strong className="font-mono" style={{ color: 'var(--gold-bright)' }}>
                      {p.totalPoints}
                    </strong>
                  </div>
                  {isSurvival && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Award size={15} color="var(--gold)" />
                      <strong className="font-mono">{p.tokens}</strong>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginBottom: 28, flexWrap: 'wrap' }}>
        {isHost && (
          <button
            type="button"
            className="btn-primary"
            onClick={onPlayAgain}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <RotateCcw size={18} />
            同じメンバーでロビーに戻る
          </button>
        )}
        <button type="button" className="btn-secondary" onClick={onLeaveRoom}>
          トップに戻る
        </button>
      </div>

      {/* Round-by-Round Review Log */}
      <div className="panel" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, marginBottom: 16 }}>
          <ScrollText size={19} color="var(--gold)" />
          全ラウンド感想戦ログ（提示2枚 → 選択1枚）
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.86rem',
              minWidth: 560,
            }}
          >
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-strong)', color: 'var(--text-secondary)' }}>
                <th style={{ textAlign: 'left', padding: '10px 8px' }}>R</th>
                {state.players.map((p) => (
                  <th key={p.id} style={{ textAlign: 'center', padding: '10px 8px' }}>
                    {p.name}
                  </th>
                ))}
                <th style={{ textAlign: 'left', padding: '10px 8px' }}>勝者 / 備考</th>
              </tr>
            </thead>
            <tbody>
              {state.logs.map((log, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                  <td className="font-mono" style={{ padding: '10px 8px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    {log.isSuddenDeath ? (
                      <span className="badge badge-crimson" style={{ fontSize: '0.7rem' }}>SD</span>
                    ) : (
                      `R${log.round}`
                    )}
                  </td>
                  {state.players.map((p) => {
                    const entry = log.entries.find((e) => e.playerId === p.id);
                    if (!entry) {
                      return (
                        <td key={p.id} style={{ textAlign: 'center', padding: '10px 8px', color: 'var(--text-muted)' }}>
                          —
                        </td>
                      );
                    }
                    return (
                      <td key={p.id} style={{ textAlign: 'center', padding: '10px 8px' }}>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          [{entry.selectedTwo[0]}, {entry.selectedTwo[1]}]
                        </div>
                        <div
                          className="font-mono"
                          style={{
                            marginTop: 2,
                            display: 'inline-block',
                            padding: '2px 8px',
                            borderRadius: 6,
                            fontWeight: 800,
                            background: entry.isWinner
                              ? 'var(--gold)'
                              : entry.isClashed
                                ? 'var(--crimson-dim)'
                                : 'rgba(255,255,255,0.07)',
                            color: entry.isWinner
                              ? '#09090f'
                              : entry.isClashed
                                ? '#fca5a5'
                                : 'var(--text-primary)',
                            textDecoration: entry.isClashed ? 'line-through' : 'none',
                          }}
                        >
                          {entry.chosenCard}
                        </div>
                      </td>
                    );
                  })}
                  <td style={{ padding: '10px 8px', fontSize: '0.82rem' }}>
                    {log.winnerName ? (
                      <span style={{ color: 'var(--gold-bright)', fontWeight: 700 }}>
                        {log.winnerName} (+{log.isSuddenDeath ? 'SD勝' : `${log.winningCard}pt`})
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>引き分け</span>
                    )}
                    {log.survivalCheck?.survivedPlayerName && (
                      <div style={{ color: '#6ee7b7', fontWeight: 700, fontSize: '0.76rem', marginTop: 2 }}>
                        ★ {log.survivalCheck.survivedPlayerName} 勝ち抜け
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
