import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import cityAvif from '../../assets/environment/city.avif';
import curtain from '../../assets/environment/clouds-curtain.webp';
import { DECISIONS } from '../../data/decisions';
import { RESIDENTS, type ResidentId } from '../../data/residents';
import { useMotion } from '../../hooks/useMotion';
import { hasWebGL } from '../../render3d/support';
import { useSim } from '../../sim/store';
import { useOpenProfile } from '../../sim/ui';
import { gsap } from '../../utils/gsap';
import CityWorld from '../art/CityWorldDrawn';
import Portrait, { Figure } from '../art/Portrait';
import Heading from '../common/Heading';
import Scene from '../common/Scene';

/** The 3D street, fetched when the section is about to be seen. */
const Showcase = lazy(() => import('../showcase/Showcase'));

/** Marker positions in the 1600x600 street illustration. */
const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [185, 452],
  [300, 550],
  [410, 452],
  [545, 552],
  [655, 450],
  [790, 550],
  [915, 452],
  [1045, 552],
  [1345, 452],
  [1310, 550],
];

type Props = {
  selected: ResidentId | null;
  /** Resident whose profile is open right now. */
  active: ResidentId | null;
};

export default function Citizens({ selected, active }: Props) {
  const open = useOpenProfile();
  const { applied } = useSim();
  const { reduced } = useMotion();
  const stage = useRef<HTMLDivElement>(null);

  const [near, setNear] = useState(false);
  const three = hasWebGL();
  useEffect(() => {
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setNear(true);
        io.disconnect();
      },
      { rootMargin: '900px' }
    );
    io.observe(stage.current!);
    return () => io.disconnect();
  }, []);

  // Arriving from the hero: the floating city grows closer and the clouds part.
  useLayoutEffect(() => {
    if (reduced || !stage.current) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline({
          scrollTrigger: {
            trigger: stage.current,
            start: 'top bottom',
            end: 'top 58%',
            scrub: 0.4,
          },
        })
        .fromTo('.approach', { autoAlpha: 1 }, { autoAlpha: 0, ease: 'power1.in' }, 0)
        .fromTo('.approach__city', { scale: 0.6 }, { scale: 2.1, ease: 'none' }, 0)
        .fromTo('.approach__cloud--l', { xPercent: 0 }, { xPercent: -90, ease: 'none' }, 0)
        .fromTo(
          '.approach__cloud--r',
          { xPercent: 0, scaleX: -1 },
          { xPercent: 90, scaleX: -1, ease: 'none' },
          0
        );
    }, stage);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <Scene id="citizens" className="citizens" seam>
      <Heading
        id="citizens"
        title="Every Life Has a Story."
        sub="Ten minds. Ten dreams. One living world."
      >
        Meet the people of Chronoville. Each resident has a personality, a purpose and a future
        waiting to unfold.
      </Heading>

      <div ref={stage} className="stage street">
        <div
          className="street__scroll"
          role="group"
          aria-label="Chronoville street. Select a resident to open their profile."
        >
          {three ? (
            <div className="street__world">
              {near && (
                <Suspense fallback={null}>
                  <Showcase active={active} selected={selected} onOpen={open} />
                </Suspense>
              )}
            </div>
          ) : (
            <div className="street__world">
              <CityWorld light="day" walkers="passersby" />
              {RESIDENTS.map((r, i) => (
                <button
                  key={r.id}
                  type="button"
                  className="marker"
                  data-selected={selected === r.id}
                  style={{
                    left: `${SPOTS[i][0] / 16}%`,
                    top: `${SPOTS[i][1] / 6}%`,
                    zIndex: SPOTS[i][1] > 500 ? 3 : 2,
                  }}
                  onClick={() => open(r.id)}
                  aria-label={`${r.name}, ${r.occupation}. Open profile`}
                >
                  <span className="marker__tip" aria-hidden="true">
                    <b>{r.name}</b>
                    {r.occupation}
                  </span>
                  <span className="marker__pin amb" aria-hidden="true" />
                  <svg viewBox="-16 -66 32 70" aria-hidden="true" focusable="false">
                    <g className="cw-bob amb" style={{ animationDelay: `${i * -0.4}s` }}>
                      <Figure look={r.look} />
                    </g>
                  </svg>
                </button>
              ))}
            </div>
          )}
        </div>
        {!reduced && (
          <div className="approach" aria-hidden="true">
            <img className="approach__city" src={cityAvif} alt="" loading="lazy" />
            <img
              className="approach__cloud approach__cloud--l"
              src={curtain}
              alt=""
              loading="lazy"
            />
            <img
              className="approach__cloud approach__cloud--r"
              src={curtain}
              alt=""
              loading="lazy"
            />
          </div>
        )}
      </div>
      <p className="fine street__hint">
        {applied
          ? `Profiles reflect your decision: ${DECISIONS[applied].title}.`
          : 'Select anyone on the street, or pick a name below.'}
      </p>

      <ul className="roster" data-reveal>
        {RESIDENTS.map((r) => (
          <li key={r.id}>
            <button type="button" data-selected={selected === r.id} onClick={() => open(r.id)}>
              <Portrait look={r.look} />
              <span>
                <b>{r.name}</b>
                <small>{r.occupation}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Scene>
  );
}
