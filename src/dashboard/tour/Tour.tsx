/**
 * The optional tour: one small card and an outline around what it speaks of. It dims and blocks
 * nothing, so the city stays in use, and it moves out of the way of whatever is being looked at.
 */
import { X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { PersonId } from '../../data/people';
import type { Simulation } from '../sim/simulation';
import type { TourEnd } from './memory';
import { place, type Box } from './place';
import { STEPS, examples } from './steps';
import './tour.css';

type Props = {
  sim: Simulation;
  /** null while the tour is only being offered. */
  step: number | null;
  /** Who the examples are said to. */
  to: PersonId;
  /** A resident is being looked at, so the middle of the view is theirs. */
  watching: boolean;
  still: boolean;
  onStep: (step: number) => void;
  onEnd: (how: TourEnd) => void;
  onExample: (text: string) => void;
};

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
};
const shown = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
};
const visible = (selector: string) => [...document.querySelectorAll(selector)].filter(shown);

/** On screen and not underneath something else, such as a phone's full-height panel. */
function inSight(el: Element) {
  const r = el.getBoundingClientRect();
  const at = (v: number, max: number) => Math.min(max - 1, Math.max(0, v));
  const top = document
    .elementsFromPoint(
      at(r.x + r.width / 2, innerWidth),
      at(r.y + Math.min(r.height / 2, 24), innerHeight)
    )
    .find((e) => !e.closest('.cs-tour, .cs-tour-ring'));
  return !!top && (el === top || el.contains(top));
}

/** Faces, and whatever the visitor is reading or typing into. */
const NEVER = '.cs-chat header img, .cs-chat, .cs-panel, .cs-profile, .cs-feed[data-open="true"]';
const RATHER = '.cs-top > *, .cs-bar-left, .cs-zoom, .cs-time, .cs-feed, .cs-notice:not([hidden])';
/** An offer nobody asked for covers no control at all, and waits out of sight if it would. */
const CONTROLS = '.cs-top > *, .cs-bar-left, .cs-zoom, .cs-time, .cs-feed';

type Layout = {
  x: number;
  y: number;
  compact: boolean;
  rings: Box[];
  hidden: boolean;
  hiring: boolean;
};

export default function Tour(props: Props) {
  const { sim, step, to, watching, still, onStep, onEnd, onExample } = props;
  const card = useRef<HTMLElement>(null);
  /** The height of the whole card at this step, kept while only its row is shown. */
  const whole = useRef({ step, h: 0 });
  const [layout, setLayout] = useState<Layout | null>(null);
  /** Where the card stands, and for which step and screen. */
  const held = useRef<{ key: string; x: number; y: number }>(undefined);
  const current = step === null ? null : STEPS[step];
  const touch = matchMedia('(pointer: coarse)').matches;

  useEffect(() => {
    let last = '';
    const measure = () => {
      const el = card.current;
      if (!el) return;
      const view = { w: innerWidth, h: innerHeight };
      const strip = el.dataset.compact === 'true';
      if (whole.current.step !== step) whole.current = { step, h: 0 };
      if (!strip) whole.current.h = el.offsetHeight;

      const found = current?.targets
        .map((group) => group.flatMap((s) => visible(s).filter(inSight).slice(0, 1)))
        .find((els) => els.length);
      const rings = (found ?? []).map(boxOf);
      const offering = step === null;
      const never = [...rings, ...visible(offering ? `${NEVER}, ${CONTROLS}` : NEVER).map(boxOf)];
      // A followed or chosen resident is kept in the middle of the view by the camera.
      if (watching)
        never.push({ x: view.w * 0.4, y: view.h * 0.3, w: view.w * 0.2, h: view.h * 0.3 });
      const rather = visible(RATHER).map(boxOf);
      // Beside what is being explained; an offer waits low in the middle.
      const near = rings[0]
        ? { x: rings[0].x + rings[0].w / 2, y: rings[0].y + rings[0].h / 2 }
        : { x: view.w / 2, y: view.h * 0.8 };

      const w = el.offsetWidth;
      const key_ = `${step} ${view.w}x${view.h} ${strip}`;
      const stay = held.current?.key === key_ ? held.current : undefined;
      let spot = place(
        { w, h: whole.current.h || el.offsetHeight },
        view,
        never,
        rather,
        near,
        strip ? undefined : stay
      );
      const compact = step !== null && !spot.clear;
      if (compact)
        spot = place({ w, h: strip ? el.offsetHeight : 56 }, view, never, rather, near, stay);
      // A spot chosen before the card has taken its new shape is not one to stay at.
      held.current = compact === strip ? { key: key_, x: spot.x, y: spot.y } : undefined;
      const next: Layout = {
        x: Math.round(spot.x),
        y: Math.round(spot.y),
        compact,
        rings: rings.map((r) => ({
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.w),
          h: Math.round(r.h),
        })),
        hidden: !!document.querySelector('dialog:modal') || (offering && !spot.clear),
        hiring: !!sim.state.projects.company?.opened,
      };
      const key = JSON.stringify(next);
      if (key !== last) {
        last = key;
        setLayout(next);
      }
    };
    measure();
    // Panels, chats and cards open and close by themselves: looking now and then is enough.
    const timer = setInterval(measure, 200);
    addEventListener('resize', measure);
    return () => {
      clearInterval(timer);
      removeEventListener('resize', measure);
    };
  }, [sim, step, current, watching]);

  // The keyboard goes to the tour when it begins; an offer never takes it.
  const running = step !== null;
  useEffect(() => {
    if (running) card.current?.focus({ preventScroll: true });
  }, [running]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    onEnd(running ? 'skipped' : 'dismissed');
  };

  const end = step === STEPS.length - 1;
  return (
    <div className="cs-tour-layer" data-still={still} data-hidden={layout?.hidden ?? false}>
      {layout?.rings.map((r, i) => (
        <span
          key={i}
          className="cs-tour-ring"
          aria-hidden="true"
          style={{ left: r.x - 5, top: r.y - 5, width: r.w + 10, height: r.h + 10 }}
        />
      ))}
      <section
        ref={card}
        className="glass cs-tour"
        role="dialog"
        aria-label={running ? 'Tour of the city' : 'Take the tour'}
        tabIndex={-1}
        data-compact={layout?.compact ?? false}
        data-ready={!!layout}
        style={{ translate: `${layout?.x ?? 0}px ${layout?.y ?? 0}px` }}
        onKeyDown={onKey}
      >
        {!current ? (
          <>
            <h2>New here? Take the 2-minute tour</h2>
            <p>Nine short steps. Skip whenever you like.</p>
            <div className="cs-tour-actions">
              <button type="button" className="cs-btn" onClick={() => onEnd('dismissed')}>
                Not now
              </button>
              <button type="button" className="cs-btn cs-btn--main" onClick={() => onStep(0)}>
                Start
              </button>
            </div>
          </>
        ) : (
          <>
            <header>
              <span aria-live="polite">
                Step {step! + 1} of {STEPS.length}
              </span>
              <button
                type="button"
                className="cs-tour-skip"
                onClick={() => onEnd('skipped')}
                aria-label="Skip the tour"
              >
                Skip <X aria-hidden="true" />
              </button>
            </header>
            <span className="cs-tour-bar" aria-hidden="true">
              <span style={{ width: `${((step! + 1) / STEPS.length) * 100}%` }} />
            </span>
            <div className="cs-tour-body" key={step}>
              <h2>{current.title}</h2>
              <p>{current.text({ touch, hiring: layout?.hiring ?? true })}</p>
              {current.examples && (
                <ul aria-label="Examples">
                  {examples(to).map((text) => (
                    <li key={text}>
                      <button type="button" onClick={() => onExample(text)}>
                        {text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="cs-tour-actions">
              <button
                type="button"
                className="cs-btn"
                disabled={step === 0}
                onClick={() => onStep(step! - 1)}
              >
                Back
              </button>
              <button
                type="button"
                className="cs-btn cs-btn--main"
                onClick={() => (end ? onEnd('done') : onStep(step! + 1))}
              >
                {end ? 'Finish' : 'Next'}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
