import { useEffect, useRef, useState } from 'react';
import { artBoxStyle } from '../../data/environment';
import { useAmbientLoop } from '../../hooks/useAmbientLoop';
import { hasWebGL } from '../../render3d/support';
import Train from './Train';

type Module = typeof import('../../render3d/metro') & typeof import('../../render3d/studio');

const load = async (): Promise<Module> => {
  const [metro, studio] = await Promise.all([
    import('../../render3d/metro'),
    import('../../render3d/studio'),
  ]);
  return { ...metro, ...studio };
};

/**
 * The 3D maglev on the painted railway. Three.js is fetched after the page is
 * up; browsers without WebGL keep the drawn train.
 */
export default function Metro() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(() => !hasWebGL());
  const [frame, setFrame] = useState<((dt: number) => void) | null>(null);

  useEffect(() => {
    if (failed) return;
    let alive = true;
    let release = () => {};
    load()
      .then((m) => {
        if (!alive) return;
        const metro = m.createMetro();
        // The renderer lives on with the page, so what it holds for this train has to be given back.
        release = () => m.disposeScene(metro.scene, true);
        const el = canvas.current!;
        const ctx = el.getContext('2d')!;
        const draw = (dt: number) => {
          metro.advance(dt);
          m.fitCanvas(el, 2, 1.5);
          m.blit(ctx, metro.scene, metro.camera);
          // Cut away whatever is behind the painted trees and buildings.
          const sx = el.width / m.METRO_BOX.w;
          const sy = el.height / m.METRO_BOX.h;
          ctx.globalCompositeOperation = 'destination-out';
          for (const shape of m.OCCLUDERS) {
            ctx.beginPath();
            shape.forEach(([x, y]) =>
              ctx.lineTo((x - m.METRO_BOX.x) * sx, (y - m.METRO_BOX.y) * sy)
            );
            ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
          el.dataset.head = metro.head.toFixed(1);
        };
        setFrame(() => draw);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      setFrame(null);
      release();
    };
  }, [failed]);

  useAmbientLoop(canvas, frame);

  if (failed) return <Train />;
  return (
    <canvas
      ref={canvas}
      className="metro"
      aria-hidden="true"
      // The canvas covers only the stretch of art the railway is in.
      style={artBoxStyle({ x: 790, y: 396, w: 462, h: 148 })}
    />
  );
}
