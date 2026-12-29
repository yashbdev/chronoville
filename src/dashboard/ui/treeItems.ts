import { inherited, namedSnapshots, refOf, titleOf } from '../sim/branches';
import { markersOf, type Simulation, type Snapshot, type Timeline } from '../sim/simulation';

export type Item =
  | { kind: 'fork'; minute: number; text: string; child: Timeline }
  | { kind: 'snapshot'; minute: number; text: string; snapshot: Snapshot }
  | { kind: 'event'; minute: number; text: string; ref: string };

/** What happened in one timeline itself; its shared past stands under its parent. */
export function itemsOf(sim: Simulation, t: Timeline): Item[] {
  const { world } = sim;
  const first = inherited(world, t);
  return [
    ...world.timelines
      .filter((c) => c.parent === t.id)
      .map((child): Item => ({
        kind: 'fork',
        minute: child.from,
        text: `${titleOf(child)} left ${titleOf(t)} here`,
        child,
      })),
    ...namedSnapshots(t)
      .filter((s) => !t.parent || s.minute >= t.from)
      .map((snapshot): Item => ({
        kind: 'snapshot',
        minute: snapshot.minute,
        text: snapshot.label!,
        snapshot,
      })),
    ...markersOf(t)
      .map((e) => ({ e, n: t.log.indexOf(e) }))
      .filter(({ n }) => n >= first)
      .map(({ e, n }): Item => ({
        kind: 'event',
        minute: e.minute,
        text: e.text,
        ref: refOf(world, t.id, n),
      })),
  ].sort((a, b) => a.minute - b.minute);
}
