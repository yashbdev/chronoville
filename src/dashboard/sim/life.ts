/**
 * The residents' own lives: each morning they make plans, and then keep them, move them or call them
 * off as their day allows. Friendship and romance start here too. Everything is repeatable from the
 * seed, costs no model request, and begins only from the timeline's `life` era, so that nothing a
 * saved city has already lived is told differently.
 */
import { personById, type PersonId, numberOf } from '../../data/people';
import { PROFILES } from '../../data/profiles';
import { coupleOf, courted, feel, outcome, partnerOf, refusedSince, romantic } from './bonds';
import { clock, DAY, dayOf, minuteOfDay, noise, weatherAt } from './calendar';
import { agentOf, blockFor, buy, homeOf, type Agent, type CityState, type Tell } from './engine';
import { placeName } from './growth';
import { remember } from './memory';
import { isOpenAir, type PlaceId } from './places';
import { dearer } from './policies';
import { move, share, stageOf, tieOf } from './social';
import { again, taskById, taskOf } from './tasks';

export type PlanKind =
  | 'pastime'
  | 'coffee'
  | 'date'
  | 'befriend'
  | 'propose'
  | 'reconcile'
  | 'breakup'
  /** An appointment a visitor's request made. */
  | 'meeting'
  /** Going back to something a visitor's request left open. */
  | 'followup';
export type PlanStatus = 'planned' | 'going' | 'there' | 'done' | 'cancelled';
export type Plan = {
  id: string;
  kind: PlanKind;
  who: PersonId;
  with?: PersonId;
  place?: PlaceId;
  at: number;
  made: number;
  status: PlanStatus;
  /** How many times it has been put back. */
  moved: number;
  /** Why it was moved or called off, in their own words. */
  note?: string;
  until?: number;
  /** The request a follow-up goes back to. */
  task?: string;
};

/** Times of day that are usually free. */
const LUNCH = 12 * 60 + 45;
const EVENING = 18 * 60 + 50;
const PLANNING = 7 * 60 + 30;
/** Finished plans are kept only for a while: every saved moment carries the list. */
const KEPT = 20;
const PLANS_PER_DAY = 7;
/** How late someone may be before a plan is put back. */
const GRACE = 45;

const name = (id: PersonId) => personById(id).name;
export const isOpenPlan = (p: Plan) => p.status !== 'done' && p.status !== 'cancelled';
export const plansOf = (state: CityState, id: PersonId) =>
  (state.plans ?? []).filter((p) => p.who === id || p.with === id);

/** What the plan is, as the one who made it would say it. */
export function planText(state: CityState, p: Plan, me: PersonId = p.who) {
  const other = p.with && name(p.with === me ? p.who : p.with);
  const at = p.place ? ` at ${placeName(state, p.place)}` : '';
  switch (p.kind) {
    case 'pastime':
      return `${PROFILES[p.who].pastime[1]}${at}`;
    case 'coffee':
      return `meeting ${other}${at}`;
    case 'date':
      return `a date with ${other}${at}`;
    case 'befriend':
      return `getting to know ${other} better${at}`;
    case 'propose':
      return `telling ${other} how I feel${at}`;
    case 'reconcile':
      return `making things right with ${other}${at}`;
    case 'breakup':
      return `an honest talk with ${other}${at}`;
    case 'meeting':
      return `meeting ${other}${at}`;
    case 'followup':
      return `going back to ${other} about what we left open`;
  }
}

const note = (state: CityState, a: Agent, text: string, related: PersonId[], importance = 2) =>
  remember(
    a,
    state.minute,
    text,
    { category: 'personal', importance, related, emotion: 'calm', source: state.told },
    state.seq++
  );

function add(state: CityState, plan: Omit<Plan, 'id' | 'made' | 'status' | 'moved'>) {
  const all = [
    ...(state.plans ?? []),
    { ...plan, id: `plan-${state.seq++}`, made: state.minute, status: 'planned', moved: 0 } as Plan,
  ];
  const closed = all.filter((p) => !isOpenPlan(p));
  const drop = new Set(closed.slice(0, Math.max(0, closed.length - KEPT)));
  state.plans = all.filter((p) => !drop.has(p));
}

/** Whether someone's routine leaves them free at a time of today. */
function freeAt(state: CityState, a: Agent, at: number) {
  const slot = at >= EVENING - 30 ? 4 : at >= 15 * 60 ? 3 : at >= 12 * 60 ? 2 : 1;
  const { kind } = blockFor(state, a, dayOf(state.minute) * 10 + slot);
  return kind === 'leisure' || kind === 'meal' || kind === 'rest';
}

/** The next usually-free time after now, at which both are free. */
export function nextFree(state: CityState, ids: PersonId[], after = state.minute) {
  for (let day = dayOf(after); day <= dayOf(after) + 1; day++)
    for (const time of [LUNCH, EVENING]) {
      const at = (day - 1) * DAY + time;
      if (at <= after + 30) continue;
      if (day !== dayOf(state.minute)) return at;
      if (ids.every((id) => freeAt(state, agentOf(state, id), time))) return at;
    }
  return (dayOf(after) - 1) * DAY + DAY + LUNCH;
}

/** Somewhere two people can sit, within what both can afford. */
const meetingPlace = (state: CityState, ids: PersonId[]): PlaceId =>
  ids.every((id) => agentOf(state, id).savings >= 2000) ? 'cafe' : 'garden';

/* -------------------------------- Planning -------------------------------- */

function makePlans(state: CityState, tell: Tell) {
  const day = dayOf(state.minute);
  const today = (day - 1) * DAY;
  const taken = new Set<PersonId>(
    (state.plans ?? [])
      .filter((p) => isOpenPlan(p) && dayOf(p.at) === day)
      .flatMap((p) => (p.with ? [p.who, p.with] : [p.who]))
  );
  let made = 0;
  let moves = 0;
  const roll = (a: PersonId, salt: number, b?: PersonId) =>
    noise(state.seed, day, numberOf(a), salt, b ? numberOf(b) : 0);
  const open = (a: PersonId, b: PersonId | undefined, time: number) =>
    [a, b].every((id) => !id || (!taken.has(id) && freeAt(state, agentOf(state, id), time)));
  const plan = (kind: PlanKind, who: PersonId, other: PersonId | undefined, place?: PlaceId) => {
    if (made >= PLANS_PER_DAY) return false;
    const first = roll(who, 317) < 0.4 ? LUNCH : EVENING;
    const time = [first, first === LUNCH ? EVENING : LUNCH].find((t) => open(who, other, t));
    if (time === undefined) return false;
    const where = place ?? meetingPlace(state, [who, other!]);
    add(state, { kind, who, with: other, place: where, at: today + time });
    taken.add(who);
    if (other) taken.add(other);
    made++;
    return true;
  };

  // Each morning someone else goes first, so that nobody always has the pick of the day.
  const ids = state.agents.map((a) => a.id);
  const order = ids.map((_, i) => ids[(i + day * 3) % ids.length]);

  // Matters of the heart come first, and only one of the weightier ones a day.
  for (const who of order) {
    if (moves || taken.has(who)) continue;
    const partner = partnerOf(state, who);
    for (const other of order) {
      if (other === who || taken.has(other)) continue;
      const tie = tieOf(state, who, other);
      if (partner === other) {
        const since = state.minute - coupleOf(state, who)!.since;
        if ((tie.conflict >= 35 || tie.friendship < 50) && since > 3 * DAY) {
          moves += plan('breakup', who, other) ? 1 : 0;
          break;
        }
        if (roll(who, 331) < 0.3 && plan('date', who, other)) break;
      }
      if (tie.conflict >= 12 && stageOf(tie) !== 'Rival' && roll(who, 337, other) < 0.3) {
        if (!refusedSince(state, 'reconcile', who, other) && plan('reconcile', who, other)) {
          moves++;
          break;
        }
      }
      if (
        !partner &&
        !partnerOf(state, other) &&
        romantic(state, who, other) &&
        courted(state, who, other) &&
        roll(who, 347, other) < 0.12 &&
        plan('propose', who, other)
      ) {
        moves++;
        break;
      }
    }
  }
  // Then friends, and then the things each of them likes doing.
  for (const who of order) {
    if (taken.has(who)) continue;
    const a = agentOf(state, who);
    if (a.energy < 25) continue;
    const friends = order.filter((o) => {
      if (o === who || taken.has(o)) return false;
      const t = tieOf(state, who, o);
      return t.familiarity >= 30 && t.friendship >= 50 && t.conflict < 15;
    });
    if (friends.length && roll(who, 353) < 0.3) {
      const friend = friends[Math.floor(roll(who, 359) * friends.length)];
      const tie = tieOf(state, who, friend);
      const befriend =
        stageOf(tie) === 'Acquaintance' &&
        !refusedSince(state, 'befriend', who, friend) &&
        !tie.shared.some((s) => s.text === 'Decided to be friends');
      if (plan(befriend ? 'befriend' : 'coffee', who, friend)) continue;
    }
    if (roll(who, 367) < 0.35) {
      const [haunt] = PROFILES[who].pastime;
      const place: PlaceId = haunt === 'home' ? homeOf(state, who) : haunt;
      plan('pastime', who, undefined, place);
    }
  }
  const mine = (state.plans ?? []).filter((p) => p.made === state.minute);
  if (mine.length)
    tell({
      kind: 'social',
      text: `New plans in town: ${mine
        .slice(0, 3)
        .map(
          (p) =>
            `${name(p.who)} (${p.kind === 'pastime' ? PROFILES[p.who].pastime[1] : p.with ? `with ${name(p.with)}` : p.kind})`
        )
        .join(', ')}${mine.length > 3 ? ` and ${mine.length - 3} more` : ''}.`,
      who: mine[0].who,
    });
}

/* --------------------------------- Keeping -------------------------------- */

/** Why someone cannot go right now, in their own words. */
function busy(a: Agent) {
  if (a.task) return 'a visitor had asked me to do something';
  if (a.kind === 'work') return 'I was still at work';
  if (a.kind === 'study') return 'I was still studying';
  if (a.kind === 'sleep') return 'I was asleep';
  if (a.resting || a.energy < 18) return 'I was worn out';
  if (a.talk || a.detour) return 'I was caught up with something else';
  return null;
}

const people = (state: CityState, p: Plan) =>
  (p.with ? [p.who, p.with] : [p.who]).map((id) => agentOf(state, id));

const detourText = (state: CityState, p: Plan, a: Agent) => {
  const text = planText(state, p, a.id);
  return text[0].toUpperCase() + text.slice(1);
};

/** Lets those in a plan get back to their day. */
function release(state: CityState, p: Plan) {
  for (const a of people(state, p)) {
    if (a.detour?.plan === p.id) {
      a.detour = null;
      a.slot = -1;
    }
    if (a.talk?.id === p.id) a.talk = null;
  }
}

export function cancelPlan(state: CityState, p: Plan, why: string, tell: Tell) {
  release(state, p);
  p.status = 'cancelled';
  p.note = why;
  const [a, b] = people(state, p);
  const what = planText(state, p);
  note(state, a, `I called off ${what}: ${why}.`, p.with ? [p.with] : []);
  if (b) {
    note(state, b, `${a.id === p.who ? name(a.id) : ''} called off meeting me: ${why}.`, [a.id]);
    if (p.kind !== 'followup') feel(state, b, 'disappointed', -2);
  }
  tell({ kind: 'social', text: `${name(p.who)} called off ${what}: ${why}.`, who: p.who });
}

/** Puts a plan back once; a second time it is called off. */
function putBack(state: CityState, p: Plan, why: string, tell: Tell) {
  if (p.moved >= 1) return cancelPlan(state, p, why, tell);
  release(state, p);
  p.moved++;
  p.status = 'planned';
  p.at = nextFree(
    state,
    people(state, p).map((a) => a.id)
  );
  p.note = why;
  const when = `${clock(p.at)}${dayOf(p.at) > dayOf(state.minute) ? ` on Day ${dayOf(p.at)}` : ''}`;
  for (const a of people(state, p))
    note(
      state,
      a,
      `${planText(state, p, a.id)} moved to ${when}, because ${a.id === p.who ? why : `${name(p.who)} or I could not make it`}.`,
      p.with ? [a.id === p.who ? p.with : p.who] : []
    );
  tell({
    kind: 'social',
    text: `${name(p.who)} moved ${planText(state, p)} to ${when}.`,
    who: p.who,
  });
}

/** What is said when two people meet for a matter of the heart, and what it changes. */
function settle(state: CityState, p: Plan, tell: Tell) {
  const a = agentOf(state, p.who);
  const b = agentOf(state, p.with!);
  const day = dayOf(state.minute);
  const tie = tieOf(state, b.id, a.id);
  const roll = noise(state.seed, day, numberOf(b.id), numberOf(a.id), 373);
  const action = p.kind as 'befriend' | 'propose' | 'reconcile' | 'breakup';
  const verdict =
    action === 'propose'
      ? !partnerOf(state, b.id) && roll < 0.55 && b.happiness >= 50
        ? 'accept'
        : roll < 0.85
          ? 'postpone'
          : 'decline'
      : action === 'breakup'
        ? 'accept'
        : action === 'reconcile'
          ? tie.conflict > 55 || roll > 0.8
            ? 'decline'
            : 'accept'
          : roll < 0.85
            ? 'accept'
            : 'postpone';
  const lines = {
    befriend: [
      'I would like us to be friends.',
      { accept: 'I would like that too.', postpone: 'Let us take our time.' },
    ],
    propose: [
      'I like you. Would you be with me?',
      {
        accept: 'Yes. I would like that very much.',
        postpone: 'I need more time. Can we stay as we are for now?',
        decline: 'You matter to me, but not in that way.',
      },
    ],
    reconcile: [
      'I am sorry for how things went.',
      { accept: 'So am I. Let us start again.', decline: 'I am not ready yet.' },
    ],
    breakup: [
      'I think we should stop seeing each other.',
      { accept: 'I understand. It hurts, but all right.' },
    ],
  }[action] as [string, Partial<Record<string, string>>];
  const answer = lines[1][verdict]!;
  a.say = { text: lines[0], until: state.minute + 6 };
  for (const [who, other, text] of [
    [a, b, lines[0]],
    [b, a, answer],
  ] as const)
    tell({
      kind: 'talk',
      text: `${name(who.id)} to ${name(other.id)}: “${text}”`,
      who: who.id,
      place: a.place,
    });
  outcome(state, { action, who: a.id, to: b.id }, verdict);
  note(state, a, `I told ${name(b.id)}: “${lines[0]}” ${name(b.id)} said: “${answer}”`, [b.id], 4);
  note(state, b, `${name(a.id)} told me: “${lines[0]}” I said: “${answer}”`, [a.id], 4);
}

function arrive(state: CityState, p: Plan, tell: Tell) {
  p.status = 'there';
  p.until = Math.max(state.minute, p.kind === 'meeting' ? p.at : 0) + (p.with ? 30 : 45);
  const [a, b] = people(state, p);
  if (!b) return;
  for (const [x, y] of [
    [a, b],
    [b, a],
  ]) {
    x.talk = { with: y.id, id: p.id, from: state.minute, until: p.until };
    x.talkedAt = state.minute;
    x.activity = `With ${name(y.id)} at ${placeName(state, p.place!)}`;
    if (p.place === 'cafe') buy(state, x, dearer(state, 180), 'cafe', tell);
  }
  if (p.kind === 'coffee' || p.kind === 'date' || p.kind === 'meeting') {
    a.say = { text: `Good to see you, ${name(b.id)}.`, until: state.minute + 6 };
    if (p.kind === 'date') for (const x of [a, b]) feel(state, x, 'affectionate', 4);
  } else settle(state, p, tell);
}

function finish(state: CityState, p: Plan, tell: Tell) {
  const [a, b] = people(state, p);
  if (!b) {
    note(state, a, `Spent time ${PROFILES[a.id].pastime[1]} at ${placeName(state, p.place!)}.`, []);
    a.happiness = Math.min(100, a.happiness + 3);
    tell({
      kind: 'social',
      text: `${name(a.id)} enjoyed some time ${PROFILES[a.id].pastime[1]}.`,
      who: a.id,
      place: a.place,
    });
  } else if (p.kind === 'coffee' || p.kind === 'date' || p.kind === 'meeting') {
    const date = p.kind === 'date';
    const what = date ? 'went on a date' : 'spent time together';
    const tie = move(state, a.id, b.id, {
      friendship: 1.5,
      trust: 1,
      familiarity: 2,
      conflict: -1,
    });
    tie.count += 1;
    tie.last = state.minute;
    share(tie, state.minute, date ? 'Went on a date' : 'Spent time together');
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      note(
        state,
        x,
        `${name(y.id)} and I ${what} at ${placeName(state, p.place!)}.`,
        [y.id],
        date ? 3 : 2
      );
      x.happiness = Math.min(100, x.happiness + 2);
    }
    tell({
      kind: 'social',
      text: `${name(a.id)} and ${name(b.id)} ${what}.`,
      who: a.id,
      place: a.place,
    });
  }
  release(state, p);
  p.status = 'done';
}

function keep(state: CityState, p: Plan, tell: Tell) {
  const [a, b] = people(state, p);
  if (p.kind === 'followup') {
    if (state.minute < p.at) return;
    const task = taskById(state, p.task!);
    if (!task) return void (p.status = 'cancelled');
    if (taskOf(state, p.who) || busy(a) === 'I was asleep') {
      if (state.minute - p.at > 12 * 60) cancelPlan(state, p, 'the moment passed', tell);
      return;
    }
    p.status = 'done';
    again(state, task, state.minute, tell);
    return;
  }
  if (p.status === 'planned') {
    // An appointment is set out for in good time.
    if (state.minute < p.at - (p.kind === 'meeting' ? TRAVEL : 0)) return;
    // Things may have changed since it was planned.
    if (b && p.kind === 'propose' && (partnerOf(state, a.id) || partnerOf(state, b.id)))
      return cancelPlan(state, p, 'things had changed', tell);
    const rain = weatherAt(state.seed, state.minute) === 'rain' && isOpenAir(p.place!);
    const why = rain ? 'it was raining' : (busy(a) ?? (b ? busy(b) : null));
    if (why) {
      // An agreed time is not moved without being asked: it is waited for, then missed.
      if (state.minute - p.at >= GRACE)
        if (p.kind === 'meeting') cancelPlan(state, p, why, tell);
        else putBack(state, p, why, tell);
      return;
    }
    p.status = 'going';
    p.until = state.minute + 90;
    for (const x of [a, b])
      if (x)
        x.detour = {
          place: p.place!,
          until: state.minute + 150,
          text: detourText(state, p, x),
          plan: p.id,
        };
    return;
  }
  const lost = people(state, p).find((x) => x.task || x.detour?.plan !== p.id);
  if (lost) return putBack(state, p, busy(lost) ?? 'something came up', tell);
  if (p.status === 'going') {
    if (people(state, p).every((x) => !x.path && x.place === p.place))
      return arrive(state, p, tell);
    if (state.minute > p.until!) cancelPlan(state, p, 'we missed each other', tell);
    return;
  }
  if (state.minute >= p.until!) finish(state, p, tell);
}

export function advanceLife(state: CityState, tell: Tell) {
  if (minuteOfDay(state.minute) === PLANNING) makePlans(state, tell);
  for (const p of state.plans ?? []) if (isOpenPlan(p)) keep(state, p, tell);
}

const TRAVEL = 40;

/** Puts an agreed meeting in both their diaries. */
export function book(
  state: CityState,
  task: { id: string; who: PersonId; to?: PersonId; place?: PlaceId; due?: number }
) {
  add(state, {
    kind: 'meeting',
    who: task.who,
    with: task.to,
    place: task.place,
    at: task.due!,
    task: task.id,
  });
  return state.plans!.at(-1)!.id;
}

/** Books going back to a request that was put off or left to be discussed. */
export function followUp(state: CityState, task: { id: string; who: PersonId; to?: PersonId }) {
  const at = nextFree(state, [task.who, task.to!]);
  add(state, { kind: 'followup', who: task.who, with: task.to, at, task: task.id });
  return `${clock(at)}${dayOf(at) > dayOf(state.minute) ? ` on Day ${dayOf(at)}` : ''}`;
}
