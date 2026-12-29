import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Crown,
  Play,
  Settings,
  UserMinus,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  LogOut,
} from 'lucide-react';
import { GameSettings, GameState, PRESET_SETTINGS, RulePreset } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface LobbyViewProps {
  state: GameState;
  isHost: boolean;
  hostReady: boolean;
  localPlayerId: string | null;
  hostJoinedAsPlayer: boolean;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onStartGame: () => void;
  onKickPlayer: (playerId: string) => void;
  onToggleHostPlayer: (join: boolean, name?: string) => void;
  onLeaveRoom: () => void;
}

export function LobbyView({
  state,
  isHost,
  hostReady,
  localPlayerId,
  hostJoinedAsPlayer,
  onUpdateSettings,
  onStartGame,
  onKickPlayer,
  onToggleHostPlayer,
  onLeaveRoom,
}: LobbyViewProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [hostNameInput, setHostNameInput] = useState(() => {
    try {
      return localStorage.getItem('remove_one_player_name') || 'ホスト';
    } catch {
      return 'ホスト';
    }
  });

  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`
      : '';

  useEffect(() => {
    if (!isHost || !joinUrl) return;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#09090f', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [isHost, joinUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const applyPreset = (preset: RulePreset) => {
    if (preset === 'custom') {
      onUpdateSettings({ preset: 'custom' });
    } else {
      onUpdateSettings({ ...PRESET_SETTINGS[preset] });
    }
  };

  const s = state.settings;
  const canStart = state.players.length >= 2;

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: '20px 16px 48px' }}>
      {/* Top Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 20,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div style={{ fontSize: '0.78rem', color: 'var(--gold)', fontWeight: 700, letterSpacing: '0.12em' }}>
            REMOVE ONE — LOBBY
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginTop: 2 }}>
            <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>ルームコード:</span>
            <span
              className="font-mono"
              style={{
                fontSize: '1.9rem',
                fontWeight: 800,
                letterSpacing: '0.18em',
                color: 'var(--gold-bright)',
              }}
            >
              {state.roomCode}
            </span>
          </div>
        </div>

        <button type="button" className="btn-ghost" onClick={onLeaveRoom} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <LogOut size={16} />
          退出
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isHost ? 'repeat(auto-fit, minmax(310px, 1fr))' : '1fr',
          gap: 18,
          alignItems: 'start',
        }}
      >
        {/* Left: QR Code & Players */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isHost && (
            <div className="panel-gold" style={{ padding: 20, textAlign: 'center' }}>
              {hostReady ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
                    <span className="badge badge-emerald" style={{ fontSize: '0.74rem' }}>
                      ● 参加受付中
                    </span>
                    <span style={{ fontWeight: 700, fontSize: '0.94rem' }}>
                      スマホでQRコードを読み取って参加
                    </span>
                  </div>
                  {qrDataUrl && (
                    <div
                      style={{
                        display: 'inline-block',
                        padding: 10,
                        background: '#ffffff',
                        borderRadius: 14,
                        marginBottom: 12,
                      }}
                    >
                      <img src={qrDataUrl} alt="Join Room QR Code" style={{ display: 'block', width: 188, height: 188 }} />
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={handleCopyLink}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', padding: '8px 14px' }}
                    >
                      {copied ? <Check size={15} color="#10b981" /> : <Copy size={15} />}
                      {copied ? 'コピーしました' : '参加URLをコピー'}
                    </button>
                  </div>
                </>
              ) : (
                <div style={{ padding: '44px 12px', color: 'var(--gold-bright)', fontWeight: 700 }}>
                  ルームをサーバーへ登録中...
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 6, fontWeight: 500 }}>
                    準備が完了するとQRコードが表示されます
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Player List */}
          <div className="panel" style={{ padding: 20 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                <Users size={18} color="var(--gold)" />
                参加プレイヤー ({state.players.length} / 8)
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>推奨 3〜8人</span>
            </div>

            {state.players.length === 0 ? (
              <div
                style={{
                  padding: '28px 12px',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  border: '1px dashed var(--border-subtle)',
                  borderRadius: 12,
                  fontSize: '0.9rem',
                }}
              >
                プレイヤーの参加を待っています...
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {state.players.map((p, idx) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      borderRadius: 12,
                      background: p.id === localPlayerId ? 'rgba(230, 184, 76, 0.1)' : 'var(--bg-elevated)',
                      border: `1px solid ${p.id === localPlayerId ? 'rgba(230, 184, 76, 0.35)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <PlayerAvatar
                        name={p.name}
                        seatIndex={idx}
                        connected={p.connected}
                        size={34}
                        isMe={p.id === localPlayerId}
                      />
                      <span style={{ fontWeight: 700 }}>{p.name}</span>
                      {p.isHost && (
                        <span className="badge badge-gold" style={{ padding: '2px 7px', fontSize: '0.7rem' }}>
                          <Crown size={11} /> HOST
                        </span>
                      )}
                      {p.id === localPlayerId && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--gold)' }}>(あなた)</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {p.connected ? (
                        <Wifi size={15} color="#10b981" />
                      ) : (
                        <WifiOff size={15} color="#ef4444" />
                      )}
                      {isHost && !p.isHost && (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => onKickPlayer(p.id)}
                          title="退出させる"
                          style={{ padding: 5, color: '#fca5a5' }}
                        >
                          <UserMinus size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Host self-join toggle */}
            {isHost && (
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 14,
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                {!hostJoinedAsPlayer ? (
                  <>
                    <input
                      type="text"
                      value={hostNameInput}
                      onChange={(e) => setHostNameInput(e.target.value.slice(0, 14))}
                      placeholder="ホスト名"
                      style={{
                        flex: 1,
                        minWidth: 120,
                        padding: '8px 12px',
                        borderRadius: 10,
                        border: '1px solid var(--border-strong)',
                        background: 'var(--bg-base)',
                        color: 'var(--text-primary)',
                        fontSize: '0.9rem',
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => onToggleHostPlayer(true, hostNameInput.trim() || 'ホスト')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', fontSize: '0.85rem' }}
                    >
                      <UserPlus size={15} />
                      ホストも参加
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => onToggleHostPlayer(false)}
                    style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}
                  >
                    観戦ホスト（電光掲示板のみ）に戻す
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Rule Settings (Host editable, Guest read-only summary) */}
        <div className="panel" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, marginBottom: 16 }}>
            <Settings size={18} color="var(--gold)" />
            ルール設定
          </div>

          {isHost && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 18 }}>
              {(
                [
                  { id: 'show', label: '番組準拠', sub: '3Rごと勝ち抜け' },
                  { id: 'quick', label: 'サクッと', sub: '6Rポイント制' },
                  { id: 'custom', label: 'カスタム', sub: '詳細設定' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applyPreset(item.id)}
                  style={{
                    padding: '10px 8px',
                    borderRadius: 12,
                    textAlign: 'center',
                    background: s.preset === item.id ? 'var(--gold-dim)' : 'var(--bg-elevated)',
                    border: `1px solid ${s.preset === item.id ? 'var(--gold)' : 'var(--border-subtle)'}`,
                    color: s.preset === item.id ? 'var(--gold-bright)' : 'var(--text-primary)',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.label}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{item.sub}</div>
                </button>
              ))}
            </div>
          )}

          {/* Settings rows */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: '0.9rem' }}>
            <SettingRow label="決着方式">
              {isHost ? (
                <select
                  value={s.mode}
                  onChange={(e) =>
                    onUpdateSettings({
                      preset: 'custom',
                      mode: e.target.value as GameSettings['mode'],
                    })
                  }
                  style={selectStyle}
                >
                  <option value="survival">サバイバル（勝ち抜け制）</option>
                  <option value="points">合計ポイント制</option>
                </select>
              ) : (
                <span>{s.mode === 'survival' ? 'サバイバル（勝ち抜け制）' : '合計ポイント制'}</span>
              )}
            </SettingRow>

            {s.mode === 'survival' ? (
              <SettingRow label="勝ち抜け判定の間隔">
                {isHost ? (
                  <select
                    value={s.survivalInterval}
                    onChange={(e) =>
                      onUpdateSettings({
                        preset: 'custom',
                        survivalInterval: Number(e.target.value),
                      })
                    }
                    style={selectStyle}
                  >
                    <option value={2}>2ラウンドごと</option>
                    <option value={3}>3ラウンドごと（番組準拠）</option>
                  </select>
                ) : (
                  <span>{s.survivalInterval}ラウンドごと</span>
                )}
              </SettingRow>
            ) : (
              <SettingRow label="総ラウンド数">
                {isHost ? (
                  <select
                    value={s.totalRounds}
                    onChange={(e) =>
                      onUpdateSettings({
                        preset: 'custom',
                        totalRounds: Number(e.target.value),
                      })
                    }
                    style={selectStyle}
                  >
                    <option value={3}>3ラウンド（超ショート）</option>
                    <option value={6}>6ラウンド（1セット）</option>
                    <option value={12}>12ラウンド（2セット）</option>
                  </select>
                ) : (
                  <span>{s.totalRounds}ラウンド</span>
                )}
              </SettingRow>
            )}

            {isHost && (
              <SettingRow label="制限時間なし（無制限）">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={s.phase1TimerSec === 0 && s.phase2TimerSec === 0}
                    onChange={(e) =>
                      onUpdateSettings({
                        preset: 'custom',
                        phase1TimerSec: e.target.checked ? 0 : 60,
                        phase2TimerSec: e.target.checked ? 0 : 90,
                      })
                    }
                    style={{ width: 17, height: 17, accentColor: 'var(--gold)' }}
                  />
                  <span>
                    {s.phase1TimerSec === 0 && s.phase2TimerSec === 0
                      ? 'ON（フェーズ1・2ともに無制限）'
                      : 'OFF'}
                  </span>
                </label>
              </SettingRow>
            )}

            <SettingRow label="フェーズ1 制限時間（2枚選択）">
              {isHost ? (
                <select
                  value={s.phase1TimerSec}
                  onChange={(e) =>
                    onUpdateSettings({
                      preset: 'custom',
                      phase1TimerSec: Number(e.target.value),
                    })
                  }
                  style={selectStyle}
                >
                  <option value={0}>無制限</option>
                  <option value={30}>30秒</option>
                  <option value={45}>45秒</option>
                  <option value={60}>60秒</option>
                  <option value={90}>90秒</option>
                  <option value={120}>120秒</option>
                </select>
              ) : (
                <span>{s.phase1TimerSec > 0 ? `${s.phase1TimerSec}秒` : '無制限'}</span>
              )}
            </SettingRow>

            <SettingRow label="フェーズ2 制限時間（1枚選択）">
              {isHost ? (
                <select
                  value={s.phase2TimerSec}
                  onChange={(e) =>
                    onUpdateSettings({
                      preset: 'custom',
                      phase2TimerSec: Number(e.target.value),
                    })
                  }
                  style={selectStyle}
                >
                  <option value={0}>無制限</option>
                  <option value={30}>30秒</option>
                  <option value={60}>60秒</option>
                  <option value={90}>90秒</option>
                  <option value={120}>120秒</option>
                  <option value={180}>180秒</option>
                </select>
              ) : (
                <span>{s.phase2TimerSec > 0 ? `${s.phase2TimerSec}秒` : '無制限'}</span>
              )}
            </SettingRow>

            {s.mode === 'survival' && (
              <SettingRow label="完全同点時の決着">
                {isHost ? (
                  <select
                    value={s.tiebreakRule}
                    onChange={(e) =>
                      onUpdateSettings({
                        preset: 'custom',
                        tiebreakRule: e.target.value as GameSettings['tiebreakRule'],
                      })
                    }
                    style={selectStyle}
                  >
                    <option value="sudden_death">独立サドンデス1R</option>
                    <option value="random">ランダム抽選</option>
                    <option value="carry_over">勝ち抜けなし（持ち越し）</option>
                  </select>
                ) : (
                  <span>
                    {s.tiebreakRule === 'sudden_death'
                      ? '独立サドンデス1R'
                      : s.tiebreakRule === 'random'
                        ? 'ランダム抽選'
                        : '持ち越し'}
                  </span>
                )}
              </SettingRow>
            )}

            <SettingRow label="オープン演出後の進行">
              {isHost ? (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={s.autoAdvance}
                    onChange={(e) =>
                      onUpdateSettings({ preset: 'custom', autoAdvance: e.target.checked })
                    }
                    style={{ width: 17, height: 17, accentColor: 'var(--gold)' }}
                  />
                  <span>{s.autoAdvance ? '結果表示まで自動（次RはGM操作）' : 'すべてGM手動進行'}</span>
                </label>
              ) : (
                <span>{s.autoAdvance ? '結果表示まで自動' : 'GM手動進行'}</span>
              )}
            </SettingRow>

            <SettingRow label="カウンティング補助（使用済み表示）">
              {isHost ? (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={s.showCardCounting}
                    onChange={(e) =>
                      onUpdateSettings({ preset: 'custom', showCardCounting: e.target.checked })
                    }
                    style={{ width: 17, height: 17, accentColor: 'var(--gold)' }}
                  />
                  <span>{s.showCardCounting ? 'ON（全員の使用済み公開）' : 'OFF（自力カウント）'}</span>
                </label>
              ) : (
                <span>{s.showCardCounting ? 'ON' : 'OFF'}</span>
              )}
            </SettingRow>
          </div>

          {isHost ? (
            <div style={{ marginTop: 24 }}>
              <button
                type="button"
                className="btn-primary"
                disabled={!canStart}
                onClick={onStartGame}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '15px 20px',
                  fontSize: '1.05rem',
                }}
              >
                <Play size={20} />
                {canStart ? `ゲームを開始する（${state.players.length}人）` : '2人以上揃うと開始できます'}
              </button>
            </div>
          ) : (
            <div
              style={{
                marginTop: 22,
                padding: '14px 16px',
                borderRadius: 12,
                background: 'rgba(230, 184, 76, 0.08)',
                border: '1px solid rgba(230, 184, 76, 0.25)',
                textAlign: 'center',
                color: 'var(--gold-bright)',
                fontWeight: 600,
                fontSize: '0.92rem',
              }}
            >
              ホストがゲームを開始するのを待っています...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        flexWrap: 'wrap',
        paddingBottom: 10,
        borderBottom: '1px solid var(--border-subtle)',
      }}
    >
      <span style={{ color: 'var(--text-secondary)', fontWeight: 600, fontSize: '0.86rem' }}>
        {label}
      </span>
      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{children}</div>
    </div>
  );
}

const selectStyle: React.CSSProperties = {
  background: 'var(--bg-base)',
  color: 'var(--text-primary)',
  border: '1px solid var(--border-strong)',
  borderRadius: 8,
  padding: '6px 10px',
  fontSize: '0.86rem',
  fontWeight: 600,
};
