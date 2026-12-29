import { useState, type KeyboardEvent } from 'react';
import { FEATURES } from '../../data/features';
import Heading from '../common/Heading';
import Scene from '../common/Scene';
import FeaturePreview from './FeaturePreview';

export default function Features() {
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const feature = FEATURES[leaving === null ? active : leaving];

  const select = (i: number) => {
    if (i === active) return;
    setLeaving((l) => l ?? active);
    setActive(i);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = FEATURES.length;
    const next = {
      ArrowDown: active + 1,
      ArrowRight: active + 1,
      ArrowUp: active - 1,
      ArrowLeft: active - 1,
      Home: 0,
      End: n - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const i = (next + n) % n;
    select(i);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };

  return (
    <Scene id="features" className="features">
      <Heading id="features" title="An Entire World of Possibilities." />
      <div className="explorer" data-reveal>
        <div
          role="tablist"
          aria-label="Features"
          aria-orientation="vertical"
          className="explorer__tabs"
          onKeyDown={onKey}
        >
          {FEATURES.map((f, i) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              id={`tab-${f.id}`}
              aria-selected={i === active}
              aria-controls="feature-panel"
              tabIndex={i === active ? 0 : -1}
              onClick={() => select(i)}
            >
              <small>{String(i + 1).padStart(2, '0')}</small>
              {f.title}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id="feature-panel"
          aria-labelledby={`tab-${FEATURES[active].id}`}
          className="explorer__panel"
        >
          {/* The previous visual animates out before the next one mounts. */}
          <div
            key={feature.id}
            className={`explorer__view${leaving === null ? '' : ' is-leaving'}`}
            onAnimationEnd={(e) => e.target === e.currentTarget && setLeaving(null)}
          >
            <p className="status">A small sample of the simulation</p>
            <h3>{feature.title}</h3>
            <p>{feature.text}</p>
            <FeaturePreview id={feature.id} />
          </div>
        </div>
      </div>
    </Scene>
  );
}
