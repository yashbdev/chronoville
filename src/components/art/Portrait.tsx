import { useState } from 'react';
import { SIZES, pictureOf } from '../../data/faces';
import { RESIDENTS, type Look } from '../../data/residents';

const HAIR: Record<Look['style'], { back?: string; front: string }> = {
  short: { front: 'M30 44 Q28 19 50 18 Q73 19 70 44 Q64 30 50 31 Q37 30 30 44Z' },
  side: { front: 'M30 46 Q24 17 52 17 Q78 17 70 46 Q70 30 58 27 Q46 40 30 37Z' },
  long: {
    back: 'M27 45 Q26 16 50 16 Q74 16 73 45 L77 78 Q64 84 60 70 L40 70 Q36 84 23 78Z',
    front: 'M30 42 Q31 21 50 21 Q69 21 70 42 Q58 40 52 28 Q44 40 30 42Z',
  },
  bun: {
    back: 'M39 18 a12 11 0 1 1 22 0Z',
    front: 'M30 45 Q27 19 50 19 Q73 19 70 45 Q66 29 50 29 Q34 29 30 45Z',
  },
  curly: {
    back: 'M28 52 a11 11 0 0 1-3-19 a12 12 0 0 1 12-15 a14 14 0 0 1 26 0 a12 12 0 0 1 12 15 a11 11 0 0 1-3 19Z',
    front: 'M31 40 q3-14 19-14 q16 0 19 14 q-6-6-11-3 q-5-7-11-1 q-7-5-16 4Z',
  },
};

/** A resident's photograph, from the model used in the simulation; the drawing stands in without it. */
export default function Portrait({
  look,
  className = '',
  large = false,
}: {
  look: Look;
  className?: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const id = RESIDENTS.find((r) => r.look === look)?.id;
  const kind = large ? 'hero' : 'face';
  const [width, height] = SIZES[kind];
  return (
    <span className={`portrait ${className}`} aria-hidden="true">
      {id && !failed ? (
        <img
          key={id}
          src={pictureOf(id, kind)}
          alt=""
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <Drawn look={look} />
      )}
    </span>
  );
}

function Drawn({ look }: { look: Look }) {
  const hair = HAIR[look.style];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <rect width="100" height="100" fill="#b49aff" />
      <circle cx="68" cy="26" r="46" fill="#ffc6e4" opacity="0.55" />
      <g className="portrait__idle amb">
        {hair.back && <path d={hair.back} fill={look.hair} />}
        <path d="M17 100 Q19 71 42 68 L58 68 Q81 71 83 100Z" fill={look.top} />
        <path d="M43 58 h14 v12 q-7 7-14 0Z" fill={look.skin} />
        <ellipse cx="50" cy="44" rx="19" ry="22" fill={look.skin} />
        {look.extra === 'beard' && (
          <path d="M32 49 Q34 70 50 70 Q66 70 68 49 Q62 60 50 58 Q38 60 32 49Z" fill={look.hair} />
        )}
        <path d={hair.front} fill={look.hair} />
        {look.extra === 'cap' && (
          <path d="M31 29 q-6-16 9-15 q10-12 21 0 q15-1 8 15Z" fill="#fff" stroke="#c9d1ee" />
        )}
        <g className="portrait__eyes amb">
          <circle cx="43" cy="45" r="2.3" fill="#141033" />
          <circle cx="57" cy="45" r="2.3" fill="#141033" />
        </g>
        <path
          d="M43 54 Q50 59 57 54"
          fill="none"
          stroke="#7a3348"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {look.extra === 'glasses' && (
          <g fill="none" stroke="#141033" strokeWidth="1.4">
            <circle cx="43" cy="45" r="6" />
            <circle cx="57" cy="45" r="6" />
            <path d="M49 45h2" />
          </g>
        )}
      </g>
    </svg>
  );
}

/** Full-length figure, feet at (0, 0). Used on the city streets. */
export function Figure({ look }: { look: Look }) {
  return (
    <g>
      <ellipse cx="0" cy="0" rx="13" ry="3.5" fill="#0a1240" opacity="0.28" />
      <path d="M-5 -18 V-2 M5 -18 V-2" stroke="#27245a" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M-11 -17 Q-11 -38 0 -38 Q11 -38 11 -17Z" fill={look.top} />
      <circle cx="0" cy="-47" r="9" fill={look.skin} />
      {look.style === 'long' && (
        <path
          d="M-10 -38 Q-13 -59 0 -58 Q13 -59 10 -38 Q7 -52 0 -53 Q-7 -52 -10 -38Z"
          fill={look.hair}
        />
      )}
      <path d="M-9.5 -48 Q-9 -59 0 -58 Q10 -58 9.5 -48 Q4 -54 -9.5 -48Z" fill={look.hair} />
      {look.style === 'bun' && <circle cx="0" cy="-60" r="4.5" fill={look.hair} />}
      {look.style === 'curly' && (
        <path d="M-9 -52 a5 5 0 0 1 4-7 a5 5 0 0 1 10 0 a5 5 0 0 1 4 7" fill={look.hair} />
      )}
      {look.extra === 'cap' && <path d="M-9 -54 q-2-12 9-11 q11-1 9 11Z" fill="#fff" />}
    </g>
  );
}
