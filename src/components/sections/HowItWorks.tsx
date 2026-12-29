import { useEffect, useRef, useState } from 'react';
import { RESIDENTS } from '../../data/residents';
import { useMotion } from '../../hooks/useMotion';
import { scrollToId } from '../../sim/ui';
import { gsap } from '../../utils/gsap';
import CityWorld from '../art/CityWorld';
import Portrait from '../art/Portrait';
import Heading from '../common/Heading';
import Scene from '../common/Scene';

const STAGES = [
  {
    n: '01',
    title: 'Observe',
    text: 'Watch fictional residents live their daily lives.',
    link: 'citizens',
    cta: 'Meet the residents',
  },
  {
    n: '02',
    title: 'Influence',
    text: 'Change the conditions of their world.',
    link: 'decisions',
    cta: 'Make a decision',
  },
  {
    n: '03',
    title: 'Rewind',
    text: 'Return to an earlier moment.',
    link: 'time-travel',
    cta: 'Travel through time',
  },
  {
    n: '04',
    title: 'Discover',
    text: 'Compare the futures created by your decisions.',
    link: 'compare',
    cta: 'Compare futures',
  },
];

function Illustration({ stage }: { stage: number }) {
  return (
    <div className={`how__art how__art--${stage}`} aria-hidden="true">
      {stage === 0 && <CityWorld light="day" />}
      {stage === 1 && <CityWorld variant="lot" light="afternoon" decision="university" />}
      {stage === 2 && (
        <>
          <CityWorld variant="lot" light="dusk" ghost="hospital" />
          <svg viewBox="0 0 200 200" className="how__clock">
            <circle cx="100" cy="100" r="70" />
            <path d="M100 100V52" className="hand amb" />
            <path d="M100 100H132" />
            <path d="M34 72A72 72 0 0 1 100 28M34 72l-4-22M34 72l22-3" />
          </svg>
        </>
      )}
      {stage === 3 && (
        <div className="how__duo">
          <CityWorld variant="lot" light="dusk" decision="company" />
          <CityWorld variant="lot" light="night" decision="university" />
        </div>
      )}
      {stage === 0 && (
        <div className="how__faces">
          {RESIDENTS.slice(0, 5).map((r) => (
            <Portrait key={r.id} look={r.look} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function HowItWorks() {
  const [active, setActive] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  const { reduced } = useMotion();

  // The stage nearest the middle of the screen is highlighted.
  useEffect(() => {
    const items = Array.from(list.current!.children);
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setActive(items.indexOf(e.target))),
      { rootMargin: '-45% 0px -45% 0px' }
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduced || !list.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.how__path-fill',
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          scrollTrigger: { trigger: list.current, start: 'top 55%', end: 'bottom 55%', scrub: 0.3 },
        }
      );
    }, list.current.parentElement!);
    return () => ctx.revert();
  }, [reduced]);

  return (
    <Scene id="how-it-works" className="how">
      <Heading id="how-it-works" title="A Living World, Powered by Decisions." />
      <div className="how__grid">
        <div className="how__journey">
          <span className="how__path" aria-hidden="true">
            <span className="how__path-fill" />
          </span>
          <ol ref={list}>
            {STAGES.map((s, i) => (
              <li key={s.n} data-active={active === i}>
                <span className="how__num">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <button type="button" className="text-btn" onClick={() => scrollToId(s.link)}>
                  {s.cta} →
                </button>
                <div className="how__inline">
                  <Illustration stage={i} />
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="how__sticky">
          <div key={active} className="stage how__stage">
            <Illustration stage={active} />
          </div>
        </div>
      </div>
    </Scene>
  );
}
