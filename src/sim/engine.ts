/**
 * Deterministic, rule-based demo simulation. Every figure on the page is
 * derived from the same ten residents through these functions: no randomness,
 * no AI, no network.
 */
import { DECISIONS, type DecisionId } from '../data/decisions';
import { RESIDENTS, residentById, type Resident, type ResidentId } from '../data/residents';

export const LAST_DAY = 30;
export const DECISION_DAY = 5;
export const SNAPSHOTS = [
  { day: 1, label: 'A new beginning' },
  { day: 5, label: 'A city decision' },
  { day: 10, label: 'New opportunities' },
  { day: 20, label: 'Social changes' },
  { day: 30, label: 'A different future' },
] as const;

/** Share of a gradual change that has arrived by a given day. */
const progress = (day: number) =>
  day >= 30 ? 1 : day >= 20 ? 0.75 : day >= 10 ? 0.5 : day >= 5 ? 0.15 : 0;

export type ResidentState = Resident & { changed: boolean };

export function residentState(
  id: ResidentId,
  decision: DecisionId | null,
  day = LAST_DAY
): ResidentState {
  const r = residentById(id);
  if (!decision || day < DECISION_DAY) return { ...r, changed: false };
  const e = DECISIONS[decision].effects[id];
  const p = progress(day);
  const arrived = day >= e.day;
  return {
    ...r,
    changed: arrived,
    income: r.income + Math.round((e.income ?? 0) * p),
    savings: r.savings + Math.round((e.savings ?? 0) * p),
    happiness: Math.min(100, r.happiness + Math.round(e.happiness * p)),
    energy: Math.max(0, Math.min(100, r.energy + Math.round((e.energy ?? 0) * p))),
    employed: arrived && e.employed ? true : r.employed,
    education: arrived && e.education ? true : r.education,
    healthcare:
      decision === 'hospital' && day >= 20 ? true : arrived && e.healthcare ? true : r.healthcare,
    visits: r.visits + (arrived ? (e.visits ?? 0) : 0),
    activity: arrived ? e.activity : r.activity,
    mood: arrived ? e.mood : r.mood,
    memory: arrived ? e.outcome : r.memory,
  };
}

export type CityStats = {
  employment: number;
  income: number;
  happiness: number;
  education: number;
  healthcare: number;
  business: number;
};

export function cityStats(decision: DecisionId | null, day = LAST_DAY): CityStats {
  const all = RESIDENTS.map((r) => residentState(r.id, decision, day));
  const n = all.length;
  const sum = (f: (r: ResidentState) => number) => all.reduce((t, r) => t + f(r), 0);
  return {
    employment: (sum((r) => +r.employed) / n) * 100,
    income: sum((r) => r.income) / n,
    happiness: sum((r) => r.happiness) / n,
    education: (sum((r) => +r.education) / n) * 100,
    healthcare: (sum((r) => +r.healthcare) / n) * 100,
    business: sum((r) => r.visits),
  };
}

export type CityEvent = { id: string; day: number; text: string; who?: ResidentId };

const BASE_EVENTS: CityEvent[] = [
  { id: 'b1', day: 1, text: 'Ten residents begin a new month in Chronoville.' },
  { id: 'b2', day: 1, text: 'Kabir opens the grocery store at sunrise.', who: 'kabir' },
  { id: 'b3', day: 3, text: 'Riya starts a mural on Garden Street.', who: 'riya' },
];

/** Every event up to `day`, oldest first. */
export function cityEvents(decision: DecisionId | null, day = LAST_DAY): CityEvent[] {
  const events = BASE_EVENTS.filter((e) => e.day <= day);
  if (!decision) return events;
  const d = DECISIONS[decision];
  if (day >= DECISION_DAY)
    events.push({
      id: `${decision}-start`,
      day: DECISION_DAY,
      text: `City decision: ${d.building} is approved. ${d.summary}`,
    });
  for (const r of RESIDENTS) {
    const e = d.effects[r.id];
    if (day >= e.day)
      events.push({
        id: `${decision}-${r.id}`,
        day: e.day,
        text: `${r.name}: ${e.outcome}`,
        who: r.id,
      });
  }
  return events.sort((a, b) => a.day - b.day);
}

export const residentHistory = (id: ResidentId, decision: DecisionId) => {
  const r = residentById(id);
  const e = DECISIONS[decision].effects[id];
  return [
    { day: 1, text: r.activity },
    { day: DECISION_DAY, text: `Heard the news about ${DECISIONS[decision].building}.` },
    { day: e.day, text: e.outcome },
    ...(e.day < LAST_DAY
      ? [{ day: LAST_DAY, text: `${e.activity}. Mood: ${e.mood.toLowerCase()}.` }]
      : []),
  ];
};
