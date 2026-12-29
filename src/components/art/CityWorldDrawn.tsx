/** The drawn neighbourhood, used only when 3D is unavailable. */
import { useId } from 'react';
import type { DecisionId } from '../../data/decisions';
import { RESIDENTS, type Look } from '../../data/residents';
import {
  Blossom,
  Coffee,
  Cypress,
  Grocery,
  Hospital,
  House,
  Office,
  University,
} from './buildings';
import { Figure } from './Portrait';

export type Light = 'day' | 'afternoon' | 'dusk' | 'night';

export type Props = {
  /** `street` is the wide neighbourhood; `lot` keeps the centre plot free for a development. */
  variant?: 'street' | 'lot';
  decision?: DecisionId | null;
  light?: Light;
  /** Outline of a building not yet applied. */
  ghost?: DecisionId | null;
  /** `passersby` are unnamed, for scenes where the residents are already placed. */
  walkers?: 'residents' | 'passersby';
  className?: string;
};

const PASSERSBY: Look[] = [
  { skin: '#d7a07c', hair: '#3a2440', style: 'short', top: '#8f86c9' },
  { skin: '#b7805f', hair: '#1c1426', style: 'long', top: '#6f9fe0' },
  { skin: '#e3b291', hair: '#54303a', style: 'bun', top: '#c98fc4' },
  { skin: '#c58d6a', hair: '#24182c', style: 'side', top: '#63b7ad' },
];

function Development({ id, x, y }: { id: DecisionId; x: number; y: number }) {
  if (id === 'company') return <Office x={x} y={y} s={1.18} name="NORTHSTAR" />;
  if (id === 'university') return <University x={x} y={y} s={1.12} />;
  return <Hospital x={x} y={y} s={1.22} />;
}

function Car({
  y,
  color,
  dur,
  delay,
  reverse,
  kind = 'car',
}: {
  y: number;
  color: string;
  dur: number;
  delay: number;
  reverse?: boolean;
  kind?: 'car' | 'shuttle' | 'ambulance';
}) {
  const w = kind === 'shuttle' ? 92 : 62;
  return (
    <g transform={`translate(0 ${y})`}>
      <g
        className={`cw-car amb${reverse ? ' cw-car--reverse' : ''}`}
        style={{ animationDuration: `${dur}s`, animationDelay: `${delay}s` }}
      >
        <rect x={-w / 2} y="-20" width={w} height="17" rx="8" fill={color} />
        <path
          d={`M${-w / 3.4} -20 q4 -13 ${w / 4} -13 h${w / 6} q10 1 ${w / 6} 13Z`}
          fill={color}
        />
        <rect x={-w / 5} y="-29" width={w / 2.6} height="8" rx="3" fill="#cdeeff" />
        {kind === 'ambulance' && <path d="M-4 -19h6v4h5v6h-5v4h-6v-4h-5v-6h5Z" fill="#ff5d7a" />}
        <circle cx={-w / 3.2} cy="-3" r="6" fill="#141033" />
        <circle cx={w / 3.2} cy="-3" r="6" fill="#141033" />
      </g>
    </g>
  );
}

export default function CityWorldDrawn({
  variant = 'street',
  decision = null,
  light = 'day',
  ghost = null,
  walkers = 'residents',
  className = '',
}: Props) {
  const uid = useId().replace(/:/g, '');
  const lot = variant === 'lot';
  const w = lot ? 1200 : 1600;
  const people =
    walkers === 'passersby'
      ? PASSERSBY.map((look, i) => ({ id: `p${i}`, look }))
      : RESIDENTS.slice(0, decision ? 9 : 6);

  return (
    <svg
      viewBox={`0 0 ${w} 600`}
      className={`cw cw--${light} ${className}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${uid}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="cw-sky0" />
          <stop offset="0.75" className="cw-sky1" />
        </linearGradient>
      </defs>
      <rect width={w} height="600" fill={`url(#${uid}sky)`} />

      {(light === 'night' || light === 'dusk') && (
        <g fill="#fff">
          {Array.from({ length: 46 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 397) % w}
              cy={(i * 131) % 230}
              r={i % 5 ? 1 : 1.9}
              opacity={0.35 + (i % 4) * 0.15}
            />
          ))}
        </g>
      )}
      <circle cx={w * 0.84} cy="88" r={light === 'night' ? 30 : 44} className="cw-sun" />

      {/* Distant floating district */}
      <g className="cw-far">
        {Array.from({ length: 17 }, (_, i) => {
          const x = i * (w / 16) - 30;
          const h = 70 + ((i * 53) % 90);
          return (
            <g key={i}>
              <rect x={x} y={360 - h} width="38" height={h} rx="10" />
              <circle cx={x + 19} cy={360 - h} r={i % 3 ? 14 : 22} />
              <path d={`M${x + 19} ${360 - h - 14} v-26`} stroke="currentColor" strokeWidth="3" />
            </g>
          );
        })}
      </g>
      <g className="cw-cloud amb">
        {[120, 560, 1010, 1420].map((x, i) => (
          <path key={x} d={`M${x} ${130 + (i % 2) * 55} q14-34 52-24 q22-34 62-8 q40-6 44 32Z`} />
        ))}
      </g>

      <path d={`M0 350 Q${w * 0.25} 318 ${w * 0.5} 346 T${w} 338 V600 H0Z`} className="cw-ground" />
      <rect y="420" width={w} height="34" className="cw-walk" />
      <rect y="454" width={w} height="72" className="cw-road" />
      <path
        d={`M0 490 H${w}`}
        stroke="#fff"
        strokeWidth="3"
        strokeDasharray="34 30"
        opacity="0.55"
      />
      <rect y="526" width={w} height="22" className="cw-walk" />

      {lot ? (
        <>
          {[30, 232, 372, 808, 968, 1170].map((x, i) => (
            <Cypress key={x} x={x} y={418} s={0.9 + (i % 2) * 0.25} />
          ))}
          <House x={100} y={420} />
          <Grocery x={300} y={422} />
          <Coffee x={900} y={422} />
          <House x={1080} y={420} roof="#c46bd6" />
          <path d="M440 420 L468 396 H732 L760 420Z" className="cw-plot" />
          {!decision && !ghost && (
            <g>
              <g className="cw-fence">
                {Array.from({ length: 14 }, (_, i) => (
                  <path key={i} d={`M${452 + i * 23} 421 v-20`} />
                ))}
                <path d="M448 408 H756" />
              </g>
              <g transform="translate(600 340)">
                <rect
                  x="-82"
                  y="-18"
                  width="164"
                  height="34"
                  rx="17"
                  fill="#0a1240"
                  opacity="0.85"
                />
                <text y="4" className="cw-sign">
                  OPEN PLOT
                </text>
              </g>
            </g>
          )}
          {ghost && !decision && (
            <g className="cw-ghost">
              <Development id={ghost} x={600} y={420} />
            </g>
          )}
          {decision && (
            <g key={decision} className="cw-rise">
              <Development id={decision} x={600} y={420} />
              {[500, 560, 650, 700].map((x, i) => (
                <circle
                  key={x}
                  cx={x}
                  cy={150 + (i % 2) * 40}
                  r="4"
                  className="cw-spark amb"
                  style={{ animationDelay: `${i * 0.4}s` }}
                />
              ))}
            </g>
          )}
        </>
      ) : (
        <>
          {[26, 196, 420, 640, 912, 1130, 1330, 1578].map((x, i) => (
            <Cypress key={x} x={x} y={418} s={0.9 + (i % 3) * 0.2} />
          ))}
          <House x={100} y={420} />
          <Coffee x={290} y={422} />
          <Hospital x={525} y={420} />
          <University x={785} y={420} />
          <Grocery x={1025} y={422} />
          <Office x={1232} y={420} />
          <House x={1450} y={420} roof="#c46bd6" />
          {decision && (
            <text x="1232" y="196" className="cw-sign">
              NEW
            </text>
          )}
        </>
      )}

      {people.map((r, i) => (
        <g key={r.id} transform={`translate(0 ${i % 2 ? 448 : 546})`}>
          <g
            className={`cw-walker amb${i % 2 ? ' cw-walker--reverse' : ''}`}
            style={{ animationDuration: `${48 + i * 6}s`, animationDelay: `${-i * 9}s` }}
          >
            <g className="cw-bob amb">
              <Figure look={r.look} />
            </g>
          </g>
        </g>
      ))}

      <Car y={486} color="#3269ed" dur={17} delay={-3} />
      <Car y={522} color="#ff96d5" dur={23} delay={-11} reverse />
      {decision === 'company' && (
        <>
          <Car y={486} color="#00c9e6" dur={13} delay={-9} />
          <Car y={522} color="#8650f7" dur={15} delay={-2} reverse />
        </>
      )}
      {decision === 'university' && (
        <Car y={522} color="#ffb13d" dur={21} delay={-4} reverse kind="shuttle" />
      )}
      {decision === 'hospital' && (
        <Car y={486} color="#ffffff" dur={12} delay={-6} kind="ambulance" />
      )}

      {Array.from({ length: lot ? 7 : 9 }, (_, i) => (
        <Blossom
          key={i}
          x={(i * w) / (lot ? 6 : 8) + (i % 2 ? 40 : -10)}
          y={596}
          s={1 + (i % 3) * 0.18}
          tint={i % 2 ? '#8650f7' : '#d96fe0'}
        />
      ))}
    </svg>
  );
}
