/**
 * What each resident remembers. Memories sit inside the simulation state, so
 * snapshots, rewinding and branches carry them without any extra bookkeeping.
 */
import type { PersonId } from '../../data/people';
import { DAY } from './calendar';
import type { Emotion } from './choices';

export const CATEGORIES = [
  'conversation',
  'finance',
  'career',
  'friendship',
  'conflict',
  'achievement',
  'personal',
  'city',
] as const;
export type Category = (typeof CATEGORIES)[number];

export type Memory = {
  minute: number;
  text: string;
  /** `resident-minute-number`, unique within a timeline. */
  id: string;
  category: Category;
  /** 1 passing, 5 life-changing. */
  importance: number;
  related: PersonId[];
  emotion: Emotion;
  /** Position in the timeline's event log, when an event caused it. */
  source: number | null;
};

export const MEMORY_LIMIT = 32;

type Holder = { id: PersonId; memories: Memory[] };
type Note = {
  category: Category;
  importance: number;
  related?: PersonId[];
  emotion?: Emotion;
  source?: number | null;
};

export function remember(
  a: Holder,
  minute: number,
  text: string,
  { category, importance, related = [], emotion = 'calm', source = null }: Note,
  seq: number
) {
  a.memories.unshift({
    minute,
    text,
    id: `${a.id}-${minute}-${seq}`,
    category,
    importance,
    related,
    emotion,
    source,
  });
  if (a.memories.length <= MEMORY_LIMIT) return;
  // Forget the least important of the older half; among equals, the oldest.
  let drop = a.memories.length - 1;
  for (let i = drop; i >= MEMORY_LIMIT / 2; i--)
    if (a.memories[i].importance < a.memories[drop].importance) drop = i;
  a.memories.splice(drop, 1);
}

/** The memories worth bringing to mind now: important, recent, or about these people. */
export function recall(a: Holder, minute: number, about: PersonId[] = [], limit = 6) {
  const weight = (m: Memory) =>
    m.importance * 4 +
    12 / (1 + (minute - m.minute) / DAY) +
    (m.related.some((id) => about.includes(id)) ? 10 : 0);
  return a.memories
    .filter((m) => m.minute <= minute)
    .sort((x, y) => weight(y) - weight(x) || y.minute - x.minute)
    .slice(0, limit)
    .sort((x, y) => y.minute - x.minute);
}
