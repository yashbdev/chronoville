/**
 * Telephone calls: between residents, and between a resident and the visitor. Every call is part of
 * the city's state, so it is saved, rewound, replayed and branched like everything else. Nothing
 * here is a real telephone service. Calls residents decide on for themselves, and the record of
 * calls, begin only from the timeline's `phone` era, so that a saved city's past stays as it was.
 */
import { personById, type PersonId, numberOf } from '../../data/people';
import { features } from '../features';
import { partnerOf } from './bonds';
import { clock, DAY, dayOf, minuteOfDay, noise } from './calendar';
import { agentOf, lives, type Agent, type CityState, type Tell } from './engine';
import { book, isOpenPlan, nextFree } from './life';
import { remember } from './memory';
import { move, share, tieOf } from './social';

export type Party = PersonId | 'you';
export type CallOutcome = 'answered' | 'declined' | 'missed' | 'busy';
export type CallReason =
  /** Asked for by the visitor: one resident ringing or messaging another. */
  | 'order'
  | 'check-in'
  | 'invite'
  | 'partner'
  /** The visitor asked to be rung, or reminded. */
  | 'promised'
  /** A resident ringing the visitor. */
  | 'report'
  | 'news'
  | 'lonely'
  | 'hello'
  /** The visitor ringing a resident. */
  | 'visitor';
export type Call = {
  id: string;
  from: Party;
  to: Party;
  by: 'phone' | 'text';
  /** When it started to ring. */
  minute: number;
  reason: CallReason;
  /** What it was about, in a line. */
  gist: string;
  answered?: number;
  ended?: number;
  /** Unset while it rings. */
  outcome?: CallOutcome;
  /** An invitation accepted by both, and when they are to meet. */
  agreed?: number;
  /** The visitor's request that placed it. */
  task?: string;
};
export type CallOrder =
  | { do: 'dial'; to: PersonId }
  | { do: 'answer' | 'decline' | 'miss'; id: string }
  /** `about` is the last thing the visitor said, worth remembering. */
  | { do: 'end'; id: string; about?: string }
  /** The visitor has written to them: they may ring from now on. */
  | { do: 'knows'; who: PersonId }
  /** “Ring me at six”: `note` is what to remind the visitor of. */
  | { do: 'later'; who: PersonId; at: number; note?: string }
  /** Takes back what was promised: by one resident, or by all of them. */
  | { do: 'drop'; who?: PersonId };

/** A call a resident has promised the visitor. */
export type Callback = {
  id: string;
  who: PersonId;
  at: number;
  made: number;
  note?: string;
  status: 'waiting' | 'rung' | 'dropped';
  /** The call that kept the promise. */
  call?: string;
};
const PROMISES = 30;

/** Minutes a telephone rings before an answer is decided, or before the visitor has missed it. */
export const RING = 2;
export const RING_YOU = 10;
/** Minutes a call between residents lasts, and the longest one with the visitor. */
const CHAT = 8;
const LONGEST = 90;
/** Finished calls are kept only for a while: every saved moment carries the list. */
const KEPT = 60;
const OPENS = 9 * 60;
const SHUTS = 21 * 60;
/** How often anyone thinks of ringing someone, and how many may do so in a day. */
const EVERY = 30;
const CITY_A_DAY = 4;
export const YOU_A_DAY = 2;
const YOU_APART = 5 * 60;

export const phoneEra = (state: CityState) => state.minute >= (state.since?.phone ?? Infinity);
export const isLive = (c: Call) => c.ended === undefined;
export const callById = (state: CityState, id: string) => state.calls?.find((c) => c.id === id);
/** The call someone is on, or that is ringing them or from them. */
export const liveCall = (state: CityState, who: Party) =>
  state.calls?.find((c) => isLive(c) && (c.from === who || c.to === who));

const name = (id: Party) => (id === 'you' ? 'you' : personById(id).name);
const reaches = (who: PersonId) =>
  `${name(who)} ${features.voiceCalling ? 'is ringing you' : 'sent you a message'}.`;
const asleep = (a: Agent) => a.kind === 'sleep' && !a.path;
const working = (a: Agent) => a.kind === 'work' || a.kind === 'study';
/** Free to pick up a telephone of their own accord. */
const atLeisure = (a: Agent) =>
  !a.task &&
  !a.phone &&
  !a.talk &&
  (a.kind === 'leisure' || a.kind === 'meal' || a.kind === 'rest') &&
  !asleep(a);

/** Adds a call to the record and returns it. */
export function logCall(state: CityState, call: Omit<Call, 'id'>): Call {
  const entry = { id: `call-${state.seq++}`, ...call };
  const all = [...(state.calls ?? []), entry];
  const over = all.filter((c) => !isLive(c)).length - KEPT;
  let dropped = 0;
  state.calls = all.filter((c) => isLive(c) || dropped++ >= over);
  return entry;
}

/** Changes one record. Records are shared between saved moments, so none is changed in place. */
export function setCall(state: CityState, id: string, change: Partial<Call>) {
  state.calls = state.calls?.map((c) => (c.id === id ? { ...c, ...change } : c));
}

const note = (state: CityState, a: Agent, text: string, related: PersonId[], importance = 2) =>
  remember(
    a,
    state.minute,
    text,
    { category: 'personal', importance, related, emotion: 'calm', source: state.told },
    state.seq++
  );

function lift(state: CityState, who: PersonId, call: Call, other: Party, ringing: boolean) {
  agentOf(state, who).phone = {
    task: call.id,
    mode: call.by,
    with: other,
    since: state.minute,
    ...(ringing && { ringing }),
  };
}
const putDown = (state: CityState, id: string) => {
  for (const a of state.agents) if (a.phone?.task === id) delete a.phone;
};

function close(state: CityState, call: Call, outcome: CallOutcome) {
  setCall(state, call.id, { ended: state.minute, outcome });
  putDown(state, call.id);
}

/** Whether a friend rung out of the blue picks up, decided by them and their own day. */
function picksUp(state: CityState, b: Agent, from: PersonId): CallOutcome {
  if (asleep(b)) return 'missed';
  if (b.phone || b.talk) return 'busy';
  const tie = tieOf(state, b.id, from);
  if (tie.conflict >= 30 || (working(b) && tie.friendship < 55)) return 'declined';
  return 'answered';
}

/** The time two people settle on, if the one invited agrees. Never without their say. */
function agreesToMeet(state: CityState, caller: Agent, b: Agent) {
  const tie = tieOf(state, b.id, caller.id);
  if (tie.friendship < 45 || tie.conflict >= 12 || b.happiness < 35) return;
  const taken = (state.plans ?? []).some(
    (p) =>
      isOpenPlan(p) &&
      dayOf(p.at) === dayOf(state.minute) &&
      [p.who, p.with].some((id) => id === b.id || id === caller.id)
  );
  if (taken || noise(state.seed, dayOf(state.minute), numberOf(b.id), 419) >= 0.75) return;
  return nextFree(state, [caller.id, b.id]);
}

const whenText = (state: CityState, at: number) =>
  `${clock(at)}${dayOf(at) > dayOf(state.minute) ? ' tomorrow' : ''}`;

/** Both pick up and talk: what was said is remembered by each of them. */
function talkOn(state: CityState, call: Call, tell: Tell) {
  const a = agentOf(state, call.from as PersonId);
  const b = agentOf(state, call.to as PersonId);
  let { gist, agreed } = call;
  if (call.reason === 'invite') {
    agreed = agreesToMeet(state, a, b);
    if (agreed !== undefined) {
      const place = a.savings >= 2000 && b.savings >= 2000 ? 'cafe' : 'garden';
      book(state, { id: call.id, who: a.id, to: b.id, place, due: agreed });
      gist = `Agreed to meet ${whenText(state, agreed)}`;
    } else gist = 'Asked to meet; it will have to be another day';
  }
  setCall(state, call.id, { answered: state.minute, gist, agreed });
  delete b.phone!.ringing;
  note(state, a, `I rang ${name(b.id)}. ${gist}.`, [b.id], 3);
  note(state, b, `${name(a.id)} rang me. ${gist}.`, [a.id], 3);
  tell({
    kind: 'talk',
    text: `${name(a.id)} rang ${name(b.id)}. ${gist}.`,
    who: a.id,
    place: a.place,
  });
}

/**
 * Rings the visitor as promised, once the resident is awake and neither of them is on another call.
 * What was asked for is not held back by the limits on calls nobody asked for.
 */
function keepPromises(state: CityState, tell: Tell) {
  for (const p of state.callbacks ?? []) {
    if (p.status !== 'waiting' || p.at > state.minute || liveCall(state, 'you')) continue;
    const a = state.agents.find((x) => x.id === p.who);
    if (!a || asleep(a) || a.phone || liveCall(state, p.who)) continue;
    const call = logCall(state, {
      from: p.who,
      to: 'you',
      by: 'phone',
      minute: state.minute,
      reason: 'promised',
      gist: p.note ? `A reminder: ${p.note}` : 'You asked me to call',
    });
    lift(state, p.who, call, 'you', false);
    state.callbacks = state.callbacks!.map((x) =>
      x.id === p.id ? { ...x, status: 'rung', call: call.id } : x
    );
    tell({ kind: 'talk', text: reaches(p.who), who: p.who, place: a.place });
    return;
  }
}

/** A call between residents rings, is answered or not, and ends. */
function between(state: CityState, call: Call, tell: Tell) {
  const [from, to] = [call.from as PersonId, call.to as PersonId];
  const a = agentOf(state, from);
  const b = agentOf(state, to);
  if (call.answered === undefined) {
    if (state.minute - call.minute < RING) return;
    const outcome = b.phone?.task === call.id ? picksUp(state, ready(b), from) : 'busy';
    if (outcome !== 'answered') {
      close(state, call, outcome);
      const why = {
        declined: 'did not take the call',
        missed: 'did not pick up',
        busy: 'was busy',
      };
      note(state, a, `I rang ${name(to)}, who ${why[outcome]}.`, [to]);
      return;
    }
    return talkOn(state, call, tell);
  }
  if (state.minute - call.answered < CHAT && a.phone?.task === call.id) return;
  close(state, call, 'answered');
  const tie = move(state, from, to, { friendship: 1, familiarity: 1, conflict: -0.5 });
  tie.last = state.minute;
  share(tie, state.minute, 'Spoke on the phone');
  a.happiness = Math.min(100, a.happiness + 1);
  b.happiness = Math.min(100, b.happiness + 1);
}
/** The one being rung, as they would be without this very call in their hand. */
const ready = (b: Agent): Agent => ({ ...b, phone: undefined });

/** A call with the visitor: it waits for them, and ends by itself if they never do. */
function withYou(state: CityState, call: Call) {
  const who = (call.from === 'you' ? call.to : call.from) as PersonId;
  const a = agentOf(state, who);
  if (call.answered === undefined) {
    if (state.minute - call.minute >= RING_YOU) {
      close(state, call, 'missed');
      note(state, a, 'I tried to ring you, and you did not pick up.', []);
    }
    return;
  }
  if (state.minute - call.answered >= LONGEST || asleep(a) || a.phone?.task !== call.id)
    close(state, call, 'answered');
}

/** At most a few calls a day go on between residents, and nobody makes or takes two. */
function ringFriends(state: CityState) {
  const day = dayOf(state.minute);
  const today = (state.calls ?? []).filter((c) => dayOf(c.minute) === day && c.reason !== 'order');
  const own = today.filter((c) => c.from !== 'you' && c.to !== 'you');
  if (own.length >= CITY_A_DAY) return;
  const busyToday = new Set<Party>(own.flatMap((c) => [c.from, c.to]));
  const ids = state.agents.map((a) => a.id);
  const start = Math.floor(noise(state.seed, state.minute, 421) * ids.length);
  for (let i = 0; i < ids.length; i++) {
    const from = ids[(start + i) % ids.length];
    const a = agentOf(state, from);
    if (busyToday.has(from) || !atLeisure(a)) continue;
    if (noise(state.seed, state.minute, numberOf(from), 431) >= 0.25) continue;
    const partner = partnerOf(state, from);
    const friends = ids
      .map((id) => ({ id, tie: tieOf(state, from, id) }))
      .filter(({ id, tie }) => {
        if (id === from || busyToday.has(id) || !atLeisure(agentOf(state, id))) return false;
        if (agentOf(state, id).place === a.place) return false;
        if (id === partner) return true;
        return tie.friendship >= 55 && tie.conflict < 20 && state.minute - (tie.last ?? 0) >= DAY;
      })
      .sort(
        (x, y) =>
          Number(y.id === partner) - Number(x.id === partner) ||
          (x.tie.last ?? 0) - (y.tie.last ?? 0)
      );
    const to = friends[0]?.id;
    if (!to) continue;
    const reason: CallReason =
      to === partner
        ? 'partner'
        : noise(state.seed, state.minute, numberOf(to), 433) < 0.4
          ? 'invite'
          : 'check-in';
    const gist = {
      partner: 'Talked about each other’s day',
      invite: 'An invitation to meet',
      'check-in': 'Caught up and asked how things are',
    }[reason as 'partner'];
    const call = logCall(state, { from, to, by: 'phone', minute: state.minute, reason, gist });
    lift(state, from, call, to, false);
    lift(state, to, call, from, true);
    return;
  }
}

/** Why someone might want the visitor, if anything: something real that has happened to them. */
function reasonFor(state: CityState, a: Agent): { reason: CallReason; gist: string } | null {
  const rang = (state.calls ?? []).filter((c) => c.from === a.id && c.to === 'you');
  const last = rang.at(-1)?.minute ?? -Infinity;
  if (state.minute - last < 2 * DAY) return null;
  const spoke = (state.calls ?? []).filter((c) => c.from === 'you' && c.to === a.id).at(-1);
  const since = Math.max(last, spoke?.answered ?? -Infinity, state.minute - DAY);
  const done = (state.tasks ?? []).find(
    (t) =>
      t.who === a.id &&
      t.ended !== undefined &&
      t.ended > since &&
      t.status !== 'cancelled' &&
      // Something that took a while is worth reporting; what was settled at once was seen.
      t.ended - t.started >= 45
  );
  if (done) return { reason: 'report', gist: `About what you asked: ${done.note}` };
  const news = a.memories.find((m) => m.minute > since && (m.importance ?? 0) >= 4);
  if (news) return { reason: 'news', gist: `Something to tell you: ${news.text}` };
  if (a.happiness < 40) return { reason: 'lonely', gist: 'Low today, and wanted to talk' };
  if (state.minute - Math.max(last, spoke?.minute ?? -Infinity) >= 2 * DAY)
    return { reason: 'hello', gist: 'Just to say hello' };
  return null;
}

/** Whoever the visitor has come to know may ring: seldom, by day, and only with a reason. */
function ringYou(state: CityState, tell: Tell) {
  const mine = (state.calls ?? []).filter((c) => c.to === 'you' || c.from === 'you');
  if (mine.some(isLive)) return;
  const rang = mine.filter((c) => c.to === 'you' && c.reason !== 'promised');
  const day = dayOf(state.minute);
  if (rang.filter((c) => dayOf(c.minute) === day).length >= YOU_A_DAY) return;
  if (state.minute - (rang.at(-1)?.minute ?? -Infinity) < YOU_APART) return;
  const known = new Set([...(state.knows ?? []), ...(state.tasks ?? []).map((t) => t.who)]);
  if (!known.size || noise(state.seed, state.minute, 439) >= 0.2) return;
  const order = [...known].sort(
    (x, y) => noise(state.seed, day, numberOf(x), 443) - noise(state.seed, day, numberOf(y), 443)
  );
  for (const who of order) {
    const a = state.agents.find((x) => x.id === who);
    if (!a || !atLeisure(a)) continue;
    const why = reasonFor(state, a);
    if (!why) continue;
    const call = logCall(state, {
      from: who,
      to: 'you',
      by: 'phone',
      minute: state.minute,
      ...why,
    });
    lift(state, who, call, 'you', false);
    tell({ kind: 'talk', text: reaches(who), who, place: a.place });
    return;
  }
}

export function advanceCalls(state: CityState, tell: Tell) {
  for (const call of state.calls ?? []) {
    // A call that is a request of the visitor's is carried on by the request.
    if (!isLive(call) || call.reason === 'order') continue;
    if (call.from === 'you' || call.to === 'you') withYou(state, call);
    else between(state, call, tell);
  }
  keepPromises(state, tell);
  const m = minuteOfDay(state.minute);
  if (!lives(state) || !phoneEra(state) || m < OPENS || m > SHUTS) return;
  if (m % EVERY === 0) ringFriends(state);
  if (m % EVERY === 10) ringYou(state, tell);
}

/** What the visitor does with a telephone. */
export function orderCall(state: CityState, order: CallOrder, tell: Tell) {
  if (order.do === 'knows') {
    if (!state.knows?.includes(order.who)) state.knows = [...(state.knows ?? []), order.who];
    return;
  }
  if (order.do === 'later') {
    if (!state.agents.some((x) => x.id === order.who)) return;
    if (!state.knows?.includes(order.who)) state.knows = [...(state.knows ?? []), order.who];
    const all = [
      // Asked again, the newer time replaces the older one for the same thing.
      ...(state.callbacks ?? []).map((p) =>
        p.status === 'waiting' && p.who === order.who && p.note === order.note
          ? { ...p, status: 'dropped' as const }
          : p
      ),
      {
        id: `cb-${state.seq++}`,
        who: order.who,
        at: Math.max(order.at, state.minute),
        made: state.minute,
        ...(order.note && { note: order.note }),
        status: 'waiting' as const,
      },
    ];
    const over = all.filter((p) => p.status !== 'waiting').length - PROMISES;
    let gone = 0;
    state.callbacks = all.filter((p) => p.status === 'waiting' || gone++ >= over);
    return keepPromises(state, tell);
  }
  if (order.do === 'drop') {
    state.callbacks = state.callbacks?.map((p) =>
      p.status === 'waiting' && (!order.who || p.who === order.who)
        ? { ...p, status: 'dropped' }
        : p
    );
    return;
  }
  if (order.do === 'dial') {
    const a = state.agents.find((x) => x.id === order.to);
    if (!a || liveCall(state, 'you')) return;
    if (!state.knows?.includes(a.id)) state.knows = [...(state.knows ?? []), a.id];
    const call = logCall(state, {
      from: 'you',
      to: a.id,
      by: 'phone',
      minute: state.minute,
      reason: 'visitor',
      gist: 'You rang',
    });
    // Decided at once, by their own day: nobody is woken, and nobody drops another call.
    const outcome: CallOutcome = asleep(a) ? 'missed' : a.phone || a.talk ? 'busy' : 'answered';
    if (outcome !== 'answered') return close(state, call, outcome);
    setCall(state, call.id, { answered: state.minute });
    lift(state, a.id, call, 'you', false);
    note(state, a, 'You rang me, and I picked up.', [], 3);
    return;
  }
  const call = callById(state, order.id);
  if (!call || !isLive(call)) return;
  const who = (call.from === 'you' ? call.to : call.from) as PersonId;
  const a = agentOf(state, who);
  if (order.do === 'answer' && call.answered === undefined) {
    setCall(state, call.id, { answered: state.minute });
    lift(state, who, call, 'you', false);
    note(state, a, `I rang you. ${call.gist}.`, [], 3);
    tell({ kind: 'talk', text: `You answered ${name(who)}.`, who, place: a.place });
  } else if (order.do === 'decline' && call.answered === undefined) {
    close(state, call, 'declined');
    note(state, a, 'I rang you, and you could not talk just then.', []);
  } else if (order.do === 'miss' && call.answered === undefined) {
    close(state, call, 'missed');
  } else if (order.do === 'end' && call.answered !== undefined) {
    close(state, call, 'answered');
    if (order.about)
      note(state, a, `We spoke on the phone. You said: “${order.about.slice(0, 80)}”`, [], 3);
  }
}
