import { useId } from 'react';

/** Six-lobed badge silhouette, generated once (lobe tip pointing up). */
const STAR_PATH = (() => {
  const steps = 216;
  const cx = 50;
  const cy = 50;
  const rMax = 49;
  const rMin = 31.5;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const lobe = (1 + Math.cos(6 * t)) / 2;
    const r = rMin + (rMax - rMin) * Math.pow(lobe, 1.35);
    const a = t - Math.PI / 2;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  }
  return `${d}Z`;
})();

type Props = { className?: string; title?: string };

/**
 * CHRONOVILLE AI agent mark: a white-to-silver six-lobed badge with the
 * robot resident at its core. Blinks occasionally; reacts subtly on hover
 * (see `.cv-logo` styles).
 */
export default function ChronovilleLogo({ className = '', title }: Props) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 100 100"
      className={`cv-logo ${className}`}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={`${id}-silver`} x1="0.15" y1="0.05" x2="0.85" y2="0.95">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.38" stopColor="#EEF0F6" />
          <stop offset="0.72" stopColor="#C3C8D4" />
          <stop offset="1" stopColor="#8E95A8" />
        </linearGradient>
        <radialGradient id={`${id}-sheen`} cx="0.32" cy="0.26" r="0.62">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-core`} cx="0.42" cy="0.36" r="0.7">
          <stop offset="0" stopColor="#5B93FF" />
          <stop offset="0.65" stopColor="#3269ED" />
          <stop offset="1" stopColor="#2350C8" />
        </radialGradient>
        <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#9AA1B4" />
        </linearGradient>
      </defs>

      <g className="cv-logo__badge">
        <path d={STAR_PATH} fill={`url(#${id}-silver)`} />
        <path d={STAR_PATH} fill={`url(#${id}-sheen)`} opacity="0.7" />
        <path d={STAR_PATH} fill="none" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="0.9" />
      </g>

      <circle cx="50" cy="50" r="24.5" fill={`url(#${id}-ring)`} />
      <circle cx="50" cy="50" r="22.6" fill={`url(#${id}-core)`} />

      <g className="cv-logo__head">
        <line
          x1="50"
          y1="38.5"
          x2="50"
          y2="35"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle className="cv-logo__antenna" cx="50" cy="33.6" r="2.1" fill="#FFFFFF" />
        <rect x="36.4" y="48" width="3.4" height="7" rx="1.5" fill="#E7ECF8" />
        <rect x="60.2" y="48" width="3.4" height="7" rx="1.5" fill="#E7ECF8" />
        <circle cx="50" cy="51.5" r="12.4" fill="#FFFFFF" />
        <rect x="41" y="46.6" width="18" height="8.2" rx="4.1" fill="#0A1240" />
        <g className="cv-logo__look">
          <g className="cv-logo__eyes">
            <ellipse cx="46.4" cy="50.7" rx="1.75" ry="2.05" fill="#7DF2FF" />
            <ellipse cx="53.6" cy="50.7" rx="1.75" ry="2.05" fill="#7DF2FF" />
          </g>
        </g>
        <path
          d="M46.6 57.4 Q50 59.6 53.4 57.4"
          fill="none"
          stroke="#0A1240"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
