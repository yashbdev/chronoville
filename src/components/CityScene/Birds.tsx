import { useCallback, useRef } from 'react';
import { useAmbientLoop } from '../../hooks/useAmbientLoop';
import { createFlocks } from '../../animations/birds';

/** Small flocks with articulated wings, drawn on one canvas over the scene. */
export default function Birds() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const flocks = useRef<ReturnType<typeof createFlocks>>(null);
  const frame = useCallback((dt: number) => {
    flocks.current ??= createFlocks();
    flocks.current.draw(canvas.current!, dt);
  }, []);
  useAmbientLoop(canvas, frame);
  return <canvas ref={canvas} className="birds" aria-hidden="true" />;
}
