/**
 * The timelines as a tree over time. Choosing something here only describes it; the clock moves when
 * the visitor asks to go there.
 */
import { Camera, GitBranch, RotateCcw } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { inherited, isMidMinute, titleOf, treeRows } from '../sim/branches';
import { DAY, START, dayAndTime, dayOf, longDate, shortDate } from '../sim/calendar';
import type { Simulation, Timeline } from '../sim/simulation';
import { BranchTitle, Letter, RenameButton, RenameForm } from './Branching';
import { itemsOf, type Item } from './treeItems';
import { useBranching } from './useBranching';
import { colourOf, useSim } from './useSim';

/** What stands at one point of a line. Neighbours too close to press apart share one. */
type Mark = { minute: number; items: Item[] };
type Chosen = { id: string; items: Item[]; minute: number };

const SYMBOL = { fork: GitBranch, snapshot: Camera } as const;
const rank = { fork: 0, snapshot: 1, event: 2 };
const topOf = (m: Mark) => [...m.items].sort((a, b) => rank[a.kind] - rank[b.kind])[0];

function Details({
  sim,
  chosen,
  onVisit,
}: {
  sim: Simulation;
  chosen: Chosen;
  onVisit: (id: string, minute: number) => void;
}) {
  const branch = useBranching();
  const t = sim.timelineById(chosen.id);
  if (!t) return null;
  return (
    <ul className="cs-points">
      {chosen.items.map((item, i) => (
        <li key={i} data-kind={item.kind}>
          <p>
            <small>
              {item.kind === 'fork' ? 'Fork' : item.kind === 'snapshot' ? 'Snapshot' : 'Event'} ·{' '}
              {dayAndTime(item.minute)}, {longDate(item.minute)}
              {item.kind === 'event' && ` · ${item.ref}`}
            </small>
            <b>{item.text}</b>
            {item.kind === 'snapshot' && isMidMinute(t, item.snapshot) && (
              <small>Taken just before another change in the same minute.</small>
            )}
          </p>
          <div className="cs-row">
            <button type="button" className="cs-btn" onClick={() => onVisit(t.id, item.minute)}>
              <RotateCcw aria-hidden="true" /> Visit in {t.id}
            </button>
            {item.kind === 'fork' && (
              <button
                type="button"
                className="cs-btn"
                onClick={() => onVisit(item.child.id, item.minute)}
              >
                <RotateCcw aria-hidden="true" /> Visit in {item.child.id}
              </button>
            )}
            <button
              type="button"
              className="cs-btn"
              onClick={() =>
                branch({
                  from: t.id,
                  minute: item.minute,
                  snapshot: item.kind === 'snapshot' ? item.snapshot : undefined,
                })
              }
            >
              <GitBranch aria-hidden="true" /> Create branch here
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Every timeline in one list, the way phones and the Time panel show them. */
export function BranchList({
  sim,
  onSwitch,
  onVisit,
}: {
  sim: Simulation;
  onSwitch: (id: string) => void;
  /** With this, each timeline also opens to its forks, snapshots and events. */
  onVisit?: (id: string, minute: number) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const { active } = sim.world;
  return (
    <ul className="cs-timelines">
      {treeRows(sim.world).map(({ t, depth }) => {
        const items = opened === t.id ? itemsOf(sim, t) : [];
        return (
          <li key={t.id} style={{ paddingLeft: Math.min(depth, 5) * 12 }}>
            {renaming === t.id ? (
              <RenameForm sim={sim} t={t} onDone={() => setRenaming(null)} />
            ) : (
              <div className="cs-timeline">
                <button
                  type="button"
                  aria-pressed={t.id === active}
                  aria-label={`Timeline ${t.id}${t.name ? `, ${t.name}` : ''}${t.id === active ? ', shown now' : ''}`}
                  onClick={() => onSwitch(t.id)}
                >
                  <Letter id={t.id} />
                  <span>
                    <BranchTitle t={t} />
                    <small>
                      <span>
                        {t.parent ? `Left ${t.parent} on ${dayAndTime(t.from)}` : 'The original'}
                      </span>{' '}
                      <span>Lived to {dayAndTime(t.head)}</span>
                    </small>
                  </span>
                </button>
                <RenameButton t={t} onClick={() => setRenaming(t.id)} />
              </div>
            )}
            {onVisit && (
              <button
                type="button"
                className="cs-btn cs-btn--quiet cs-more"
                aria-expanded={opened === t.id}
                onClick={() => setOpened(opened === t.id ? null : t.id)}
              >
                Forks, snapshots and events
              </button>
            )}
            {onVisit && opened === t.id && (
              <>
                {!items.length && <p className="cs-quiet">Nothing of its own yet.</p>}
                <Details
                  sim={sim}
                  chosen={{ id: t.id, minute: t.from, items: [...items].reverse() }}
                  onVisit={onVisit}
                />
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const ROW = 64;
const STEP = 18;
/** Width of the names, which stay in view while the lines scroll. */
const NAMES = 212;

export default function Tree({
  sim,
  onSwitch,
  onVisit,
}: {
  sim: Simulation;
  onSwitch: (id: string) => void;
  onVisit: (id: string, minute: number) => void;
}) {
  useSim(sim);
  const { world } = sim;
  const { active } = world;
  const now = sim.state.minute;
  const rows = treeRows(world);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(700);
  const [zoom, setZoom] = useState(1);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [renaming, setRenaming] = useState(false);
  /** The one point of the tree that Tab leads to; arrow keys go on from there. */
  const [spot, setSpot] = useState(`${active}:line`);

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => setRoom(e.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  const last = Math.max(...world.timelines.map((t) => t.head), START + DAY);
  // Room at the right for the steps of the deepest branch and the word at the present moment.
  const spare = 60 + STEP * Math.max(...rows.map((r) => r.depth));
  const width = Math.max(320, room - NAMES - spare) * zoom;
  const x = (m: number) => ((m - START) / (last - START)) * width + 14;

  /** Each line starts a step to the right of its parent's, so that forks at one minute stay apart. */
  const starts = new Map<string, number>();
  for (const { t } of rows)
    starts.set(t.id, t.parent ? Math.max(x(t.from), starts.get(t.parent)!) + STEP : x(START));
  const at = (t: Timeline, m: number) => Math.max(x(m), starts.get(t.id)!);

  const key = world.timelines.map((t) => `${t.id}${t.log.length}${t.snapshots.length}`).join();
  const lines = useMemo(
    () => new Map(world.timelines.map((t) => [t.id, itemsOf(sim, t)])),
    // The lists change only when something is added to a timeline.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sim, world, key]
  );
  const marksOf = (t: Timeline) => {
    const marks: Mark[] = [];
    for (const item of lines.get(t.id) ?? []) {
      const before = marks.at(-1);
      if (before && at(t, item.minute) - at(t, before.minute) < 26) before.items.push(item);
      else marks.push({ minute: item.minute, items: [item] });
    }
    return marks;
  };
  const drawn = rows.map((r) => ({ ...r, marks: marksOf(r.t) }));

  // The moment on show is brought into view when the tree opens or its scale changes.
  useEffect(() => {
    const el = box.current!;
    const t = sim.timeline;
    el.scrollLeft = Math.max(0, at(t, sim.state.minute) - (el.clientWidth - NAMES) / 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, room, active]);

  const go = (name: string) => {
    setSpot(name);
    box.current?.querySelector<HTMLElement>(`[data-spot="${name}"]`)?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const [id, place] = spot.split(':');
    const row = drawn.findIndex((r) => r.t.id === id);
    if (row < 0) return;
    const { t, marks } = drawn[row];
    const i = place === 'line' ? -1 : marks.findIndex((m) => String(m.minute) === place);
    const name = (r: number, n: number) =>
      n < 0 || !drawn[r].marks.length
        ? `${drawn[r].t.id}:line`
        : `${drawn[r].t.id}:${drawn[r].marks[Math.min(n, drawn[r].marks.length - 1)].minute}`;
    /** The mark of another line nearest in time to this one. */
    const near = (r: number) => {
      if (i < 0) return -1;
      const gaps = drawn[r].marks.map((m) => Math.abs(m.minute - marks[i].minute));
      return gaps.indexOf(Math.min(...gaps));
    };
    const steps: Record<string, () => string | null> = {
      ArrowRight: () => name(row, Math.min(i + 1, marks.length - 1)),
      ArrowLeft: () => name(row, i - 1),
      ArrowDown: () => (row + 1 < drawn.length ? name(row + 1, near(row + 1)) : null),
      ArrowUp: () => (row > 0 ? name(row - 1, near(row - 1)) : null),
      Home: () => `${t.id}:line`,
      End: () => name(row, marks.length - 1),
    };
    const to = steps[e.key]?.();
    if (to === undefined) return;
    e.preventDefault();
    if (to) go(to);
  };

  const shown = chosen && world.timelines.some((t) => t.id === chosen.id) ? chosen : null;
  const line = shown && !shown.items.length ? sim.timelineById(shown.id)! : null;
  const days = Math.max(1, Math.ceil((last - START) / DAY));
  const every = Math.max(1, Math.ceil(days / Math.max(2, Math.floor(width / 70))));
  const names = new Set(drawn.map((d) => d.t.id).concat('line'));
  // The Tab stop has to exist, even after marks have merged at another scale.
  const [held, where] = spot.split(':');
  const real =
    names.has(held) &&
    (where === 'line' ||
      drawn.find((d) => d.t.id === held)!.marks.some((m) => String(m.minute) === where));
  const stop = real ? spot : `${active}:line`;

  return (
    <div className="cs-tree">
      <div className="cs-tree__bar">
        <p className="cs-quiet">Choose a timeline or one of its points to read about it.</p>
        <div role="group" aria-label="Scale of the tree">
          <button
            type="button"
            className="cs-btn"
            onClick={() => setZoom(Math.max(1, zoom / 1.6))}
            disabled={zoom <= 1}
          >
            Less detail
          </button>
          <button
            type="button"
            className="cs-btn"
            onClick={() => setZoom(Math.min(12, zoom * 1.6))}
            disabled={zoom >= 12}
          >
            More detail
          </button>
        </div>
      </div>
      <div
        className="cs-tree__box"
        ref={box}
        role="group"
        aria-label="Timeline tree. Arrow keys move between timelines and their points; Enter describes one."
        onKeyDown={onKey}
      >
        <div className="cs-tree__field" style={{ width: NAMES + width + spare }}>
          <ol className="cs-tree__days" aria-hidden="true">
            {Array.from({ length: days }, (_, i) => i)
              .filter((i) => i % every === 0)
              .map((i) => (
                <li key={i} style={{ left: NAMES + x(Math.max(START, i * DAY)) }}>
                  {shortDate(i * DAY)}
                </li>
              ))}
          </ol>
          <div className="cs-tree__rows" style={{ height: drawn.length * ROW }}>
            <svg
              className="cs-tree__lines"
              width={width + spare}
              height={drawn.length * ROW}
              style={{ left: NAMES }}
              aria-hidden="true"
            >
              {drawn.map(({ t }, i) => {
                const y = i * ROW + ROW / 2;
                const start = starts.get(t.id)!;
                const above = drawn.findIndex((r) => r.t.id === t.parent);
                const p = above >= 0 ? drawn[above].t : null;
                const px = p ? at(p, t.from) : 0;
                return (
                  <g key={t.id} stroke={colourOf(t.id)} data-active={t.id === active}>
                    {p && (
                      <path
                        d={`M${px} ${above * ROW + ROW / 2}V${y - 12}Q${px} ${y} ${px + 12} ${y}H${start}`}
                      />
                    )}
                    <path d={`M${start} ${y}H${Math.max(at(t, t.head), start + 8)}`} />
                  </g>
                );
              })}
            </svg>
            {drawn.map(({ t, depth, marks }, i) => {
              const top = i * ROW;
              const isActive = t.id === active;
              return (
                <div key={t.id} className="cs-tree__row" style={{ top, height: ROW }}>
                  <button
                    type="button"
                    className="cs-tree__name"
                    data-spot={`${t.id}:line`}
                    tabIndex={stop === `${t.id}:line` ? 0 : -1}
                    aria-pressed={line?.id === t.id}
                    aria-current={isActive || undefined}
                    aria-label={`${titleOf(t)}${t.parent ? `, left ${t.parent} on ${dayAndTime(t.from)}` : ', the original'}, reached ${dayAndTime(t.head)}${isActive ? ', shown now' : ''}`}
                    style={{ paddingLeft: 8 + Math.min(depth, 4) * 8 }}
                    onFocus={() => setSpot(`${t.id}:line`)}
                    onClick={() => {
                      setRenaming(false);
                      setChosen({ id: t.id, items: [], minute: t.from });
                    }}
                  >
                    <Letter id={t.id} />
                    <span title={titleOf(t)}>{t.name ?? `Timeline ${t.id}`}</span>
                  </button>
                  {marks.map((m) => {
                    const first = topOf(m);
                    const Icon = first.kind === 'event' ? null : SYMBOL[first.kind];
                    const name = `${t.id}:${m.minute}`;
                    return (
                      <button
                        key={m.minute}
                        type="button"
                        className="cs-tree__mark"
                        data-kind={first.kind}
                        data-spot={name}
                        tabIndex={stop === name ? 0 : -1}
                        aria-pressed={shown?.id === t.id && shown.minute === m.minute}
                        aria-label={`${t.id}, ${dayAndTime(m.minute)}: ${first.text}${m.items.length > 1 ? `, and ${m.items.length - 1} more` : ''}`}
                        title={m.items.map((x) => `${dayAndTime(x.minute)}: ${x.text}`).join('\n')}
                        style={{ left: NAMES + at(t, m.minute), borderColor: colourOf(t.id) }}
                        onFocus={() => setSpot(name)}
                        onClick={() => setChosen({ id: t.id, items: m.items, minute: m.minute })}
                      >
                        {Icon && <Icon aria-hidden="true" />}
                        {m.items.length > 1 && <em>{m.items.length}</em>}
                      </button>
                    );
                  })}
                  {isActive && (
                    <span
                      className="cs-tree__now"
                      style={{ left: NAMES + at(t, now) }}
                      aria-hidden="true"
                    >
                      Now
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="cs-tree__key">
        <span>
          <GitBranch aria-hidden="true" /> Fork
        </span>
        <span>
          <Camera aria-hidden="true" /> Snapshot
        </span>
        <span>
          <i /> Event
        </span>
        <span>
          <em>3</em> Several close together
        </span>
      </p>
      <div className="cs-tree__about" aria-live="polite">
        {line &&
          (renaming ? (
            <RenameForm sim={sim} t={line} onDone={() => setRenaming(false)} />
          ) : (
            <>
              <p>
                <Letter id={line.id} /> <BranchTitle t={line} />
                <RenameButton t={line} onClick={() => setRenaming(true)} />
              </p>
              <p>
                {line.parent
                  ? `Left ${titleOf(sim.timelineById(line.parent)!)} on ${dayAndTime(line.from)}, ${longDate(line.from)}. `
                  : `The original, from Day ${dayOf(START)}. `}
                It has {line.log.length - inherited(world, line)} events of its own and has been
                lived up to {dayAndTime(line.head)}.
              </p>
              <div className="cs-row">
                <button
                  type="button"
                  className="cs-btn"
                  disabled={line.id === active}
                  onClick={() => onSwitch(line.id)}
                >
                  {line.id === active ? 'Shown now' : `Switch to ${line.id}`}
                </button>
                {line.parent && (
                  <button
                    type="button"
                    className="cs-btn"
                    onClick={() => onVisit(line.id, line.from)}
                  >
                    <RotateCcw aria-hidden="true" /> Visit its beginning
                  </button>
                )}
                <button
                  type="button"
                  className="cs-btn"
                  onClick={() => onVisit(line.id, line.head)}
                >
                  Visit its latest moment
                </button>
              </div>
            </>
          ))}
        {shown && !line && <Details sim={sim} chosen={shown} onVisit={onVisit} />}
      </div>
    </div>
  );
}
