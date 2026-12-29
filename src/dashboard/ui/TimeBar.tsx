import { GitBranch, Pause, Play, Rewind } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DAY, START, clock, dayOf, shortDate } from '../sim/calendar';
import type { CityEvent, PolicyKind } from '../sim/engine';
import type { Tx } from '../sim/money';
import { SPEEDS, markersOf, type Simulation } from '../sim/simulation';
import Glass from './Glass';
import { colourOf, useSim } from './useSim';

type Props = {
  sim: Simulation;
  lens: boolean;
  onSeek: (minute: number) => void;
  /** Shows a recorded moment and holds the clock there. */
  onVisit: (minute: number) => void;
  onBranch: () => void;
};

/** Days shown on the bar: a week, then more as the city lives longer. */
const spanOf = (head: number) => Math.max(7, dayOf(head + DAY / 2));

const SHORT: Record<string, string> = {
  northstar: 'Northstar Labs',
  skylight: 'University',
  lotus: 'Hospital',
};
const DEALS: Record<Tx['kind'], string> = {
  sale: 'Sale',
  restock: 'Shop restocked',
  loan: 'New loan',
  repayment: 'Loan repaid',
  rent: 'Moved home',
  home: 'Home bought',
  tax: 'Income tax',
};
const POLICIES: Record<PolicyKind, (text: string) => string> = {
  salary: (t) => (/ raised salaries /.test(t) ? 'Pay raised' : 'Pay cut'),
  price: (t) => (/back to automatic/.test(t) ? 'Automatic price' : 'Price set'),
  tax: () => 'Income tax',
  scenario: (t) =>
    `${t.startsWith('Inflation') ? 'Inflation' : 'Shortage'} ${/ ended /.test(t) ? 'over' : 'began'}`,
  building: (t) => (/ opened its doors/.test(t) ? 'Building opened' : 'Building started'),
  arrival: (t) => `${t.split(' ')[0]} moved in`,
};
/** A few words for a marker, such as "Hospital opened" or "Riya's news". */
function labelOf(e: CityEvent) {
  if (e.policy) return POLICIES[e.policy](e.text);
  if (e.kind === 'city') {
    const what = (e.place && SHORT[e.place]) || 'Building';
    return `${what} ${e.text.includes('opened') ? 'opened' : 'started'}`;
  }
  if (e.tx) return DEALS[e.tx.kind];
  if (/missed loan payment/.test(e.text)) return 'Missed payment';
  if (/could not pay the rent/.test(e.text)) return 'Rent overdue';
  // Before the job test and the split at ":", which would cut the effective time in half.
  if (/accepted a promotion/i.test(e.text)) return 'Promoted';
  if (/promotion/i.test(e.text)) return 'Promotion offer';
  if (/job|hired|joined|role/i.test(e.text)) return 'New job';
  return `${e.text.split(':')[0]}’s news`;
}

/** Room a label needs, in pixels. */
const LABEL = 118;

/** City events are named first; others are only where there is room left. */
function labelled(marks: CityEvent[], end: number, width: number) {
  const gap = (LABEL / Math.max(width, 1)) * (end - START);
  const chosen: CityEvent[] = [];
  const ranked = [...marks].sort(
    (a, b) => Number(b.kind === 'city') - Number(a.kind === 'city') || b.minute - a.minute
  );
  for (const e of ranked)
    if (chosen.every((o) => Math.abs(o.minute - e.minute) > gap)) chosen.push(e);
  return new Set(chosen);
}

export default function TimeBar({ sim, lens, onSeek, onVisit, onBranch }: Props) {
  useSim(sim);
  // While the handle is held the scale must not change underneath it.
  const [held, setHeld] = useState<number | null>(null);
  const { timelines, active } = sim.world;
  const days = held ?? spanOf(Math.max(...timelines.map((t) => t.head)));
  const end = days * DAY;
  const { minute } = sim.state;
  const at = (m: number) => `${((m - START) / (end - START)) * 100}%`;
  const rail = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(rail.current!);
    return () => watch.disconnect();
  }, []);
  // As many dates as fit without touching.
  const every = Math.max(1, Math.ceil(days / Math.max(2, Math.floor(width / 62))));
  const marks = markersOf(sim.timeline).filter((e) => e.minute < end);
  const named = labelled(marks, end, width);
  // The bar has room for a few lines: this timeline and the newest others. The tree shows them all.
  const lanes = [sim.timeline, ...timelines.filter((t) => t.id !== active).slice(-5)];

  return (
    <Glass
      as="section"
      className="cs-time"
      lens={lens}
      aria-label="Timeline"
      style={{ '--line': colourOf(active) } as CSSProperties}
    >
      <div className="cs-transport">
        <button
          type="button"
          className="cs-icon"
          onClick={() => onSeek(minute - 60)}
          disabled={minute <= START}
          aria-label="Rewind one hour"
          data-tip="Rewind one hour"
        >
          <Rewind aria-hidden="true" />
        </button>
        <button
          type="button"
          className="cs-play"
          onClick={() => sim.setPlaying(!sim.playing)}
          aria-label={sim.playing ? 'Pause' : 'Play'}
          data-tip={sim.playing ? 'Pause (Space)' : 'Play (Space)'}
        >
          {sim.playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        </button>
        <div className="cs-speeds" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={sim.speed === s}
              onClick={() => sim.setSpeed(s)}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      <div className="cs-rail" ref={rail}>
        <div className="cs-marks">
          {marks.map((e, i) => {
            const where = (e.minute - START) / (end - START);
            return (
              <button
                key={i}
                type="button"
                data-kind={e.kind}
                data-edge={where < 0.1 ? 'start' : where > 0.9 ? 'end' : undefined}
                style={{ left: at(e.minute) }}
                onClick={() => onVisit(e.minute)}
                title={`${shortDate(e.minute)}, ${clock(e.minute)}: ${e.text}`}
                aria-label={`Go to ${shortDate(e.minute)}, ${clock(e.minute)}: ${e.text}`}
              >
                {named.has(e) && <span aria-hidden="true">{labelOf(e)}</span>}
              </button>
            );
          })}
        </div>
        <div className="cs-track">
          <span className="cs-lived" style={{ width: at(sim.timeline.head) }} />
          <span className="cs-now" style={{ width: at(minute) }} />
          <input
            type="range"
            min={START}
            max={end}
            step={5}
            value={minute}
            aria-label="Simulation time"
            aria-valuetext={`Day ${dayOf(minute)}, ${clock(minute)}`}
            onPointerDown={() => setHeld(days)}
            onPointerUp={() => setHeld(null)}
            onPointerCancel={() => setHeld(null)}
            onChange={(e) => onSeek(Number(e.target.value))}
          />
        </div>
        {timelines.length > 1 && (
          <div className="cs-lanes" aria-hidden="true">
            {lanes.map((t) => (
              <span
                key={t.id}
                data-active={t.id === active}
                style={{
                  left: at(t.from),
                  width: `calc(${at(t.head)} - ${at(t.from)})`,
                  background: colourOf(t.id),
                }}
              />
            ))}
          </div>
        )}
        <ol className="cs-days" aria-hidden="true">
          {Array.from({ length: days }, (_, i) => i)
            .filter((i) => i % every === 0)
            .map((i) => (
              <li key={i} style={{ left: at(Math.max(START, i * DAY)) }}>
                {shortDate(i * DAY)}
              </li>
            ))}
        </ol>
      </div>

      <button
        type="button"
        className="cs-btn cs-branch"
        onClick={onBranch}
        disabled={!sim.canBranch}
        aria-label="Create branch"
        data-tip="Create a branch: a second future from here"
      >
        <GitBranch aria-hidden="true" />
      </button>
    </Glass>
  );
}
