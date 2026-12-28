import { useState } from 'react';
import { Monitor, Smartphone, Sparkles, ShieldAlert, ArrowRight } from 'lucide-react';

interface HomeViewProps {
  initialRoomCode: string;
  initialPlayerName: string;
  onCreateRoom: (asHostPlayer: boolean, hostName: string) => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
}

export function HomeView({
  initialRoomCode,
  initialPlayerName,
  onCreateRoom,
  onJoinRoom,
}: HomeViewProps) {
  const [mode, setMode] = useState<'join' | 'host'>(initialRoomCode ? 'join' : 'join');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [playerName, setPlayerName] = useState(initialPlayerName);
  const [hostAlsoPlays, setHostAlsoPlays] = useState(false);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = roomCode.trim().toUpperCase();
    const name = playerName.trim();
    if (!code || !name) return;
    onJoinRoom(code, name);
  };

  const handleHostSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (hostAlsoPlays && !playerName.trim()) return;
    onCreateRoom(hostAlsoPlays, playerName.trim());
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 16px 40px',
      }}
    >
      <div style={{ width: '100%', maxWidth: 480 }}>
        {/* Header / Logo */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div className="badge badge-gold" style={{ marginBottom: 12 }}>
            <Sparkles size={13} />
            PRISON MATCH — REALTIME PARTY GAME
          </div>
          <h1
            className="font-display"
            style={{
              margin: 0,
              fontSize: 'clamp(2.1rem, 8vw, 3.1rem)',
              fontWeight: 900,
              letterSpacing: '0.1em',
              background: 'linear-gradient(180deg, #fff5d6 0%, #e6b84c 55%, #a8741a 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            REMOVE ONE
          </h1>
          <p style={{ margin: '8px 0 0', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
            2枚を公開し、1枚を捨てて、誰とも被らない最小の数字を狙え。
          </p>
        </div>

        {/* Mode Switcher */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            padding: 6,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 14,
            marginBottom: 18,
          }}
        >
          <button
            type="button"
            onClick={() => setMode('join')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '12px 10px',
              borderRadius: 10,
              fontWeight: 700,
              fontSize: '0.92rem',
              background: mode === 'join' ? 'var(--gold-dim)' : 'transparent',
              color: mode === 'join' ? 'var(--gold-bright)' : 'var(--text-secondary)',
              border: mode === 'join' ? '1px solid rgba(230,184,76,0.4)' : '1px solid transparent',
            }}
          >
            <Smartphone size={17} />
            スマホで参加
          </button>
          <button
            type="button"
            onClick={() => setMode('host')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '12px 10px',
              borderRadius: 10,
              fontWeight: 700,
              fontSize: '0.92rem',
              background: mode === 'host' ? 'var(--gold-dim)' : 'transparent',
              color: mode === 'host' ? 'var(--gold-bright)' : 'var(--text-secondary)',
              border: mode === 'host' ? '1px solid rgba(230,184,76,0.4)' : '1px solid transparent',
            }}
          >
            <Monitor size={17} />
            ルームを作成
          </button>
        </div>

        {/* Main Card */}
        {mode === 'join' ? (
          <form onSubmit={handleJoinSubmit} className="panel" style={{ padding: 22 }}>
            <div style={{ marginBottom: 16 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  marginBottom: 6,
                }}
              >
                ルームコード（4文字）
              </label>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="例: A7K9"
                maxLength={6}
                autoCapitalize="characters"
                className="font-mono"
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-base)',
                  color: 'var(--gold-bright)',
                  fontSize: '1.3rem',
                  fontWeight: 800,
                  letterSpacing: '0.2em',
                  textAlign: 'center',
                }}
              />
            </div>

            <div style={{ marginBottom: 20 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--text-secondary)',
                  marginBottom: 6,
                }}
              >
                プレイヤー名
              </label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value.slice(0, 14))}
                placeholder="ニックネームを入力"
                maxLength={14}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-base)',
                  color: 'var(--text-primary)',
                  fontSize: '1rem',
                  fontWeight: 600,
                }}
              />
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={!roomCode.trim() || !playerName.trim()}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              ルームに参加する
              <ArrowRight size={18} />
            </button>
          </form>
        ) : (
          <form onSubmit={handleHostSubmit} className="panel-gold" style={{ padding: 22 }}>
            <p style={{ margin: '0 0 16px', fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              PC・タブレット・TVを<strong style={{ color: 'var(--text-primary)' }}>電光掲示板</strong>としてルームを開設します。参加者はQRコードからアカウント不要ですぐに参加できます。
            </p>

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--border-subtle)',
                marginBottom: 16,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={hostAlsoPlays}
                onChange={(e) => setHostAlsoPlays(e.target.checked)}
                style={{ marginTop: 3, width: 17, height: 17, accentColor: 'var(--gold)' }}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                  ホスト端末もプレイヤーとして参加する
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  共有モニターがないときや、スマホだけで遊びたいときにON
                </div>
              </div>
            </label>

            {hostAlsoPlays && (
              <div style={{ marginBottom: 18 }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    marginBottom: 6,
                  }}
                >
                  ホストのプレイヤー名
                </label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value.slice(0, 14))}
                  placeholder="あなたの名前を入力"
                  maxLength={14}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: 12,
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-base)',
                    color: 'var(--text-primary)',
                    fontSize: '1rem',
                    fontWeight: 600,
                  }}
                />
              </div>
            )}

            <button
              type="submit"
              className="btn-primary"
              disabled={hostAlsoPlays && !playerName.trim()}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <Monitor size={18} />
              電光掲示板ルームを作成する
            </button>
          </form>
        )}

        {/* Quick Rule Summary */}
        <div
          className="panel"
          style={{
            marginTop: 18,
            padding: '16px 18px',
            fontSize: '0.83rem',
            color: 'var(--text-secondary)',
            lineHeight: 1.65,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              color: 'var(--gold)',
              fontWeight: 700,
              marginBottom: 6,
            }}
          >
            <ShieldAlert size={15} />
            基本ルール（3〜8人推奨）
          </div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>全員 <strong>1〜8</strong> の手札から <strong>2枚</strong> を選んで一斉公開。</li>
            <li>全員の2枚を見てから、勝負に使う <strong>1枚</strong> を秘密裏に選択。</li>
            <li><strong>被った数字は無効</strong>。誰とも被らない <strong>最小の数字</strong> が勝者（数字分のpt＋勝利トークン獲得）。</li>
            <li>使った1枚は捨て札、除いた1枚は<strong>次の1Rだけ凍結</strong>。6Rで手札リセット。</li>
            <li>3Rごとにポイント1位が勝ち抜け。最後まで残った1人が敗者！</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
