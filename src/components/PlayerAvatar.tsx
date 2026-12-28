import { Crown, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';

const AVATAR_PALETTES = [
  { bg: 'linear-gradient(145deg, #f59e0b, #92400e)', ring: '#fbbf24', glow: 'rgba(251, 191, 36, 0.45)' },
  { bg: 'linear-gradient(145deg, #ef4444, #7f1d1d)', ring: '#f87171', glow: 'rgba(248, 113, 113, 0.45)' },
  { bg: 'linear-gradient(145deg, #10b981, #065f46)', ring: '#34d399', glow: 'rgba(52, 211, 153, 0.45)' },
  { bg: 'linear-gradient(145deg, #3b82f6, #1e3a8a)', ring: '#60a5fa', glow: 'rgba(96, 165, 250, 0.45)' },
  { bg: 'linear-gradient(145deg, #a855f7, #581c87)', ring: '#c084fc', glow: 'rgba(192, 132, 252, 0.45)' },
  { bg: 'linear-gradient(145deg, #ec4899, #831843)', ring: '#f472b6', glow: 'rgba(244, 114, 182, 0.45)' },
  { bg: 'linear-gradient(145deg, #06b6d4, #164e63)', ring: '#22d3ee', glow: 'rgba(34, 211, 238, 0.45)' },
  { bg: 'linear-gradient(145deg, #84cc16, #3f6212)', ring: '#a3e635', glow: 'rgba(163, 230, 53, 0.45)' },
];

export function getAvatarPalette(index: number) {
  return AVATAR_PALETTES[index % AVATAR_PALETTES.length];
}

export type AvatarMood = 'idle' | 'thinking' | 'ready' | 'winner' | 'clashed' | 'survived';

interface PlayerAvatarProps {
  name: string;
  seatIndex: number;
  mood?: AvatarMood;
  connected?: boolean;
  size?: number;
  isMe?: boolean;
}

/**
 * Stylized human-silhouette bust avatar with live mood rings & presence animations
 * so every seat around the 3D table feels occupied by a real opponent.
 */
export function PlayerAvatar({
  name,
  seatIndex,
  mood = 'idle',
  connected = true,
  size = 54,
  isMe = false,
}: PlayerAvatarProps) {
  const palette = getAvatarPalette(seatIndex);
  const initial = (name.trim()[0] || '?').toUpperCase();

  const ringColor =
    mood === 'winner'
      ? '#ffd978'
      : mood === 'clashed'
        ? '#ef4444'
        : mood === 'ready' || mood === 'survived'
          ? '#10b981'
          : isMe
            ? '#e6b84c'
            : palette.ring;

  const shadowGlow =
    mood === 'winner'
      ? '0 0 24px rgba(255, 217, 120, 0.85)'
      : mood === 'clashed'
        ? '0 0 20px rgba(239, 68, 68, 0.7)'
        : mood === 'ready'
          ? '0 0 18px rgba(16, 185, 129, 0.55)'
          : `0 6px 16px rgba(0, 0, 0, 0.6), 0 0 12px ${palette.glow}`;

  return (
    <div
      className={
        mood === 'thinking'
          ? 'avatar-breathe'
          : mood === 'winner'
            ? 'avatar-celebrate'
            : mood === 'clashed'
              ? 'avatar-shock'
              : ''
      }
      style={{
        position: 'relative',
        width: size,
        height: size,
        flexShrink: 0,
      }}
    >
      {/* Thinking pulsing halo */}
      {mood === 'thinking' && (
        <div
          className="avatar-pulse-ring"
          style={{
            position: 'absolute',
            inset: -5,
            borderRadius: '50%',
            border: `2px solid ${palette.ring}`,
          }}
        />
      )}

      {/* Main Circular Bust */}
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          background: palette.bg,
          border: `2.5px solid ${ringColor}`,
          boxShadow: shadowGlow,
          overflow: 'hidden',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: connected ? 1 : 0.45,
          filter: mood === 'clashed' ? 'saturate(0.45)' : 'none',
          transition: 'all 0.25s ease',
        }}
      >
        {/* Subtle overhead rim-light sheen */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at 32% 20%, rgba(255,255,255,0.34), transparent 58%)',
            pointerEvents: 'none',
          }}
        />

        {/* Stylized Human Bust Silhouette SVG */}
        <svg
          viewBox="0 0 64 64"
          width={size}
          height={size}
          style={{ position: 'absolute', inset: 0, opacity: 0.32 }}
        >
          <circle cx="32" cy="23" r="11" fill="#09090f" />
          <path d="M12 58 C12 42, 22 37, 32 37 C42 37, 52 42, 52 58 Z" fill="#09090f" />
        </svg>

        {/* Crisp Initial Monogram */}
        <span
          style={{
            position: 'relative',
            zIndex: 1,
            fontWeight: 900,
            fontSize: size * 0.42,
            color: '#ffffff',
            textShadow: '0 2px 6px rgba(0,0,0,0.65)',
            letterSpacing: '-0.02em',
          }}
        >
          {initial}
        </span>
      </div>

      {/* Mood Badges */}
      {mood === 'winner' && (
        <div
          style={{
            position: 'absolute',
            top: -11,
            left: '50%',
            transform: 'translateX(-50%)',
            background: '#ffd978',
            color: '#09090f',
            borderRadius: '50%',
            width: 22,
            height: 22,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 10px rgba(255, 217, 120, 0.8)',
          }}
        >
          <Crown size={13} strokeWidth={2.6} />
        </div>
      )}

      {mood === 'survived' && (
        <div
          style={{
            position: 'absolute',
            bottom: -3,
            right: -3,
            background: '#10b981',
            color: '#052e16',
            borderRadius: '50%',
            width: 20,
            height: 20,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid #09090f',
          }}
        >
          <ShieldCheck size={12} strokeWidth={2.8} />
        </div>
      )}

      {mood === 'thinking' && (
        <div
          className="thinking-bubble"
          style={{
            position: 'absolute',
            top: -8,
            right: -10,
            background: '#181a28',
            border: '1px solid rgba(255,255,255,0.22)',
            borderRadius: 999,
            padding: '2px 6px',
            fontSize: '0.62rem',
            fontWeight: 800,
            color: 'var(--gold-bright)',
            boxShadow: '0 3px 8px rgba(0,0,0,0.5)',
          }}
        >
          •••
        </div>
      )}

      {mood === 'ready' && (
        <div
          style={{
            position: 'absolute',
            bottom: -3,
            right: -3,
            background: '#10b981',
            color: '#052e16',
            borderRadius: '50%',
            width: 19,
            height: 19,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid #09090f',
          }}
        >
          <Sparkles size={11} strokeWidth={2.8} />
        </div>
      )}

      {!connected && (
        <div
          style={{
            position: 'absolute',
            bottom: -3,
            left: -3,
            background: '#ef4444',
            color: '#ffffff',
            borderRadius: '50%',
            width: 19,
            height: 19,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid #09090f',
          }}
        >
          <WifiOff size={10} />
        </div>
      )}
    </div>
  );
}
