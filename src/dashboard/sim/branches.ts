/**
 * The family of timelines: names, forks, ancestry and who an event belongs to. Reading only; nothing
 * here moves a clock or changes a timeline.
 */
import type { CityEvent } from './engine';
import type { Snapshot, Timeline, TimelineId, World } from './simulation';

/** One letter each, in the order they were made. A letter is never given out twice in a city. */
export const TIMELINE_IDS: ReadonlyArray<TimelineId> = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
export const NAME_LIMIT = 48;

/** Spaces tidied and cut to length; nothing left means no name. */
export const tidyTitle = (name = '') =>
  name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT).trim() || undefined;

export const timelineOf = (world: World, id: TimelineId) =>
  world.timelines.find((t) => t.id === id)!;
/** Such as “B: Higher pay”, or “Timeline B” without a name. */
export const titleOf = (t: Pick<Timeline, 'id' | 'name'>) =>
  t.name ? `${t.id}: ${t.name}` : `Timeline ${t.id}`;

/** From the original down to this timeline. */
export function lineage(world: World, id: TimelineId): Timeline[] {
  const line: Timeline[] = [];
  for (let t: Timeline | undefined = timelineOf(world, id); t;) {
    line.unshift(t);
    const { parent }: Timeline = t;
    t = parent ? timelineOf(world, parent) : undefined;
  }
  return line;
}

const sameEvent = (a: CityEvent, b?: CityEvent) =>
  a === b || (!!b && a.minute === b.minute && a.text === b.text && a.tx?.id === b.tx?.id);

/** Timelines saved before forks were written down: found once by reading both logs. */
const derived = new WeakMap<Timeline, number>();

/** How many of a timeline's first events it has from its parent. */
export function inherited(world: World, t: Timeline): number {
  if (!t.parent) return 0;
  if (t.fork) return t.fork.events;
  let n = derived.get(t);
  if (n === undefined) {
    const { log } = timelineOf(world, t.parent);
    n = 0;
    while (n < t.log.length && t.log[n].minute <= t.from && sameEvent(t.log[n], log[n])) n++;
    derived.set(t, n);
  }
  return n;
}

/** The timeline in which an event happened, given its place in the log of one that has it. */
export function ownerOf(world: World, id: TimelineId, event: number): TimelineId {
  let t = timelineOf(world, id);
  while (t.parent && event < inherited(world, t)) t = timelineOf(world, t.parent);
  return t.id;
}
/** A reference that is the same in every timeline that shares the event, such as B#805. */
export const refOf = (world: World, id: TimelineId, event: number) =>
  `${ownerOf(world, id, event)}#${event + 1}`;

export type Common = {
  /** The timeline both come from. It can be one of the two. */
  id: TimelineId;
  /** Until when, and for how many events, their history is one and the same. */
  minute: number;
  events: number;
  /** The branch on each side that left the common timeline; null for the common timeline itself. */
  forks: [Timeline | null, Timeline | null];
};

/** Where two timelines last had the same history. */
export function commonOf(world: World, a: TimelineId, b: TimelineId): Common {
  const [p, q] = [lineage(world, a), lineage(world, b)];
  let i = 0;
  while (p[i + 1] && p[i + 1] === q[i + 1]) i++;
  const forks: Common['forks'] = [p[i + 1] ?? null, q[i + 1] ?? null];
  const left = forks.filter((t) => t !== null);
  return {
    id: p[i].id,
    minute: left.length ? Math.min(...left.map((t) => t.from)) : p[i].head,
    events: left.length ? Math.min(...left.map((t) => inherited(world, t))) : p[i].log.length,
    forks,
  };
}

export type Row = { t: Timeline; depth: number };
/**
 * Every timeline under its parent. Branches that left later come first, so that no line of the tree
 * has to cross another.
 */
export function treeRows(world: World): Row[] {
  const rows: Row[] = [];
  const add = (t: Timeline, depth: number) => {
    rows.push({ t, depth });
    world.timelines
      .filter((c) => c.parent === t.id)
      .sort((a, b) => b.from - a.from || b.id.localeCompare(a.id))
      .forEach((c) => add(c, depth + 1));
  };
  world.timelines.filter((t) => !t.parent).forEach((t) => add(t, 0));
  return rows;
}

/** Moments someone chose to keep. The first one of a branch is its fork, not a saved moment. */
export const namedSnapshots = (t: Timeline): Snapshot[] =>
  t.snapshots.filter(
    (s) => s.label && !/^Branch from /.test(s.label) && s.label !== 'A new beginning'
  );

/** A snapshot was taken before something else was changed in the same minute. */
export const isMidMinute = (t: Timeline, s: Snapshot) => {
  const next = t.commands[s.state.applied];
  return !!next && next.minute <= s.minute;
};
