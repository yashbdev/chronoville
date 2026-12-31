/**
 * Requests a visitor has made of residents, carried out minute by minute inside the simulation: the
 * walk, the meeting, the outing afterwards and the way back to the day's routine. Everything here is
 * repeatable. The only thing from outside is the answer, which arrives as a recorded conversation.
 */
import { personById, type PersonId } from '../../data/people';
import {
  actionOf,
  TOPIC_OF,
  type ActionId,
  type Lang,
  type Subject,
  type Verdict,
} from './actions';
import {
  allowedVerdicts,
  feel,
  outcome as settle,
  partnerOf,
  refusal,
  type Feeling,
} from './bonds';
import { clock, DAY, dayOf, weatherAt } from './calendar';
import {
  agentOf,
  blockFor,
  freeSpot,
  homeOf,
  isOpen,
  type Agent,
  type BlockKind,
  type CityState,
  lives,
  slotAt,
  type Tell,
} from './engine';
import { placeName } from './growth';
import { isLive, logCall, phoneEra, setCall, type CallOutcome } from './calls';
import { book, cancelPlan, followUp, isOpenPlan } from './life';
import { remember as keep } from './memory';
import { findPath, INSIDE, NODES, SEATS, SPOTS, type PlaceId } from './places';
import { changeFor, move, share, tieOf, TALK_MINUTES, type Talk } from './social';

export type TaskStatus =
  'waiting' | 'walking' | 'talking' | 'paused' | 'completed' | 'declined' | 'cancelled' | 'failed';

/** What was asked, as it is recorded. */
export type TaskSpec = {
  id: string;
  who: PersonId;
  action: ActionId;
  to?: PersonId;
  place?: PlaceId;
  /** The visitor's own words for the question or message. */
  words: string;
  subject: Subject;
  lang?: Lang;
  /** Not to be set out on before this minute. */
  after?: number;
  /** If the other person is busy, or puts it off, try again from this minute. */
  ifBusy?: number;
  /** When it is to be done by, or when the meeting asked for is to be. */
  due?: number;
  /** Said by telephone or in a message, from wherever each of them is. */
  via?: 'phone' | 'text';
  /** Not to begin until that request has ended; `onlyIf` it was refused, or was not. */
  follows?: string;
  onlyIf?: 'ok' | 'no';
};
export type TaskOrder =
  | { start: TaskSpec; cancel?: never; retry?: never }
  | { cancel: string; start?: never; retry?: never }
  /** “If they are busy, go later”, said of a request already made. */
  | { retry: { id: string; at: number }; start?: never; cancel?: never }
  | { pause: string; start?: never; cancel?: never; retry?: never }
  | { resume: string; start?: never; cancel?: never; retry?: never }
  /** Calling off something a resident had meant to do. */
  | { unplan: string; start?: never; cancel?: never; retry?: never }
  /** Something said to a resident that moved them. */
  | { felt: { who: PersonId; emotion: Feeling }; start?: never; cancel?: never; retry?: never };

type Before = { place: PlaceId; inside: boolean; kind: BlockKind; activity: string };

export type Task = TaskSpec & {
  status: TaskStatus;
  note: string;
  started: number;
  /** When the current wait or conversation began. */
  since: number;
  /** When they were able to set off. */
  engaged?: number;
  ended?: number;
  /** Both are there, and the other person's answer is awaited. */
  ready?: boolean;
  ask?: string;
  reply?: string;
  verdict?: Verdict;
  source?: Talk['source'];
  until?: number;
  /** When the telephone began to ring, or the message was sent. */
  rang?: number;
  /** When someone indoors was messaged to come out. */
  knocked?: number;
  /** The appointment this request made, which it waits on. */
  meeting?: string;
  outing?: 'going' | 'there';
  /** What each person held here was doing before. */
  held?: Partial<Record<PersonId, Before>>;
};

/** Finished requests kept for the chat to show. */
const KEPT = 30;
const CATCH_UP = 6 * 60;
/** Long enough for a slow model even at the fastest speed, where ten of these pass every second. */
const ANSWER_WAIT = 12 * 60;
const OUTING = 30;

const name = (id: PersonId) => personById(id).name;
export const isActive = (t: Task) =>
  t.status === 'waiting' || t.status === 'walking' || t.status === 'talking';
export const taskById = (state: CityState, id: string) => state.tasks?.find((t) => t.id === id);
/** Still to be done, now or later. */
export const isUnfinished = (t: Task) => isActive(t) || t.status === 'paused';
/** Waiting its turn behind another. */
export const isQueued = (state: CityState, t: Task) => {
  const before = t.follows ? taskById(state, t.follows) : undefined;
  return !!before && isUnfinished(before);
};
/** Agreed or set for later, and taking nobody's time yet. */
export const isLater = (state: CityState, t: Task) =>
  !!t.meeting || (!t.engaged && !t.rang && t.after !== undefined && state.minute < t.after);
/** The request someone is carrying out themselves, if any. */
export const taskOf = (state: CityState, who: PersonId) =>
  state.tasks?.find(
    (t) => t.who === who && isActive(t) && !isLater(state, t) && !isQueued(state, t)
  );

/* -------------------------------- Movement -------------------------------- */

/**
 * Turns someone towards a node, wherever they are. Someone already on their way carries on to the
 * next point of their path and turns there, so nobody ever jumps.
 */
function walkTo(a: Agent, place: PlaceId, node: number, inside: boolean, text: string) {
  a.activity = text;
  if (a.at === node && a.place === place) return;
  if (a.path) {
    let walked = 0;
    let i = 0;
    for (; i < a.path.length - 2; i++) {
      const [p, q] = [NODES[a.path[i]], NODES[a.path[i + 1]]];
      walked += Math.hypot(q.x - p.x, q.z - p.z);
      if (walked >= a.walked) break;
    }
    const head = a.path.slice(0, i + 2);
    a.path = head.concat(findPath(head[head.length - 1], node).slice(1));
  } else {
    a.path = findPath(a.at, node);
    a.walked = 0;
  }
  a.at = node;
  a.place = place;
  a.inside = inside;
}

/** A free point outside a place, as near as possible to another. */
function beside(state: CityState, a: Agent, place: PlaceId, other: number) {
  const taken = new Set(state.agents.filter((o) => o !== a && !o.inside).map((o) => o.at));
  const near = NODES[other];
  const gap = (n: number) => Math.hypot(NODES[n].x - near.x, NODES[n].z - near.z);
  return [...(SPOTS.get(place) ?? []), ...(SEATS.get(place) ?? [])]
    .filter((n) => n !== other && !taken.has(n))
    .sort((p, q) => gap(p) - gap(q))[0];
}

const doorstep = (state: CityState, a: Agent, place: PlaceId) =>
  freeSpot(state, a, { place, inside: false, kind: 'visit', text: '' }) ?? SPOTS.get(place)![0];

/** Takes someone out of their routine until the request lets them go. */
function hold(task: Task, a: Agent) {
  a.task = task.id;
  (task.held ??= {})[a.id] ??= {
    place: a.place,
    inside: a.inside,
    kind: a.kind,
    activity: a.activity,
  };
  a.kind = 'visit';
}

/** Gives someone back to their day. */
function release(state: CityState, task: Task, a: Agent) {
  if (a.task !== task.id) return;
  a.task = null;
  if (a.talk?.id.startsWith(task.id)) a.talk = null;
  const before = task.held?.[a.id];
  if (before && !a.path && a.place === before.place && a.inside === before.inside) {
    a.kind = before.kind;
    a.activity = before.activity;
    return;
  }
  // Somewhere they were sent to stay a while: the detour branch of the routine sees to the rest.
  a.slot = -1;
  if (a.detour) return;
  a.slot = slotAt(state.seed, state.minute, a.id);
  const block = blockFor(state, a, a.slot);
  a.kind = block.kind;
  const inside = block.inside && isOpen(state, block.place) && INSIDE.has(block.place);
  if (!a.path && a.place === block.place && a.inside === inside) {
    a.activity = block.text;
    return;
  }
  const node = inside ? INSIDE.get(block.place)! : doorstep(state, a, block.place);
  walkTo(a, block.place, node, inside, block.text);
}

/* --------------------------------- Ending --------------------------------- */

function finish(state: CityState, task: Task, status: TaskStatus, note: string) {
  task.status = status;
  task.note = note;
  task.ended = state.minute;
  task.ready = false;
  delete task.outing;
  hangUp(state, task);
  release(state, task, agentOf(state, task.who));
  if (task.to) release(state, task, agentOf(state, task.to));
  delete task.held;
}

function hangUp(state: CityState, task: Task, outcome?: CallOutcome) {
  for (const a of state.agents) if (a.phone?.task === task.id) delete a.phone;
  for (const c of state.calls ?? [])
    if (c.task === task.id && isLive(c))
      setCall(state, c.id, {
        ended: state.minute,
        outcome: outcome ?? (c.answered === undefined ? 'missed' : 'answered'),
      });
}

/** Puts a request's call or message in the record. */
function record(state: CityState, task: Task, by: 'phone' | 'text', gist: string) {
  if (phoneEra(state))
    logCall(state, {
      from: task.who,
      to: task.to!,
      by,
      minute: state.minute,
      reason: 'order',
      gist,
      task: task.id,
    });
}

const say = (state: CityState, a: Agent, text: string) =>
  (a.say = { text, until: state.minute + 4 });

/* --------------------------------- Orders --------------------------------- */

export function orderTask(state: CityState, order: TaskOrder, tell: Tell) {
  if ('felt' in order && order.felt) {
    const { who, emotion } = order.felt;
    // Someone who has not moved to town yet has nothing to feel.
    const a = state.agents.find((x) => x.id === who);
    if (a) feel(state, a, emotion, emotion === 'concerned' ? 0 : -2);
    return;
  }
  if ('unplan' in order && order.unplan !== undefined) {
    const plan = state.plans?.find((p) => p.id === order.unplan);
    if (plan && isOpenPlan(plan)) cancelPlan(state, plan, 'the visitor asked me to leave it', tell);
    return;
  }
  if (order.cancel !== undefined) {
    const task = taskById(state, order.cancel);
    if (!task || !isUnfinished(task)) return;
    const plan = state.plans?.find((p) => p.id === task.meeting);
    if (plan && isOpenPlan(plan)) cancelPlan(state, plan, 'the visitor called it off', tell);
    finish(state, task, 'cancelled', 'Cancelled.');
    tell({ kind: 'move', text: `${name(task.who)} dropped the request.`, who: task.who });
    return;
  }
  if ('pause' in order && order.pause !== undefined) {
    const task = taskById(state, order.pause);
    if (!task || !isActive(task) || task.meeting || task.status === 'talking') return;
    hangUp(state, task);
    release(state, task, agentOf(state, task.who));
    if (task.to) release(state, task, agentOf(state, task.to));
    delete task.held;
    delete task.outing;
    delete task.rang;
    delete task.knocked;
    task.ready = false;
    task.status = 'paused';
    task.note = 'Paused.';
    return;
  }
  if ('resume' in order && order.resume !== undefined) {
    const task = taskById(state, order.resume);
    if (task?.status !== 'paused') return;
    task.status = 'waiting';
    task.note = 'About to carry on.';
    delete task.engaged;
    return;
  }
  if (order.retry) {
    const task = taskById(state, order.retry.id);
    if (!task?.to) return;
    // Their own note to go back gives way to the time asked for.
    for (const p of state.plans ?? []) if (p.task === task.id && isOpenPlan(p)) p.status = 'done';
    if (isActive(task)) task.ifBusy = order.retry.at;
    else if (task.verdict === 'postpone' || (!task.reply && task.status === 'declined'))
      again(state, task, order.retry.at, tell);
    return;
  }
  const spec = order.start!;
  // One thing at a time: a new request takes the place of the one before, and of what was to
  // follow it. What is set for later stays.
  if (!spec.follows && !(spec.after !== undefined && spec.after > state.minute))
    for (const t of state.tasks ?? [])
      if (t.who === spec.who && isUnfinished(t) && !isLater(state, t))
        finish(state, t, 'cancelled', 'Replaced by a newer request.');
  const task: Task = {
    ...spec,
    status: 'waiting',
    note: 'About to start.',
    started: state.minute,
    since: state.minute,
  };
  const all = [...(state.tasks ?? []), task];
  const done = all.filter((t) => !isUnfinished(t));
  const drop = new Set(done.slice(0, Math.max(0, all.length - KEPT)));
  state.tasks = all.filter((t) => !drop.has(t));
  advance(state, task, tell);
}

const clockOf = (minute: number) =>
  `${clock(minute)}${dayOf(minute) > 1 ? ` on Day ${dayOf(minute)}` : ''}`;

/** The same request, to be made again from a later time. */
export function again(state: CityState, task: Task, at: number, tell: Tell) {
  const { id, who, action, to, place, words, subject, lang, via } = task;
  orderTask(
    state,
    { start: { id: `${id}r`, who, action, to, place, words, subject, lang, via, after: at } },
    tell
  );
}

/** Why someone cannot start yet, or null if they can. */
function notYet(a: Agent) {
  if (a.task) return 'I am helping with another request. I will go afterwards.';
  if (a.kind === 'sleep' && !a.path) return 'I am asleep. I will do it once I am up.';
  if (a.resting || a.energy < 16) return 'I am worn out. I will go after a rest.';
  if (a.talk) return 'I am in a conversation. I will go when it ends.';
  return null;
}

function destination(state: CityState, task: Task) {
  const a = agentOf(state, task.who);
  const place = task.action === 'home' ? homeOf(state, a.id) : task.place!;
  const own = place === homeOf(state, a.id);
  // Other people's homes are visited at the door.
  const private_ = place.startsWith('home') && !own;
  const inside = !private_ && INSIDE.has(place) && isOpen(state, place);
  return { place, inside, own };
}

function travel(state: CityState, task: Task, tell: Tell) {
  const a = agentOf(state, task.who);
  const { place, inside, own } = destination(state, task);
  const where = own ? 'home' : placeName(state, place);
  if (a.place === place && a.inside === inside) {
    if (a.path) return;
    // They stay a while before the day takes them on again.
    a.detour = {
      place,
      until: state.minute + (own ? 60 : 30),
      text: own ? 'Back home for a while' : `Spending a while at ${where}`,
    };
    a.activity = a.detour.text;
    finish(state, task, 'completed', own ? 'I am home.' : `I am at ${where}.`);
    tell({ kind: 'move', text: `${name(a.id)} reached ${where}.`, who: a.id, place });
    return;
  }
  const node = inside ? INSIDE.get(place)! : doorstep(state, a, place);
  a.detour = null;
  walkTo(a, place, node, inside, `On the way to ${where}`);
  task.status = 'walking';
  task.note = `Walking to ${where}.`;
}

const RINGING = 2;

/** A telephone call or a message: neither of them goes anywhere. */
function ring(state: CityState, task: Task, tell: Tell) {
  const a = agentOf(state, task.who);
  const b = agentOf(state, task.to!);
  const them = name(b.id);
  const by = task.via!;
  if (task.rang === undefined) {
    if (a.phone) return;
    task.rang = state.minute;
    a.phone = { task: task.id, mode: by, with: b.id, since: state.minute };
    if (!b.phone)
      b.phone = { task: task.id, mode: by, with: a.id, since: state.minute, ringing: true };
    record(state, task, by, by === 'phone' ? `Rang ${them}` : `Messaged ${them}`);
    task.status = 'walking';
    task.note = by === 'phone' ? `Calling ${them}…` : `Sending ${them} a message…`;
    return;
  }
  if (state.minute - task.rang < RINGING) return;
  const fail = (status: TaskStatus, note: string, outcome: CallOutcome) => {
    hangUp(state, task, outcome);
    finish(state, task, status, note);
    tell({ kind: 'talk', text: `${name(a.id)}: ${note}`, who: a.id, place: a.place });
  };
  if (b.kind === 'sleep' && !b.path)
    return fail(
      'failed',
      `${them} did not ${by === 'phone' ? 'pick up' : 'reply'}: asleep.`,
      'missed'
    );
  if (b.phone?.task !== task.id) {
    if (task.ifBusy !== undefined) {
      task.after = task.ifBusy;
      delete task.ifBusy;
      delete task.rang;
      hangUp(state, task, 'busy');
      task.status = 'waiting';
      task.note = `${them}’s line was busy. I will try again at ${clockOf(task.after)}.`;
      return;
    }
    return fail('failed', `${them}’s line was busy.`, 'busy');
  }
  // At work, only a friend is picked up for.
  if (
    by === 'phone' &&
    (b.kind === 'work' || b.kind === 'study') &&
    tieOf(state, b.id, a.id).friendship < 25
  )
    return fail('declined', `${them} declined the call while at work.`, 'declined');
  b.phone.ringing = false;
  for (const c of state.calls ?? [])
    if (c.task === task.id && isLive(c)) setCall(state, c.id, { answered: state.minute });
  task.ready = true;
  task.since = state.minute;
  task.status = 'waiting';
  task.note = by === 'phone' ? `On the phone with ${them}.` : `Waiting for ${them} to write back.`;
}

/** Why someone indoors would rather not step out to see the one asking, if they would not. */
function staysIn(state: CityState, b: Agent, from: PersonId) {
  const tie = tieOf(state, b.id, from);
  if ((b.kind === 'work' || b.kind === 'study') && tie.friendship < 40)
    return 'is working and could not come out';
  if (!phoneEra(state)) return;
  if (tie.conflict >= 30) return 'did not want to come out after how things have been';
  if (b.energy < 20) return 'is too tired to come out';
}

function meet(state: CityState, task: Task, tell: Tell) {
  const a = agentOf(state, task.who);
  const b = agentOf(state, task.to!);
  const them = name(b.id);
  const wait = (note: string) => {
    task.status = 'waiting';
    task.note = note;
  };
  const head = (place: PlaceId, node: number) => {
    walkTo(a, place, node, false, `Looking for ${them}`);
    task.status = 'walking';
    task.note = `Walking to ${them} at ${placeName(state, place)}.`;
  };
  // Busy, and they were told what to do about it: leave them be and come back.
  const busy =
    (b.task && b.task !== task.id) ||
    (b.task !== task.id && (b.kind === 'work' || b.kind === 'study'));
  if (task.ifBusy !== undefined && busy && !a.path && a.place === b.place) {
    task.after = task.ifBusy;
    delete task.ifBusy;
    release(state, task, a);
    delete task.held;
    return wait(`${them} is busy. I will go back at ${clockOf(task.after)}.`);
  }
  if (state.minute - task.engaged! > CATCH_UP) {
    finish(state, task, 'failed', `I could not catch up with ${them}.`);
    return;
  }
  const asleep = b.kind === 'sleep' && !b.path;
  const occupied = (b.task && b.task !== task.id) || (b.talk && !b.talk.id.startsWith(task.id));
  const there = !a.path && a.place === b.place && !a.inside;
  if (b.task !== task.id && !there) {
    // Still on the way: follow wherever they are now, or are heading.
    if (a.place !== b.place || a.inside)
      head(
        b.place,
        !b.inside && !b.path
          ? (beside(state, a, b.place, b.at) ?? doorstep(state, a, b.place))
          : doorstep(state, a, b.place)
      );
    return;
  }
  if (asleep && b.task !== task.id) {
    say(state, a, `${them} is asleep.`);
    finish(state, task, 'failed', `${them} is asleep, so I could not ask. Try again later.`);
    tell({ kind: 'talk', text: `${name(a.id)} found ${them} asleep.`, who: a.id, place: a.place });
    return;
  }
  if (occupied) return wait(`${them} is busy with someone. I am waiting.`);
  if (b.path) return wait(b.task ? `${them} is coming out.` : `${them} is on the way. Waiting.`);
  if (b.task !== task.id) hold(task, b);
  if (b.inside) {
    // Nobody appears at a door unasked: they are messaged, and come out if they can.
    if (task.knocked === undefined) {
      task.knocked = state.minute;
      a.phone = { task: task.id, mode: 'text', with: b.id, since: state.minute };
      b.phone ??= { task: task.id, mode: 'text', with: a.id, since: state.minute };
      record(state, task, 'text', `Asked ${them} to come out`);
      return wait(`I have messaged ${them} to ask them to come out.`);
    }
    if (state.minute - task.knocked < RINGING) return;
    // Whether to come out is theirs to decide.
    const why = staysIn(state, b, a.id);
    for (const c of state.calls ?? [])
      if (c.task === task.id && isLive(c))
        setCall(state, c.id, {
          answered: state.minute,
          gist: why ? `${them} would not come out` : `${them} agreed to come out`,
        });
    hangUp(state, task, why ? 'declined' : 'answered');
    if (why) {
      finish(state, task, 'declined', `${them} ${why}.`);
      return;
    }
    // Whoever is indoors steps out to the door.
    const node = beside(state, b, b.place, a.at) ?? doorstep(state, b, b.place);
    walkTo(b, b.place, node, false, `Stepping out to see ${name(a.id)}`);
    return wait(`${them} is coming to the door.`);
  }
  const [p, q] = [NODES[a.at], NODES[b.at]];
  if (Math.hypot(p.x - q.x, p.z - q.z) > 4) {
    const node = beside(state, a, b.place, b.at);
    if (node !== undefined && node !== a.at) return head(b.place, node);
  }
  if (task.action === 'propose') feel(state, a, 'nervous');
  task.ready = true;
  task.since = state.minute;
  b.activity = `Listening to ${name(a.id)}`;
  say(state, a, `Hi ${them}!`);
  for (const [x, y] of [
    [a, b],
    [b, a],
  ])
    x.talk = {
      with: y.id,
      id: task.id,
      from: state.minute,
      until: state.minute + ANSWER_WAIT + 1,
    };
  wait(`Waiting for ${them}’s answer.`);
}

const CAFE_PAIRS = () => {
  const seats = SEATS.get('cafe')!;
  return Array.from({ length: seats.length / 2 }, (_, i) => [seats[i * 2], seats[i * 2 + 1]]);
};

function startOuting(state: CityState, task: Task, tell: Tell) {
  const pair = [agentOf(state, task.who), agentOf(state, task.to!)];
  const rain = weatherAt(state.seed, state.minute) === 'rain';
  const taken = new Set(
    state.agents.filter((o) => !pair.includes(o) && !o.inside).map((o) => o.at)
  );
  const seats = CAFE_PAIRS().find((s) => s.every((n) => !taken.has(n)));
  const what = task.subject === 'lunch' ? 'lunch' : 'coffee';
  pair.forEach((a, i) => {
    a.talk = null;
    const node = rain ? INSIDE.get('cafe')! : (seats?.[i] ?? doorstep(state, a, 'cafe'));
    walkTo(a, 'cafe', node, rain, `Going for ${what}`);
  });
  task.outing = 'going';
  task.status = 'walking';
  task.note = `${name(task.to!)} said yes. We are going for ${what}.`;
  tell({
    kind: 'move',
    text: `${name(task.who)} and ${name(task.to!)} set off for ${what}.`,
    who: task.who,
    place: 'cafe',
  });
}

function outing(state: CityState, task: Task, tell: Tell) {
  const [a, b] = [agentOf(state, task.who), agentOf(state, task.to!)];
  const what = task.subject === 'lunch' ? 'lunch' : 'coffee';
  if (task.outing === 'going') {
    if (a.path || b.path) return;
    task.outing = 'there';
    task.status = 'talking';
    task.until = state.minute + OUTING;
    task.note = `Having ${what} together at Corner Coffee.`;
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      // Arriving is what places the order, by the café's own rules.
      x.activity = `Having ${what} with ${name(y.id)}`;
      x.talk = { with: y.id, id: `${task.id}-o`, from: state.minute, until: task.until };
    }
    say(state, a, `Good to have you here, ${name(b.id)}.`);
    return;
  }
  if (state.minute < task.until!) return;
  for (const [x, y] of [
    [a, b],
    [b, a],
  ])
    remember(state, x, `Had ${what} with ${name(y.id)}.`, y.id, 3, 'content');
  const tie = move(state, a.id, b.id, { friendship: 1, familiarity: 2 });
  share(tie, state.minute, `Had ${what} together`);
  finish(state, task, 'completed', `We had ${what} together.`);
  tell({ kind: 'social', text: `${name(a.id)} and ${name(b.id)} had ${what}.`, who: a.id });
}

function advance(state: CityState, task: Task, tell: Tell) {
  const a = agentOf(state, task.who);
  if (task.meeting) return appointment(state, task);
  if (task.follows) {
    const before = taskById(state, task.follows);
    if (before && isUnfinished(before)) {
      task.status = 'waiting';
      task.note = 'Next, after the one before.';
      return;
    }
    const refused = before?.status === 'declined' || before?.verdict === 'decline';
    if (task.onlyIf && (task.onlyIf === 'no') !== refused) {
      finish(state, task, 'cancelled', 'Not needed, as things turned out.');
      return;
    }
    delete task.follows;
  }
  if (task.outing) return outing(state, task, tell);
  if (task.status === 'talking') {
    if (state.minute < task.until!) return;
    const meal = task.subject === 'coffee' || task.subject === 'lunch';
    if (task.verdict === 'accept' && task.due !== undefined && task.place && task.to)
      return arrange(state, task, tell);
    if (task.verdict === 'accept' && meal && !task.via && ['invite', 'ask'].includes(task.action))
      return startOuting(state, task, tell);
    const retry = task.verdict === 'postpone' ? task.ifBusy : undefined;
    finish(
      state,
      task,
      // A meeting asked for and not agreed to has not been arranged, however politely.
      task.verdict === 'decline' ||
        (task.due !== undefined && task.place && task.verdict !== 'accept')
        ? 'declined'
        : 'completed',
      reportOf(task, name(task.to!)) + punctual(task)
    );
    if (retry !== undefined) again(state, task, retry, tell);
    else if (lives(state) && leftOpen(task)) {
      task.note += ` I will go back to ${name(task.to!)} at ${followUp(state, task)}.`;
    }
    return;
  }
  if (task.ready) {
    if (state.minute - task.since > ANSWER_WAIT)
      finish(state, task, 'failed', `${name(task.to!)} gave no answer.`);
    return;
  }
  if (task.rang !== undefined) return ring(state, task, tell);
  if (a.task !== task.id) {
    if (task.after !== undefined && state.minute < task.after) {
      task.status = 'waiting';
      task.note = `I will go at ${clockOf(task.after)}.`;
      return;
    }
    const why = notYet(a);
    if (why) {
      task.status = 'waiting';
      task.note = why;
      if (state.minute - Math.max(task.started, task.after ?? 0) > DAY)
        finish(state, task, 'failed', 'I never got to it.');
      return;
    }
    const no = refusal(state, task);
    if (no) {
      say(state, a, 'I would rather not.');
      finish(state, task, 'declined', no);
      return;
    }
    if (task.via) return ring(state, task, tell);
    hold(task, a);
    task.engaged = state.minute;
    say(state, a, 'On my way!');
    tell({
      kind: 'move',
      text: `${name(a.id)} is off to ${
        task.to
          ? `find ${name(task.to)}`
          : task.action === 'home'
            ? 'go home'
            : `visit ${placeName(state, task.place!)}`
      }.`,
      who: a.id,
      place: a.place,
    });
  }
  if (actionOf(task.action).needs === 'resident') meet(state, task, tell);
  else travel(state, task, tell);
}

const punctual = (task: Task) =>
  task.due === undefined || task.meeting || task.place
    ? ''
    : (task.since ?? 0) > task.due + 10
      ? ` I was ${task.since - task.due} minutes late.`
      : ' It was done in time.';

/** An accepted invitation for later becomes an appointment both of them keep. */
function arrange(state: CityState, task: Task, tell: Tell) {
  hangUp(state, task);
  release(state, task, agentOf(state, task.who));
  release(state, task, agentOf(state, task.to!));
  delete task.held;
  task.meeting = book(state, task);
  task.status = 'waiting';
  task.note = `${reportOf(task, name(task.to!))} We meet at ${clockOf(task.due!)}.`;
  tell({
    kind: 'social',
    text: `${name(task.who)} and ${name(task.to!)} agreed to meet at ${clockOf(task.due!)}.`,
    who: task.who,
    place: task.place,
  });
}

/** The request is done when they have met, and not before. */
function appointment(state: CityState, task: Task) {
  const plan = state.plans?.find((p) => p.id === task.meeting);
  if (plan && isOpenPlan(plan)) return;
  const met = plan?.status === 'done';
  delete task.meeting;
  finish(
    state,
    task,
    met ? 'completed' : 'failed',
    met
      ? `${name(task.to!)} and I met at ${placeName(state, task.place!)}.`
      : `The meeting did not happen${plan?.note ? `: ${plan.note}` : ''}.`
  );
}

/**
 * Put off or left to be discussed, and worth one more visit. A feeling is never pressed: a proposal
 * that was not answered stays with the one who has to answer it.
 */
const leftOpen = (task: Task) =>
  !!task.to &&
  // A time that was turned down is not the same request an hour later.
  task.due === undefined &&
  !task.id.endsWith('r') &&
  ['ask', 'invite', 'pitch'].includes(task.action) &&
  (task.verdict === 'postpone' || task.verdict === 'negotiate');

export function advanceTasks(state: CityState, tell: Tell) {
  for (const task of state.tasks ?? []) if (isActive(task)) advance(state, task, tell);
}

/* -------------------------------- The answer ------------------------------ */

const remember = (
  state: CityState,
  a: Agent,
  text: string,
  other: PersonId,
  importance: number,
  emotion: 'content' | 'calm'
) =>
  keep(
    a,
    state.minute,
    text,
    { category: 'conversation', importance, related: [other], emotion, source: state.told },
    state.seq++
  );

/** What the one who went tells the visitor. */
export function reportOf(task: Task, them: string) {
  if (!task.reply) return task.note;
  const how = {
    accept: 'agreed',
    decline: 'said no',
    negotiate: 'wants to discuss terms',
    postpone: 'would rather wait',
    answer: 'answered',
  }[task.verdict!];
  const job =
    task.subject === 'job' && task.verdict === 'accept'
      ? ' This was only a conversation: real jobs change through job offers.'
      : task.action === 'propose' && task.verdict === 'accept'
        ? ' We are together now.'
        : '';
  return `${them} ${how}: “${task.reply}”${job}`;
}

/** Holds the conversation a request was leading to. Its words were recorded; its effects are rules. */
export function answerTask(state: CityState, talk: Talk, tell: Tell) {
  const task = taskById(state, talk.task!.id);
  if (!task || !task.ready || !isActive(task)) return;
  if (talk.with[0] !== task.who || talk.with[1] !== task.to) return;
  if (!allowedVerdicts(state, task).includes(talk.task!.verdict)) return;
  const a = agentOf(state, task.who);
  const b = agentOf(state, task.to);
  const ask = talk.lines.find((l) => l.who === a.id)?.text;
  const reply = talk.lines.find((l) => l.who === b.id)?.text;
  if (!ask || !reply) return;
  Object.assign(task, {
    ready: false,
    status: 'talking',
    note: `Talking with ${name(b.id)}.`,
    since: state.minute,
    until: state.minute + TALK_MINUTES,
    ask,
    reply,
    verdict: talk.task!.verdict,
    source: talk.source,
  });
  const topic = TOPIC_OF[task.subject];
  // Asking again and again brings nobody closer.
  const last = tieOf(state, a.id, b.id).last;
  const fresh = last === null || state.minute - last >= 4 * 60;
  const change = changeFor(talk.tone, topic);
  const tie = move(state, a.id, b.id, fresh ? change : { familiarity: 1 });
  tie.count += 1;
  tie.last = state.minute;
  share(tie, state.minute, `${name(a.id)} came to talk`);
  for (const [p, q] of [
    [a, b],
    [b, a],
  ]) {
    // Over the telephone there is nobody to turn to; the words still show above each head.
    p.talk = { with: q.id, id: talk.id, from: state.minute, until: state.minute + TALK_MINUTES };
    p.talkedAt = state.minute;
    p.say = null;
  }
  const emotion = talk.tone === 'positive' ? 'content' : 'calm';
  remember(
    state,
    a,
    `I asked ${name(b.id)}: “${ask}” ${name(b.id)} said: “${reply}”`,
    b.id,
    4,
    emotion
  );
  remember(state, b, `${name(a.id)} asked me: “${ask}” I said: “${reply}”`, a.id, 4, emotion);
  settle(state, task, talk.task!.verdict);
  // Whoever hears that their partner was courted minds it, though the answer was never in doubt.
  const theirs = task.action === 'propose' ? partnerOf(state, b.id) : undefined;
  if (theirs && theirs !== a.id) feel(state, agentOf(state, theirs), 'jealous', -3);
  for (const [who, other, line] of [
    [a.id, b.id, ask],
    [b.id, a.id, reply],
  ] as const)
    tell({
      kind: 'talk',
      text: `${name(who)} to ${name(other)}: “${line}”`,
      who,
      place: a.place,
      source: talk.source,
      talk: talk.id,
    });
}
