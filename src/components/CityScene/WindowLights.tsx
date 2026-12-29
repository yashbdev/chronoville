import type { CSSProperties } from 'react';
import { WINDOW_LIGHTS, artBoxStyle } from '../../data/environment';

/** Deterministic pseudo-random so the rhythm is stable between renders. */
const rand = (i: number, salt: number) => {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Occasional warm glows over lit windows: the city quietly going about its evening. */
export default function WindowLights() {
  return (
    <div className="window-lights">
      {WINDOW_LIGHTS.map((w, i) => {
        const style = {
          ...artBoxStyle({ x: w.x - w.r, y: w.y - w.r, w: w.r * 2, h: w.r * 2 }),
          '--dur': `${(7 + rand(i, 1) * 9).toFixed(2)}s`,
          '--delay': `${(-rand(i, 2) * 14).toFixed(2)}s`,
          '--peak': (0.55 + rand(i, 3) * 0.4).toFixed(2),
        } as CSSProperties;
        return <span key={i} className="window-light" style={style} />;
      })}
    </div>
  );
}
