import { Pause, Play } from 'lucide-react';
import { useMotion } from '../../hooks/useMotion';

/** Pauses or resumes all continuous ambient animation (WCAG 2.2.2). */
export default function MotionToggle({ className = '' }: { className?: string }) {
  const { paused, togglePaused } = useMotion();
  const label = paused ? 'Play background animation' : 'Pause background animation';
  return (
    <button
      type="button"
      className={`motion-toggle ${className}`}
      onClick={togglePaused}
      aria-label={label}
      title={label}
    >
      {paused ? (
        <Play aria-hidden="true" strokeWidth={2.2} />
      ) : (
        <Pause aria-hidden="true" strokeWidth={2.2} />
      )}
    </button>
  );
}
