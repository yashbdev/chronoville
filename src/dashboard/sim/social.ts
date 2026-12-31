/**
 * How residents stand with each other, and what a conversation changes. Scores
 * move only through these rules: a model writes the words of a conversation,
 * never its tone or its effect.
 */
import { numberOf as order, personById, type PersonId } from '../../data/people';
import type { Verdict } from './actions';
import { DAY, dayOf, minuteOfDay, noise } from './calendar';
import type { Agent, CityState } from './engine';

export type Tie = {
  friendship: number;
  trust: number;
  familiarity: number;
  conflict: number;
  count: number;
  last: number | null;
  /** Things they have done together, newest first. */
  shared: { minute: number; text: string }[];
};
export type Stage =
  'Stranger' | 'Acquaintance' | 'Friend' | 'Close Friend' | 'Best Friend' | 'Rival';

export const TOPICS = ['career', 'money', 'goals', 'lunch', 'friendship', 'city'] as const;
export type Topic = (typeof TOPICS)[number];
export const TOPIC_LABEL: Record<Topic, string> = {
  career: 'Career opportunities',
  money: 'Money worries',
  goals: 'Personal goals',
  lunch: 'A lunch break',
  friendship: 'Catching up',
  city: 'News about the city',
};
export type Tone = 'positive' | 'neutral' | 'negative';

export type Talk = {
  id: string;
  with: [PersonId, PersonId];
  topic: Topic;
  tone: Tone;
  lines: { who: PersonId; text: string }[];
  /** assisted: a model decided or read, and written words say it. */
  source: 'ai' | 'assisted' | 'rules';
  /** Set when this answers a visitor's request. */
  task?: { id: string; verdict: Verdict };
};

/** Minutes two people stand talking. */
export const TALK_MINUTES = 12;
export const pairKey = (a: PersonId, b: PersonId) => (a < b ? `${a}:${b}` : `${b}:${a}`);
const clamp = (n: number) => Math.max(0, Math.min(100, n));
export const knows = (a: PersonId, b: PersonId) =>
  personById(a).relationships.some(([o]) => o === b) ||
  personById(b).relationships.some(([o]) => o === a);

/** The tie between two people, or what it starts as. Reading never stores anything. */
export function tieOf(state: CityState, a: PersonId, b: PersonId): Tie {
  const stored = state.ties[pairKey(a, b)];
  if (stored) return stored;
  if (!knows(a, b))
    return {
      friendship: 30,
      trust: 30,
      familiarity: 0,
      conflict: 0,
      count: 0,
      last: null,
      shared: [],
    };
  const [p, q] = order(a) < order(b) ? [a, b] : [b, a];
  const warmth = noise(state.seed, order(p), order(q));
  return {
    friendship: 45 + Math.round(warmth * 20),
    trust: 45 + Math.round(noise(state.seed, order(q), order(p), 3) * 20),
    familiarity: 35 + Math.round(warmth * 15),
    conflict: 0,
    count: 0,
    last: null,
    shared: [],
  };
}

export function stageOf(t: Tie): Stage {
  if (t.conflict >= 45 && t.friendship < 48) return 'Rival';
  if (t.familiarity < 8) return 'Stranger';
  if (t.friendship >= 85 && t.trust >= 75 && t.familiarity >= 70) return 'Best Friend';
  if (t.friendship >= 70 && t.trust >= 60) return 'Close Friend';
  if (t.friendship >= 52 && t.familiarity >= 30) return 'Friend';
  return 'Acquaintance';
}

/** How a tie is drawn: the colour of the line between two people. */
export function mood(t: Tie): 'strong' | 'positive' | 'neutral' | 'tension' | 'rivalry' {
  if (stageOf(t) === 'Rival') return 'rivalry';
  if (t.conflict >= 25) return 'tension';
  if (t.friendship >= 70) return 'strong';
  return t.friendship >= 52 ? 'positive' : 'neutral';
}

export type Change = { friendship: number; trust: number; familiarity: number; conflict: number };

export function changeFor(tone: Tone, topic: Topic): Change {
  if (tone === 'negative') return { friendship: -5, trust: -5, familiarity: 3, conflict: 14 };
  if (tone === 'neutral') return { friendship: 1, trust: 0, familiarity: 4, conflict: -2 };
  // Being trusted with worries or hopes counts for more than small talk.
  const open = topic === 'money' || topic === 'goals';
  return { friendship: 4, trust: open ? 4 : 2, familiarity: 5, conflict: -5 };
}

/** Changes a tie in place, creating it if this is its first mark. */
export function move(state: CityState, a: PersonId, b: PersonId, by: Partial<Change>) {
  const tie = (state.ties[pairKey(a, b)] ??= structuredClone(tieOf(state, a, b)));
  tie.friendship = clamp(tie.friendship + (by.friendship ?? 0));
  tie.trust = clamp(tie.trust + (by.trust ?? 0));
  tie.familiarity = clamp(tie.familiarity + (by.familiarity ?? 0));
  tie.conflict = clamp(tie.conflict + (by.conflict ?? 0));
  return tie;
}

export function share(tie: Tie, minute: number, text: string) {
  tie.shared = [{ minute, text }, ...tie.shared].slice(0, 6);
}

/** The other person someone trusts most, if anyone has earned it. */
export function confidant(state: CityState, id: PersonId) {
  let best: { id: PersonId; tie: Tie } | null = null;
  for (const r of state.agents) {
    if (r.id === id) continue;
    const tie = tieOf(state, id, r.id);
    if (tie.trust >= 55 && tie.conflict < 25 && (!best || tie.trust > best.tie.trust))
      best = { id: r.id, tie };
  }
  return best;
}

/* ------------------------------ Who talks when ----------------------------- */

/** Conversations the town starts in a day. */
export const TALKS_PER_DAY = 3;
/** Quiet time between two conversations, for one person, and for one pair. */
const TOWN_GAP = 150;
const PERSON_GAP = 240;
const PAIR_GAP = DAY;
/** Routine blocks begin around these minutes; a talk just before would be cut off. */
const CHANGES = [420, 540, 750, 900, 1110, 1320];

export const free = (a: Agent, minute: number) =>
  a.kind !== 'sleep' && !a.path && !a.detour && !a.task && !(a.talk && minute < a.talk.until);

export const together = (a: Agent, b: Agent) => a.place === b.place && a.inside === b.inside;

function topicFor(state: CityState, a: Agent, b: Agent, roll: number): Topic {
  const news = a.memories.some((m) => m.category === 'city' && state.minute - m.minute < DAY);
  if (news) return 'city';
  const options: Topic[] = ['goals', 'career'];
  if (a.savings < personById(a.id).income * 0.6 || !a.employed) options.push('money', 'money');
  if (a.kind === 'meal') options.push('lunch', 'lunch');
  if (tieOf(state, a.id, b.id).friendship >= 60) options.push('friendship');
  return options[Math.floor(roll * options.length)];
}

/** Disagreements come from old friction and low spirits, and a little bad luck. */
function toneFor(state: CityState, a: Agent, b: Agent, roll: number): Tone {
  const tie = tieOf(state, a.id, b.id);
  const low = (a.happiness < 50 || a.energy < 30 ? 0.12 : 0) + (b.happiness < 50 ? 0.12 : 0);
  const negative = 0.08 + tie.conflict / 160 + low;
  if (roll < negative) return 'negative';
  return roll > 0.78 ? 'neutral' : 'positive';
}

export type Opening = { a: PersonId; b: PersonId; topic: Topic; tone: Tone };

/** The conversation the town is ready for now, if any. Repeatable for a given state. */
export function openingFor(state: CityState, limit = TALKS_PER_DAY): Opening | null {
  const day = dayOf(state.minute);
  const m = minuteOfDay(state.minute);
  if (m < 450 || m > 1290) return null;
  if (CHANGES.some((c) => m > c - 30 && m < c + 14)) return null;
  if (state.social.day === day && state.social.count >= limit) return null;
  if (state.minute - state.social.last < TOWN_GAP) return null;
  const open = state.agents.filter(
    (a) => free(a, state.minute) && state.minute - (a.talkedAt ?? -DAY) >= PERSON_GAP
  );
  let best: { a: Agent; b: Agent; score: number } | null = null;
  for (const a of open)
    for (const b of open) {
      if (order(a.id) >= order(b.id) || !together(a, b)) continue;
      const tie = tieOf(state, a.id, b.id);
      if (tie.last !== null && state.minute - tie.last < PAIR_GAP) continue;
      const score =
        (knows(a.id, b.id) ? 2 : 0) +
        // Where the city can see them.
        (a.inside ? 0 : 1.5) +
        noise(state.seed, day, order(a.id), order(b.id), 71) * 2;
      if (!best || score > best.score) best = { a, b, score };
    }
  if (!best) return null;
  const roll = (salt: number) =>
    noise(state.seed, state.minute, order(best.a.id), order(best.b.id), salt);
  // Whoever has more on their mind starts.
  const [a, b] = roll(5) < 0.5 ? [best.a, best.b] : [best.b, best.a];
  return {
    a: a.id,
    b: b.id,
    topic: topicFor(state, a, b, roll(11)),
    tone: toneFor(state, a, b, roll(23)),
  };
}
