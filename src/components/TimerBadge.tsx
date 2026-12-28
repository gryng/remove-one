import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

interface TimerBadgeProps {
  endsAt: number | null;
  playSound?: boolean;
  large?: boolean;
}

export function TimerBadge({ endsAt, playSound = false, large = false }: TimerBadgeProps) {
  const [remainingSec, setRemainingSec] = useState<number | null>(() =>
    endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : null,
  );
  const lastTickRef = useRef<number | null>(null);

  useEffect(() => {
    if (!endsAt) {
      setRemainingSec(null);
      lastTickRef.current = null;
      return;
    }

    const update = () => {
      const sec = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemainingSec(sec);
      if (playSound && sec > 0 && sec <= 5 && lastTickRef.current !== sec) {
        lastTickRef.current = sec;
        soundEngine.playTick(sec <= 3);
      }
    };

    update();
    const id = setInterval(update, 200);
    return () => clearInterval(id);
  }, [endsAt, playSound]);

  if (remainingSec === null) return null;

  const isUrgent = remainingSec <= 10;
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const formatted = mins > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : `${secs}s`;

  return (
    <div
      className="font-mono"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: large ? '8px 16px' : '5px 12px',
        borderRadius: 999,
        fontWeight: 800,
        fontSize: large ? '1.35rem' : '0.95rem',
        background: isUrgent ? 'rgba(239, 68, 68, 0.22)' : 'rgba(255, 255, 255, 0.08)',
        color: isUrgent ? '#fca5a5' : 'var(--gold-bright)',
        border: `1px solid ${isUrgent ? 'rgba(239, 68, 68, 0.55)' : 'rgba(230, 184, 76, 0.3)'}`,
      }}
    >
      <Clock size={large ? 20 : 15} />
      <span>{formatted}</span>
    </div>
  );
}
