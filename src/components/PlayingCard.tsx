import { Crown, Snowflake } from 'lucide-react';
import { CardNumber } from '../game/types';

export type CardVariant =
  | 'normal'
  | 'selected'
  | 'frozen'
  | 'used'
  | 'facedown'
  | 'clashed'
  | 'winner';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface PlayingCardProps {
  value?: CardNumber;
  variant?: CardVariant;
  size?: CardSize;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const CARD_SIZE_SPEC: Record<
  CardSize,
  {
    width: number;
    height: number;
    centerFont: string;
    cornerFont: string;
    cornerPip: number;
    inset: number;
    radius: number;
    showCorners: boolean;
  }
> = {
  xs: {
    width: 34,
    height: 48,
    centerFont: '1.15rem',
    cornerFont: '0.52rem',
    cornerPip: 6,
    inset: 3,
    radius: 6,
    showCorners: true,
  },
  sm: {
    width: 48,
    height: 68,
    centerFont: '1.6rem',
    cornerFont: '0.62rem',
    cornerPip: 7,
    inset: 4,
    radius: 8,
    showCorners: true,
  },
  md: {
    width: 62,
    height: 88,
    centerFont: '2.1rem',
    cornerFont: '0.72rem',
    cornerPip: 8,
    inset: 5,
    radius: 10,
    showCorners: true,
  },
  lg: {
    width: 78,
    height: 108,
    centerFont: '2.55rem',
    cornerFont: '0.82rem',
    cornerPip: 9,
    inset: 6,
    radius: 11,
    showCorners: true,
  },
  xl: {
    width: 108,
    height: 150,
    centerFont: '3.5rem',
    cornerFont: '1.0rem',
    cornerPip: 11,
    inset: 8,
    radius: 14,
    showCorners: true,
  },
};

/**
 * Tactile casino / Devil's Plan style playing card with corner indices,
 * ornate inner frame, diamond watermark, and metallic gold / frost / cracked clash states.
 * Never overlays labels on top of the numeral or corner indices.
 */
export function PlayingCard({
  value,
  variant = 'normal',
  size = 'md',
  onClick,
  disabled = false,
  className = '',
  style,
}: PlayingCardProps) {
  const spec = CARD_SIZE_SPEC[size];
  const isButton = Boolean(onClick);

  const innerContent =
    variant === 'facedown' ? (
      <>
        <div
          className="pcard-inner-frame"
          style={{
            inset: spec.inset,
            borderRadius: Math.max(3, spec.radius - 3),
            borderColor: 'rgba(230, 184, 76, 0.55)',
          }}
        />
        {/* Ornate gold diamond back crest */}
        <svg
          viewBox="0 0 40 56"
          style={{
            width: '62%',
            height: '62%',
            opacity: 0.85,
            pointerEvents: 'none',
          }}
        >
          <polygon
            points="20,4 36,28 20,52 4,28"
            fill="rgba(230, 184, 76, 0.14)"
            stroke="#e6b84c"
            strokeWidth="1.5"
          />
          <polygon
            points="20,12 30,28 20,44 10,28"
            fill="none"
            stroke="#ffd978"
            strokeWidth="1"
            opacity="0.7"
          />
          <circle cx="20" cy="28" r="3.5" fill="#ffd978" />
        </svg>
      </>
    ) : (
      <>
        {/* Inner ornate border frame */}
        <div
          className="pcard-inner-frame"
          style={{
            inset: spec.inset,
            borderRadius: Math.max(3, spec.radius - 3),
          }}
        />

        {/* Center subtle diamond watermark */}
        <svg
          viewBox="0 0 60 80"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            opacity: variant === 'winner' ? 0.2 : variant === 'clashed' ? 0.15 : 0.08,
          }}
        >
          <polygon points="30,10 50,40 30,70 10,40" fill="currentColor" />
        </svg>

        {/* Cracked overlay SVG when clashed */}
        {variant === 'clashed' && (
          <svg
            viewBox="0 0 60 84"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              zIndex: 3,
            }}
          >
            <path
              d="M12 6 L28 34 L18 48 L36 78 M48 10 L32 38 L44 54 L26 76"
              fill="none"
              stroke="#fca5a5"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.85"
            />
          </svg>
        )}

        {/* Top-left corner index */}
        {spec.showCorners && value !== undefined && (
          <div
            className="pcard-corner pcard-corner-tl"
            style={{
              top: spec.inset + 2,
              left: spec.inset + 3,
              fontSize: spec.cornerFont,
            }}
          >
            <span>{value}</span>
            <span className="pcard-pip" style={{ fontSize: spec.cornerPip }}>
              ♦
            </span>
          </div>
        )}

        {/* Bottom-right inverted corner index */}
        {spec.showCorners && value !== undefined && variant !== 'clashed' && variant !== 'frozen' && variant !== 'used' && (
          <div
            className="pcard-corner pcard-corner-br"
            style={{
              bottom: spec.inset + 2,
              right: spec.inset + 3,
              fontSize: spec.cornerFont,
            }}
          >
            <span>{value}</span>
            <span className="pcard-pip" style={{ fontSize: spec.cornerPip }}>
              ♦
            </span>
          </div>
        )}

        {/* Center Numeral */}
        <div
          className="pcard-center-num font-display"
          style={{
            fontSize: spec.centerFont,
          }}
        >
          {variant === 'winner' && size !== 'xs' && (
            <Crown
              size={size === 'xl' ? 20 : size === 'lg' ? 16 : 13}
              strokeWidth={2.5}
              style={{
                position: 'absolute',
                top: size === 'xl' ? -18 : -13,
                left: '50%',
                transform: 'translateX(-50%)',
                color: '#7c4a03',
              }}
            />
          )}
          {value}
        </div>

        {/* Status stamps */}
        {variant === 'frozen' && (
          <div className="pcard-stamp pcard-stamp-frozen">
            <Snowflake size={size === 'xs' ? 8 : 10} />
            <span>凍結</span>
          </div>
        )}

        {variant === 'used' && (
          <div className="pcard-stamp pcard-stamp-used">USED</div>
        )}

        {variant === 'clashed' && (
          <div className="pcard-stamp pcard-stamp-clash">CLASH</div>
        )}
      </>
    );

  const commonStyle: React.CSSProperties = {
    width: spec.width,
    height: spec.height,
    borderRadius: spec.radius,
    ...style,
  };

  const fullClassName = `pcard pcard-${variant} ${className}`.trim();

  if (isButton) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={fullClassName}
        style={commonStyle}
      >
        {innerContent}
      </button>
    );
  }

  return (
    <div className={fullClassName} style={commonStyle}>
      {innerContent}
    </div>
  );
}

interface FlipRevealCardProps {
  value: CardNumber;
  size?: CardSize;
  /** False = facedown with tension heartbeat; True = 3D flips 180deg to reveal face. */
  isFlipped: boolean;
  /** Stagger delay in ms for wave flip effect. */
  flipDelayMs?: number;
  /** True right before flip to show suspense heartbeat vibration. */
  tension?: boolean;
  /** True right before clash shatter to show crimson lock-on warning pulse. */
  clashLockOn?: boolean;
  /** Final front variant once flipped ('normal' | 'clashed' | 'winner'). */
  frontVariant: 'normal' | 'clashed' | 'winner';
}

/**
 * True 3D two-sided flipping card for the showdown reveal sequence,
 * complete with tension heartbeat, clash lock-on pulse, shockwave ring, and golden winner halo.
 */
export function FlipRevealCard({
  value,
  size = 'md',
  isFlipped,
  flipDelayMs = 0,
  tension = false,
  clashLockOn = false,
  frontVariant,
}: FlipRevealCardProps) {
  const spec = CARD_SIZE_SPEC[size];

  return (
    <div
      className={`flip-card-stage ${tension ? 'card-tension-beat' : ''}`}
      style={{
        width: spec.width,
        height: spec.height,
        position: 'relative',
      }}
    >
      {/* Winner radiant golden halo behind card */}
      {isFlipped && frontVariant === 'winner' && <div className="winner-halo" />}

      {/* Clash expanding crimson shockwave ring */}
      {isFlipped && frontVariant === 'clashed' && <div className="clash-shockwave" />}

      {/* Clash lock-on warning ring right before shatter */}
      {isFlipped && clashLockOn && frontVariant === 'normal' && (
        <div className="clash-lockon-ring" />
      )}

      <div
        className="flip-card-inner"
        style={{
          transform: isFlipped ? 'rotateY(0deg)' : 'rotateY(180deg)',
          transitionDelay: isFlipped ? `${flipDelayMs}ms` : '0ms',
        }}
      >
        {/* Front Face (0deg) */}
        <div className="flip-card-face flip-card-front">
          <PlayingCard
            value={value}
            variant={frontVariant}
            size={size}
            className={clashLockOn ? 'clash-lockon-pulse' : ''}
          />
        </div>

        {/* Back Face (180deg) */}
        <div className="flip-card-face flip-card-back">
          <PlayingCard variant="facedown" size={size} />
        </div>
      </div>
    </div>
  );
}
