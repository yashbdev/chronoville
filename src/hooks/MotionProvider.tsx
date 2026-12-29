import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MotionContext } from './useMotion';

const query = '(prefers-reduced-motion: reduce)';

export function MotionProvider({ children }: { children: ReactNode }) {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches
  );
  const [userPaused, setUserPaused] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const paused = userPaused ?? reduced;

  useEffect(() => {
    document.documentElement.dataset.motion = paused ? 'paused' : 'running';
  }, [paused]);

  const togglePaused = useCallback(() => setUserPaused((p) => !(p ?? reduced)), [reduced]);
  const value = useMemo(() => ({ reduced, paused, togglePaused }), [reduced, paused, togglePaused]);

  return <MotionContext.Provider value={value}>{children}</MotionContext.Provider>;
}
