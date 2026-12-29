import { ART, artBoxStyle } from '../../data/environment';

type Props = {
  avif: string;
  webp: string;
  band: { y: number; h: number; tile: { w: number; h: number } };
  /** Seconds for one full seamless loop. */
  duration: number;
  className?: string;
};

/**
 * A band of cloud that drifts to the right without end. Two copies of a strip
 * whose ends meet sit side by side, and the pair slides by exactly one copy per loop.
 */
export default function CloudStrip({ avif, webp, band, duration, className = '' }: Props) {
  const { tile } = band;
  const tileWidthPct = ((band.h * (tile.w / tile.h)) / ART.w) * 100;
  return (
    <div
      className={`cloud-band ${className}`}
      style={artBoxStyle({ x: 0, y: band.y, w: ART.w, h: band.h })}
    >
      <div
        className="cloud-track"
        style={{ width: `${tileWidthPct * 2}%`, animationDuration: `${duration}s` }}
      >
        {[0, 1].map((i) => (
          <picture key={i}>
            <source srcSet={avif} type="image/avif" />
            <img
              src={webp}
              alt=""
              width={tile.w}
              height={tile.h}
              decoding="async"
              draggable={false}
            />
          </picture>
        ))}
      </div>
    </div>
  );
}
