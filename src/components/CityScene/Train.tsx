import { useEffect, useId, useRef } from 'react';
import { createTrainMotion } from '../../animations/ambientAnimations';
import { ART, TRAIN_CLIP, TRAIN_PATH } from '../../data/environment';

const CARS = ['head', 'mid', 'tail'] as const;

/**
 * Maglev train on the elevated railway. Drawn in art space; each car is
 * rendered once per occlusion group (near deck / far deck) and the motion
 * controller shows whichever copy matches the car's position on the track.
 */
export default function Train() {
  const uid = useId().replace(/:/g, '');
  const id = (name: string) => `${uid}-${name}`;
  const nearRefs = useRef<Array<SVGUseElement | null>>([]);
  const farRefs = useRef<Array<SVGUseElement | null>>([]);

  useEffect(() => {
    const cars = CARS.map((_, i) => ({ near: nearRefs.current[i]!, far: farRefs.current[i]! }));
    const motion = createTrainMotion({ cars, path: TRAIN_PATH });
    // Runs only while motion is on, the tab is visible and the track is on screen.
    let onScreen = true;
    const sync = () => {
      if (!onScreen || document.hidden || document.documentElement.dataset.motion === 'paused')
        motion.pause();
      else motion.play();
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    io.observe(nearRefs.current[0]!.ownerSVGElement!);
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributeFilter: ['data-motion'] });
    document.addEventListener('visibilitychange', sync);
    return () => {
      io.disconnect();
      mo.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.destroy();
    };
  }, []);

  const carGroups = (refs: typeof nearRefs) =>
    CARS.map((car, i) => (
      <use
        key={car}
        href={`#${id(car)}`}
        ref={(el) => {
          refs.current[i] = el;
        }}
        style={{ visibility: 'hidden' }}
      />
    ));

  return (
    <svg
      className="train"
      viewBox={`0 0 ${ART.w} ${ART.h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id('body')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.55" stopColor="#EEF2FB" />
          <stop offset="1" stopColor="#C4CDE6" />
        </linearGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor="#C8F8FF" stopOpacity="0.95" />
          <stop offset="1" stopColor="#7DE9FF" stopOpacity="0" />
        </radialGradient>
        <clipPath id={id('near')} clipPathUnits="userSpaceOnUse">
          <rect x={TRAIN_CLIP.nearMinX} y="400" width={ART.w - TRAIN_CLIP.nearMinX} height="170" />
        </clipPath>
        <clipPath id={id('far')} clipPathUnits="userSpaceOnUse">
          <rect x={TRAIN_CLIP.farMinX} y="400" width={ART.w - TRAIN_CLIP.farMinX} height="170" />
        </clipPath>

        {/* Cars: origin at the bottom centre, nose towards +x. */}
        <g id={id('head')}>
          <rect x="-20" y="-0.6" width="40" height="1.6" rx="0.8" fill="#0A1240" opacity="0.3" />
          <path
            d="M-20 -1.2 L-20 -11.6 Q-20 -14 -17.6 -14 L5 -14 Q13.5 -14 18.6 -7 Q21 -3.6 20.2 -1.6 Q19.6 0 17.8 0 L-18.8 0 Q-20 0 -20 -1.2Z"
            fill={`url(#${id('body')})`}
          />
          <path d="M-18 -11.2 L4.6 -11.2 Q9.6 -11.2 13 -7.8 L-18 -7.8Z" fill="#18266A" />
          {[-16.6, -11.4, -6.2, -1].map((x) => (
            <rect
              key={x}
              x={x}
              y="-10.6"
              width="4.4"
              height="2.2"
              rx="0.6"
              fill="#A6E8FF"
              opacity="0.9"
            />
          ))}
          <path d="M7.6 -12.9 Q14.6 -12 18.4 -6.6 L14 -6.6 Q11.6 -10.6 7.6 -12.9Z" fill="#3A7BFF" />
          <path d="M-20 -3.6 L19.9 -3.6 L20.2 -2.2 L-20 -2.2Z" fill="#2F63E8" />
          <path d="M-17.6 -13.6 L5 -13.6" stroke="#FFFFFF" strokeWidth="0.6" opacity="0.9" />
          <circle cx="19.4" cy="-3.2" r="4.6" fill={`url(#${id('glow')})`} />
          <circle cx="19.4" cy="-3.2" r="1" fill="#E8FDFF" />
        </g>
        <g id={id('mid')}>
          <rect x="-19" y="-0.6" width="38" height="1.6" rx="0.8" fill="#0A1240" opacity="0.3" />
          <path
            d="M-19 -1.4 L-19 -11.8 Q-19 -14 -16.8 -14 L16.8 -14 Q19 -14 19 -11.8 L19 -1.4 Q19 0 17.6 0 L-17.6 0 Q-19 0 -19 -1.4Z"
            fill={`url(#${id('body')})`}
          />
          <rect x="-17.4" y="-11.2" width="34.8" height="3.4" rx="1" fill="#18266A" />
          {[-15.8, -10.4, -5, 0.4, 5.8, 11.2].map((x) => (
            <rect
              key={x}
              x={x}
              y="-10.6"
              width="4.4"
              height="2.2"
              rx="0.6"
              fill="#A6E8FF"
              opacity="0.9"
            />
          ))}
          <rect x="-19" y="-3.6" width="38" height="1.4" fill="#2F63E8" />
          <path d="M-16.8 -13.6 L16.8 -13.6" stroke="#FFFFFF" strokeWidth="0.6" opacity="0.9" />
        </g>
        <g id={id('tail')} transform="scale(-1 1)">
          <use href={`#${id('head')}`} />
        </g>
      </defs>

      <g clipPath={`url(#${id('near')})`}>{carGroups(nearRefs)}</g>
      <g clipPath={`url(#${id('far')})`}>{carGroups(farRefs)}</g>
    </svg>
  );
}
