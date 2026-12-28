import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Monitor,
  Smartphone,
} from 'lucide-react';
import { PlayingCard } from './PlayingCard';
import { normalizeRoomCode } from '../network/protocol';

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
  const [mode, setMode] = useState<'join' | 'host'>('join');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [playerName, setPlayerName] = useState(initialPlayerName);
  const [hostAlsoPlays, setHostAlsoPlays] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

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
        padding: '44px 20px 56px',
      }}
    >
      <div className="soft-fade-in" style={{ width: '100%', maxWidth: 420 }}>
        {/* Hero Visual: Floating Tactile Cards & Clean Title */}
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          {/* Decorative floating card fan */}
          <div
            style={{
              position: 'relative',
              height: 82,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 24,
            }}
          >
            <div
              className="hero-card-float"
              style={
                {
                  position: 'absolute',
                  marginRight: 76,
                  '--card-rot': '-14deg',
                  animationDelay: '0s',
                } as React.CSSProperties
              }
            >
              <PlayingCard value={2} variant="normal" size="sm" />
            </div>
            <div
              className="hero-card-float"
              style={
                {
                  position: 'relative',
                  zIndex: 2,
                  '--card-rot': '0deg',
                  animationDelay: '0.8s',
                } as React.CSSProperties
              }
            >
              <PlayingCard variant="facedown" size="sm" />
            </div>
            <div
              className="hero-card-float"
              style={
                {
                  position: 'absolute',
                  marginLeft: 76,
                  '--card-rot': '14deg',
                  animationDelay: '1.6s',
                } as React.CSSProperties
              }
            >
              <PlayingCard value={7} variant="selected" size="sm" />
            </div>
          </div>

          <h1
            className="font-display hero-title-shimmer"
            style={{
              margin: 0,
              fontSize: 'clamp(2.25rem, 9vw, 3.2rem)',
              fontWeight: 900,
              letterSpacing: '0.14em',
              lineHeight: 1.1,
            }}
          >
            REMOVE ONE
          </h1>

          <div
            style={{
              width: 48,
              height: 1.5,
              margin: '16px auto 12px',
              background: 'linear-gradient(90deg, transparent, rgba(230,184,76,0.6), transparent)',
            }}
          />

          <p
            style={{
              margin: 0,
              color: 'var(--text-secondary)',
              fontSize: '0.88rem',
              letterSpacing: '0.08em',
            }}
          >
            2枚から1枚を選ぶ心理戦
          </p>
        </div>

        {/* Mode Switcher */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            padding: 5,
            background: 'rgba(18, 19, 29, 0.85)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 14,
            marginBottom: 20,
          }}
        >
          <button
            type="button"
            onClick={() => setMode('join')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              padding: '11px 10px',
              borderRadius: 10,
              fontWeight: 700,
              fontSize: '0.9rem',
              background: mode === 'join' ? 'var(--gold-dim)' : 'transparent',
              color: mode === 'join' ? 'var(--gold-bright)' : 'var(--text-secondary)',
              border: mode === 'join' ? '1px solid rgba(230,184,76,0.4)' : '1px solid transparent',
            }}
          >
            <Smartphone size={16} />
            参加する
          </button>
          <button
            type="button"
            onClick={() => setMode('host')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              padding: '11px 10px',
              borderRadius: 10,
              fontWeight: 700,
              fontSize: '0.9rem',
              background: mode === 'host' ? 'var(--gold-dim)' : 'transparent',
              color: mode === 'host' ? 'var(--gold-bright)' : 'var(--text-secondary)',
              border: mode === 'host' ? '1px solid rgba(230,184,76,0.4)' : '1px solid transparent',
            }}
          >
            <Monitor size={16} />
            ルーム作成
          </button>
        </div>

        {/* Main Form Card */}
        {mode === 'join' ? (
          <form
            onSubmit={handleJoinSubmit}
            className="panel"
            style={{ padding: '26px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}
          >
            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  letterSpacing: '0.06em',
                  marginBottom: 8,
                }}
              >
                ROOM CODE
              </label>
              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(normalizeRoomCode(e.target.value))}
                placeholder="A7K9"
                maxLength={6}
                autoCapitalize="characters"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-base)',
                  color: 'var(--gold-bright)',
                  fontSize: '1.35rem',
                  fontWeight: 800,
                  letterSpacing: '0.24em',
                  textAlign: 'center',
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  letterSpacing: '0.06em',
                  marginBottom: 8,
                }}
              >
                PLAYER NAME
              </label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value.slice(0, 14))}
                placeholder="ニックネーム"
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
                  textAlign: 'center',
                }}
              />
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={!roomCode.trim() || !playerName.trim()}
              style={{
                width: '100%',
                marginTop: 4,
                padding: '14px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              参加する
              <ArrowRight size={17} />
            </button>
          </form>
        ) : (
          <form
            onSubmit={handleHostSubmit}
            className="panel-gold"
            style={{ padding: '26px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}
          >
            <p
              style={{
                margin: 0,
                fontSize: '0.88rem',
                color: 'var(--text-secondary)',
                textAlign: 'center',
                lineHeight: 1.6,
              }}
            >
              共有モニター用の電光掲示板を開設します
            </p>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--border-subtle)',
                cursor: 'pointer',
                fontSize: '0.88rem',
                fontWeight: 600,
              }}
            >
              <input
                type="checkbox"
                checked={hostAlsoPlays}
                onChange={(e) => setHostAlsoPlays(e.target.checked)}
                style={{ width: 16, height: 16, accentColor: 'var(--gold)' }}
              />
              この端末もプレイヤーとして参加する
            </label>

            {hostAlsoPlays && (
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value.slice(0, 14))}
                placeholder="あなたの名前"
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
                  textAlign: 'center',
                }}
              />
            )}

            <button
              type="submit"
              className="btn-primary"
              disabled={hostAlsoPlays && !playerName.trim()}
              style={{
                width: '100%',
                padding: '14px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <Monitor size={17} />
              ルームを作成
            </button>
          </form>
        )}

        {/* Collapsible Rules Accordion */}
        <div style={{ marginTop: 24, textAlign: 'center' }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setRulesOpen((prev) => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.84rem',
              color: rulesOpen ? 'var(--gold-bright)' : 'var(--text-muted)',
              padding: '8px 14px',
            }}
          >
            <BookOpen size={15} />
            ルールを見る
            <ChevronDown
              size={15}
              style={{
                transform: rulesOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease',
              }}
            />
          </button>

          {rulesOpen && (
            <div
              className="panel soft-fade-in"
              style={{
                marginTop: 10,
                padding: '18px 20px',
                textAlign: 'left',
                fontSize: '0.83rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.75,
              }}
            >
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>手札 <strong>1〜8</strong> から <strong>2枚</strong> を選び一斉公開。</li>
                <li>全員の2枚を見て、勝負に使う <strong>1枚</strong> を秘密裏に選択。</li>
                <li><strong>被った数字は無効</strong>。単独最小の数字が勝利（数字pt＋トークン）。</li>
                <li>使った1枚は捨て札、除いた1枚は<strong>次Rのみ凍結</strong>。6Rで手札リセット。</li>
                <li>3Rごとに1位が勝ち抜け。最後の1人が脱落。</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
