/**
 * The running world: a clock over the rules engine, with timelines that can be
 * rewound and branched. A timeline keeps the commands given to it, one log of
 * events and regular snapshots. Rewinding restores the nearest snapshot and
 * replays from there, so going back never repeats a payment or an event.
 */
import type { ActionId } from './actions';
import { orderTask, taskById, type TaskOrder } from './tasks';
import { known, type Fact, type FactKey } from './facts';
import type { Told } from '../ai/user';
import { DECISIONS, type DecisionId } from '../../data/decisions';
import { allowedActions } from './choices';
import { free, together, type Talk } from './social';
import { DAY, START, clock, dayOf, seedFrom } from './calendar';
import type { PersonId } from '../../data/people';
import { carryOut, openBooks, refusal, type Deal } from './economy';
import { jobById, type OfferAnswer } from './jobs';
import { builtAt } from './growth';
import { ERAS, type Era, type Line, type Since, type Tx } from './money';
import { callById, liveCall, orderCall, type CallOrder } from './calls';
import { editionOf, type Wording } from './paper';
import { SITES } from './places';
import { TIMELINE_IDS, tidyTitle } from './branches';
import {
  answerOffer,
  build,
  choose,
  converse,
  isOfferOpen,
  createState,
  step,
  type Answer,
  type CityEvent,
  type CityState,
  type Command,
} from './engine';

export const SNAPSHOT_EVERY = 360;
/** Raise this when the rules or the block's layout change; older saves are then lived again. */
export const RULES = 8;
export const SPEEDS = [1, 2, 5, 10] as const;
export type Speed = (typeof SPEEDS)[number];
/** A letter, kept for good. */
export type TimelineId = string;

export type Snapshot = { minute: number; label?: string; state: CityState };
export type Timeline = {
  id: TimelineId;
  /** What the visitor calls it. */
  name?: string;
  parent: TimelineId | null;
  /** Minute at which it left its parent. */
  from: number;
  /** Exactly how much it has from its parent, down to the event. Missing in older saves. */
  fork?: { events: number; commands: number };
  /** Furthest minute lived through so far. */
  head: number;
  commands: Command[];
  log: CityEvent[];
  snapshots: Snapshot[];
  /** The minute after which paydays carry their remainder. */
  payFrom?: number;
  /** When each part of the economy begins; days lived before that stay as they were. */
  since?: Since;
  /** Whose transactions these are, so that no two branches ever share a number. */
  lines?: Line[];
  /** Talks with residents. They never change the city. */
  chats?: Chat[];
  /** What the visitor has told residents about themselves. */
  facts?: Fact[];
  /** Wording for past days' newspapers, by day. The stories themselves come from the log. */
  papers?: Record<number, Wording[]>;
};
export type Chat = {
  minute: number;
  who: PersonId;
  from: 'you' | 'them';
  text: string;
  /** `record`: taken from what the town has recorded. */
  source?: Talk['source'] | 'record';
  /** A request the resident could not make out, awaiting the visitor's answer. */
  pending?: { to?: PersonId; action?: ActionId; words?: string };
  /** Said during this telephone call. */
  call?: string;
};
export type World = {
  version: 1;
  rules?: number;
  id: string;
  city: string;
  seed: number;
  savedAt: number;
  active: TimelineId;
  minute: number;
  timelines: Timeline[];
  /** Explanations the local model has worded, each for exactly the records it was given. */
  explained?: Explained[];
};
export type Explained = {
  /** The two timelines, the minute, the difference and its records: see `keyOf` in explain.ts. */
  key: string;
  words: { ref: string; of: string; text: string }[];
};
export type Scenario = { decision: DecisionId; day: number; hour: number } | null;

/** Parts that are about people's lives, not money: a saved past is never lived again with them. */
const LIVED: ReadonlySet<Era> = new Set(['life', 'phone']);

const freshTimeline = (seed: number): Timeline => ({
  id: 'A',
  parent: null,
  from: START,
  head: START,
  commands: [],
  log: [],
  payFrom: 0,
  since: Object.fromEntries(ERAS.map((era) => [era, 0])),
  lines: [{ id: 'A', at: 1 }],
  snapshots: [{ minute: START, label: 'A new beginning', state: createState(seed) }],
});

export function createWorld(city: string, seed = seedFrom(city), scenario: Scenario = null): World {
  const timeline = freshTimeline(seed);
  if (scenario)
    timeline.commands.push({
      minute: Math.max(START, (scenario.day - 1) * DAY + scenario.hour * 60),
      build: scenario.decision,
    });
  return {
    version: 1,
    rules: RULES,
    id: `${seed}-${Date.now().toString(36)}`,
    city,
    seed,
    savedAt: 0,
    active: 'A',
    minute: START,
    timelines: [timeline],
  };
}

/**
 * A copy that can be lived on. Memories and past choices are never rewritten once they exist, so the
 * copy shares them; a save then holds each of them once, however many snapshots remember it.
 */
export function copyOf(state: CityState): CityState {
  const next = structuredClone({
    ...state,
    agents: state.agents.map((a) => ({
      ...a,
      memories: [],
      ...(a.decisions && { decisions: [] }),
    })),
  }) as CityState;
  next.agents.forEach((a, i) => {
    a.memories = [...state.agents[i].memories];
    if (a.decisions) a.decisions = [...state.agents[i].decisions!];
  });
  return next;
}

/** Runs one timeline's state forward, recording only what has not been told before. */
function advance(t: Timeline, state: CityState, minute: number) {
  state.payFrom = t.payFrom ?? 0;
  state.since = t.since;
  state.lines = t.lines;
  const tell = (event: Omit<CityEvent, 'minute'>) => {
    if (state.told === t.log.length) t.log.push({ minute: state.minute, ...event });
    state.told += 1;
  };
  const obey = () => {
    openBooks(state);
    while (state.applied < t.commands.length && t.commands[state.applied].minute <= state.minute) {
      const command = t.commands[state.applied];
      if (command.build) build(state, command.build, tell);
      else if (command.decide) choose(state, command.decide, tell);
      else if (command.talk) converse(state, command.talk, tell);
      else if (command.offer) answerOffer(state, command.offer, tell);
      else if (command.task) orderTask(state, command.task, tell);
      else if (command.call) orderCall(state, command.call, tell);
      else carryOut(state, command.deal, tell);
      state.applied += 1;
    }
  };
  obey();
  while (state.minute < minute) {
    step(state, tell);
    obey();
    if (state.minute > t.head) {
      t.head = state.minute;
      if (state.minute % SNAPSHOT_EVERY === 0)
        t.snapshots.push({ minute: state.minute, state: copyOf(state) });
    }
  }
}

/** The state of a timeline at any minute. Asking for one it has not reached yet makes it live on. */
function stateAt(t: Timeline, minute: number) {
  let base = t.snapshots[0];
  for (const s of t.snapshots) if (s.minute <= minute && s.minute >= base.minute) base = s;
  const state = copyOf(base.state);
  advance(t, state, minute);
  return state;
}

/** The state of a timeline at a minute it has lived, for reading. It can never move it forward. */
export const glimpse = (t: Timeline, minute: number) => stateAt(t, Math.min(minute, t.head));

const byMoment = (a: Snapshot, b: Snapshot) =>
  a.minute - b.minute || a.state.applied - b.state.applied;

/**
 * Lets a save made before memories were shared hold each of them once. Nothing in it changes: only
 * records that are the same to the letter become one.
 */
export function shareHistory(world: World): World {
  const known = new Map<string, unknown>();
  // A save made since then has its sharing already, and is only looked through.
  const met = new Map<unknown, unknown>();
  const once = <T>(item: T): T => {
    if (met.has(item)) return met.get(item) as T;
    const key = JSON.stringify(item);
    if (!known.has(key)) known.set(key, item);
    met.set(item, known.get(key));
    return known.get(key) as T;
  };
  for (const t of world.timelines)
    for (const { state } of t.snapshots)
      for (const a of state.agents) {
        a.memories = a.memories.map(once);
        if (a.decisions) a.decisions = a.decisions.map(once);
      }
  return world;
}

/**
 * Rebuilds a world saved under earlier rules from its seed and commands, so its
 * timelines, branches and saved moments survive a change to the city.
 */
export function relive(world: World): World {
  if (world.rules === RULES) return world;
  const timelines = world.timelines.map((old) => {
    const { id, name, parent, from, commands, chats, facts, papers } = old;
    // What an older save already lived keeps its old rounding.
    const payFrom = old.payFrom ?? old.head;
    const t: Timeline = {
      ...freshTimeline(world.seed),
      id,
      ...(name && { name }),
      parent,
      from,
      commands,
      chats,
      ...(facts && { facts }),
      papers,
      payFrom,
      // Lives begin with the first minute not yet lived: one already lived is never told again.
      since: Object.fromEntries(
        ERAS.map((era) => [era, old.since?.[era] ?? old.head + (LIVED.has(era) ? 1 : 0)])
      ),
      lines: old.lines ?? [{ id, at: 1 }],
    };
    stateAt(t, old.head);
    for (const { minute, label } of old.snapshots) {
      if (!label || minute === START) continue;
      const same = t.snapshots.find((s) => s.minute === minute);
      if (same) same.label = label;
      else t.snapshots.push({ minute, label, state: stateAt(t, minute) });
    }
    t.snapshots.sort(byMoment);
    return t;
  });
  return { ...world, rules: RULES, timelines };
}

export class Simulation {
  world: World;
  state: CityState;
  playing = false;
  speed: Speed = 1;
  /** Part of the current minute already gone, for smooth movement. */
  fraction = 0;
  /** Counts changes, so React can tell when to read again. */
  version = 0;
  /** Counts jumps through time, so the scene can cut instead of glide. */
  jumps = 0;
  dirty = false;
  /** Who the visitor has a chat open with, for the picture only: never saved, never simulated. */
  chatting: { who: PersonId; typing: boolean } | null = null;
  /** While replies on a call are read aloud: what is being said, or nothing between lines. */
  voiced: { who: PersonId; text?: string } | null = null;
  showVoice(voice: Simulation['voiced']) {
    this.voiced = voice;
  }
  showChat(who: PersonId | null, typing = false) {
    this.chatting = who && { who, typing };
  }
  /** The call to the visitor for which the clock was stopped, until it is answered or not. */
  heldFor: string | null = null;
  /** Whether the clock was going when it was stopped, and so should go on again. */
  private heldGoing = true;
  private listeners = new Set<() => void>();
  private told = 0;

  constructor(world: World) {
    this.world = world;
    // A city saved before residents led their own lives begins to after where it had got to.
    for (const t of world.timelines) for (const era of LIVED) (t.since ??= {})[era] ??= t.head + 1;
    this.state = stateAt(this.timeline, world.minute);
  }

  get timeline() {
    return this.world.timelines.find((t) => t.id === this.world.active)!;
  }
  timelineById(id: TimelineId) {
    return this.world.timelines.find((t) => t.id === id);
  }
  /** Events up to now, oldest first. */
  get events() {
    return this.timeline.log.slice(0, this.state.told);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getVersion = () => this.version;
  private changed() {
    this.version += 1;
    this.listeners.forEach((l) => l());
  }

  /** Called every frame. The interface hears about it a few times a second. */
  tick(seconds: number, now: number) {
    if (!this.playing) return;
    this.fraction += Math.min(seconds, 0.25) * this.speed;
    const whole = Math.floor(this.fraction);
    if (!whole) return;
    this.fraction -= whole;
    // A call to the visitor stops the clock as it starts to ring, however fast time is passing.
    for (let i = 0; i < whole; i++) {
      advance(this.timeline, this.state, this.state.minute + 1);
      const call = liveCall(this.state, 'you');
      if (call?.to === 'you' && call.minute === this.state.minute && this.atPresent) {
        this.heldFor = call.id;
        this.heldGoing = true;
        this.playing = false;
        this.fraction = 0;
        this.told = 0;
        break;
      }
    }
    this.world.minute = this.state.minute;
    this.dirty = true;
    if (now - this.told > 240) {
      this.told = now;
      this.changed();
    }
  }

  markSaved() {
    this.dirty = false;
  }

  /** Answers, declines, ends or places a telephone call, at this moment. */
  phone(call: CallOrder): boolean {
    if (!this.atPresent) return false;
    const { minute } = this.state;
    const before = liveCall(this.state, 'you')?.id;
    this.timeline.commands.splice(this.state.applied, 0, { minute, call });
    advance(this.timeline, this.state, minute);
    // Rung there and then, as asked: the clock waits for this one too.
    const rings = liveCall(this.state, 'you');
    if (rings?.to === 'you' && rings.answered === undefined && rings.id !== before) {
      this.heldFor = rings.id;
      this.heldGoing = this.playing;
      this.playing = false;
    }
    // The clock that a ringing telephone stopped goes on once it is dealt with.
    const held = this.heldFor ? callById(this.state, this.heldFor) : undefined;
    if (held && (held.answered ?? held.outcome) !== undefined) {
      this.heldFor = null;
      this.playing = this.heldGoing;
    }
    this.dirty = true;
    this.changed();
    return true;
  }

  setPlaying(playing: boolean) {
    this.heldFor = null;
    this.playing = playing;
    this.changed();
  }
  setSpeed(speed: Speed) {
    this.speed = speed;
    this.changed();
  }

  /** Jumps to any minute. Later than the present means living through it quickly. */
  seek(minute: number) {
    const target = Math.max(START, Math.round(minute));
    this.heldFor = null;
    this.state = stateAt(this.timeline, target);
    this.world.minute = target;
    this.fraction = 0;
    this.jumps += 1;
    this.dirty = true;
    this.changed();
  }

  get canBranch() {
    return this.world.timelines.length < TIMELINE_IDS.length;
  }

  /**
   * Starts another timeline, from this moment unless another is given: any minute a timeline has
   * lived, or one of its snapshots exactly as it was taken. No other timeline is touched.
   */
  branch({
    name,
    from: source = this.world.active,
    minute: at,
    snapshot,
  }: {
    name?: string;
    from?: TimelineId;
    minute?: number;
    snapshot?: Snapshot;
  } = {}): TimelineId | null {
    if (!this.canBranch) return null;
    const from = this.timelineById(source)!;
    const minute = snapshot?.minute ?? Math.round(at ?? this.state.minute);
    if (minute > from.head) return null;
    const here = !snapshot && source === this.world.active && minute === this.state.minute;
    const state = here ? this.state : snapshot ? copyOf(snapshot.state) : stateAt(from, minute);
    const id = TIMELINE_IDS[this.world.timelines.length];
    const title = tidyTitle(name);
    this.world.timelines.push({
      id,
      ...(title && { name: title }),
      parent: from.id,
      from: minute,
      fork: { events: state.told, commands: state.applied },
      payFrom: from.payFrom,
      // Everything after this moment is new, so the whole economy can begin here.
      // Residents’ own lives are not money rules: they begin when they do in the parent, so that a
      // branch and its parent agree at the moment they part.
      since: Object.fromEntries(
        ERAS.map((era) => [
          era,
          LIVED.has(era)
            ? (from.since?.[era] ?? minute)
            : Math.min(from.since?.[era] ?? minute, minute),
        ])
      ),
      lines: [...(from.lines ?? []), { id, at: (state.txs ?? 0) + 1 }],
      head: minute,
      commands: from.commands.slice(0, state.applied),
      log: from.log.slice(0, state.told),
      chats: (from.chats ?? []).filter((c) => c.minute <= minute),
      ...(from.facts && { facts: from.facts.filter((f) => f.minute <= minute) }),
      // Days that were over by now are shared, and so are their newspapers.
      papers: Object.fromEntries(
        Object.entries(from.papers ?? {}).filter(([day]) => Number(day) * DAY <= minute)
      ),
      snapshots: [
        // The past is the same past, so its snapshots are shared rather than copied.
        ...from.snapshots.filter((s) => s.minute < minute).map((s) => ({ ...s })),
        { minute, label: `Branch from ${from.id}`, state: copyOf(state) },
      ],
    });
    this.world.active = id;
    this.state = state;
    this.world.minute = minute;
    if (!here) {
      this.fraction = 0;
      this.jumps += 1;
    }
    advance(this.timeline, this.state, minute);
    this.dirty = true;
    this.changed();
    return id;
  }

  rename(id: TimelineId, name: string) {
    const t = this.timelineById(id)!;
    const title = tidyTitle(name);
    if (title) t.name = title;
    else delete t.name;
    this.dirty = true;
    this.changed();
  }

  /**
   * Shows a moment of any timeline and holds the clock there. Later than it has lived means its
   * latest moment: looking never makes anything happen.
   */
  visit(id: TimelineId, minute: number) {
    const t = this.timelineById(id)!;
    this.playing = false;
    this.world.active = id;
    this.seek(Math.min(minute, t.head));
  }

  /** Shows another timeline at the same moment, or at its latest one if it has not come that far. */
  switchTo(id: TimelineId) {
    if (id === this.world.active) return;
    this.world.active = id;
    this.seek(Math.min(this.state.minute, this.timeline.head));
  }

  /** Lets a timeline live on to a minute without leaving the one being shown. */
  liveOn(id: TimelineId, minute: number) {
    if (id === this.world.active) return this.seek(Math.max(minute, this.timeline.head));
    const t = this.timelineById(id)!;
    if (minute <= t.head) return;
    stateAt(t, minute);
    this.dirty = true;
    this.changed();
  }

  /** Keeps the local model's wording of an explanation. Only the latest are kept. */
  keepExplanation(entry: Explained) {
    const others = (this.world.explained ?? []).filter((e) => e.key !== entry.key);
    this.world.explained = [...others, entry].slice(-120);
    this.dirty = true;
    this.changed();
  }

  /** Something later is already lived or planned here, so a city decision needs a branch. */
  get wouldRewrite() {
    return !this.atPresent || this.state.applied < this.timeline.commands.length;
  }

  /**
   * Carries out a city decision now. If later events already exist, or are
   * already planned, the decision opens a branch instead of rewriting them.
   */
  build(id: DecisionId): { ok: boolean; branched: TimelineId | null } {
    if (this.state.projects[id] || builtAt(this.state, SITES[id]))
      return { ok: false, branched: null };
    let branched: TimelineId | null = null;
    if (this.wouldRewrite) {
      branched = this.branch();
      if (!branched) return { ok: false, branched: null };
    }
    this.timeline.commands.push({ minute: this.state.minute, build: id });
    advance(this.timeline, this.state, this.state.minute);
    this.dirty = true;
    this.changed();
    return { ok: true, branched };
  }

  /** Whether this moment is the furthest this timeline has lived. */
  get atPresent() {
    return this.state.minute >= this.timeline.head;
  }

  /**
   * Records a resident's choice at this moment and carries it out. Refused in
   * the past, where what happened is already written.
   */
  decide(answer: Answer): boolean {
    if (!this.atPresent) return false;
    const agent = this.state.agents.find((a) => a.id === answer.who)!;
    if (!allowedActions(agent, answer.choice).some((x) => x.id === answer.action)) return false;
    this.timeline.commands.splice(this.state.applied, 0, {
      minute: this.state.minute,
      decide: answer,
    });
    advance(this.timeline, this.state, this.state.minute);
    this.dirty = true;
    this.changed();
    return true;
  }

  /** Whether this offer can still be made, on the timeline as lived so far. */
  offerOpen(id: OfferAnswer['id']) {
    return isOfferOpen(this.state, jobById(id));
  }

  /**
   * Lives forward, minute by minute, until something is true or the days run
   * out. Nothing is made up: it is the same simulation, run at once.
   */
  skipUntil(done: (state: CityState) => boolean, days = 45) {
    if (!this.atPresent) return false;
    const end = this.state.minute + days * DAY;
    while (!done(this.state) && this.state.minute < end)
      advance(this.timeline, this.state, this.state.minute + 1);
    this.world.minute = this.state.minute;
    this.fraction = 0;
    this.jumps += 1;
    this.dirty = true;
    this.changed();
    return done(this.state);
  }

  /** Records the answer to a job offer. Refused in the past and if already answered. */
  answerOffer(offer: OfferAnswer): boolean {
    if (!this.atPresent || !jobById(offer.id) || !this.offerOpen(offer.id)) return false;
    this.timeline.commands.splice(this.state.applied, 0, { minute: this.state.minute, offer });
    advance(this.timeline, this.state, this.state.minute);
    this.dirty = true;
    this.changed();
    return true;
  }

  /**
   * Arranges something with the city's money. Gives the reason if it cannot be
   * done, in which case nothing is recorded and no balance changes.
   */
  deal(deal: Deal): string | null {
    if (!this.atPresent) return 'This moment is in the past. Branch here first.';
    const why = refusal(this.state, deal) ?? this.planned(deal);
    if (why) return why;
    this.timeline.commands.splice(this.state.applied, 0, { minute: this.state.minute, deal });
    advance(this.timeline, this.state, this.state.minute);
    this.dirty = true;
    this.changed();
    return null;
  }

  /** A new city can start with a building planned for a later day. Its plot is spoken for. */
  private planned(deal: Deal) {
    if (deal.type !== 'construct') return null;
    const later = this.timeline.commands
      .slice(this.state.applied)
      .find((c) => c.build && SITES[c.build] === deal.plot);
    return later?.build
      ? `${DECISIONS[later.build].building} is planned for that plot on Day ${dayOf(later.minute)}.`
      : null;
  }

  /** The newspaper of one day, as far as this timeline has lived it. */
  edition(day: number) {
    return editionOf(this.events, day, this.state.minute);
  }
  /** Keeps the wording of a finished day's newspaper. Its stories and figures are never stored. */
  print(day: number, words: Wording[]) {
    if (this.state.minute < day * DAY || !words.length) return;
    (this.timeline.papers ??= {})[day] = words;
    this.dirty = true;
    this.changed();
  }

  /** The newest transactions up to this moment that fit, newest first. */
  ledger(fits: (tx: Tx) => boolean, limit = Infinity) {
    const out: (Tx & { minute: number })[] = [];
    for (let i = this.state.told - 1; i >= 0 && out.length < limit; i--) {
      const e = this.timeline.log[i];
      if (e?.tx && fits(e.tx)) out.push({ ...e.tx, minute: e.minute });
    }
    return out;
  }

  /** Records a conversation at this moment. Refused in the past, or if it no longer fits. */
  talk(talk: Talk): boolean {
    if (!this.atPresent) return false;
    const [a, b] = talk.with.map((id) => this.state.agents.find((x) => x.id === id)!);
    const { minute } = this.state;
    const fits = talk.task
      ? taskById(this.state, talk.task.id)?.ready
      : a !== b && free(a, minute) && free(b, minute) && together(a, b);
    if (!fits) return false;
    this.timeline.commands.splice(this.state.applied, 0, { minute, talk });
    advance(this.timeline, this.state, minute);
    this.dirty = true;
    this.changed();
    return true;
  }

  /** Records a request made of a resident, or its cancelling. Refused in the past. */
  order(task: TaskOrder): boolean {
    if (!this.atPresent) return false;
    const { minute } = this.state;
    this.timeline.commands.splice(this.state.applied, 0, { minute, task });
    advance(this.timeline, this.state, minute);
    this.dirty = true;
    this.changed();
    return true;
  }

  /** Conversations that have happened by now in this timeline, newest first. */
  conversations() {
    const out: (Talk & { minute: number })[] = [];
    for (let i = this.state.applied - 1; i >= 0; i--) {
      const c = this.timeline.commands[i];
      if (c?.talk) out.push({ ...c.talk, minute: c.minute });
    }
    return out;
  }

  /** What has been said with one resident, up to this moment. */
  chatsWith(who: PersonId) {
    return (this.timeline.chats ?? []).filter(
      (c) => c.who === who && c.minute <= this.state.minute
    );
  }
  say(chat: Omit<Chat, 'minute'>) {
    const chats = (this.timeline.chats ??= []);
    const call = liveCall(this.state, 'you');
    const on = call?.answered !== undefined && [call.from, call.to].includes(chat.who);
    chats.push({ ...chat, minute: this.state.minute, ...(on && { call: call.id }) });
    // Someone the visitor has written to may ring them from then on.
    if (chat.from === 'you' && this.atPresent && !this.state.knows?.includes(chat.who))
      this.phone({ do: 'knows', who: chat.who });
    if (chats.length > 200) chats.shift();
    this.dirty = true;
    this.changed();
  }

  /** What they have told this resident, as it stands now. */
  factsFor(who: PersonId) {
    return known(this.timeline.facts, who, this.state.minute);
  }
  learn(who: PersonId, told: ReadonlyArray<Told>) {
    if (!told.length || !this.atPresent) return;
    const facts = (this.timeline.facts ??= []);
    for (const t of told) facts.push({ ...t, minute: this.state.minute, who });
    if (facts.length > 200) facts.splice(0, facts.length - 200);
    this.dirty = true;
    this.changed();
  }
  /**
   * Forgets for good, in every timeline: the facts and the messages that stated them, so that
   * nothing of them stays in the save.
   */
  forget(who: PersonId, key: FactKey | 'all', value?: string) {
    const hit = (f: Fact) =>
      f.who === who &&
      (key === 'all' || (f.key === key && (value === undefined || f.value === value)));
    for (const t of this.world.timelines) {
      const gone = (t.facts ?? []).filter(hit);
      if (!gone.length) continue;
      t.facts = t.facts!.filter((f) => !hit(f));
      const said = gone.map((f) => f.value.toLowerCase());
      t.chats = t.chats?.filter(
        (c) => c.who !== who || !said.some((v) => c.text.toLowerCase().includes(v))
      );
    }
    this.dirty = true;
    this.changed();
  }

  /** Keeps a named snapshot of this moment. */
  snapshot(name?: string) {
    const { snapshots } = this.timeline;
    const { minute, applied } = this.state;
    const title = tidyTitle(name);
    const label = title ?? `Saved at ${clock(minute)}`;
    const existing = snapshots.find((s) => s.minute === minute && s.state.applied === applied);
    if (existing) existing.label = title ?? existing.label ?? label;
    else {
      snapshots.push({ minute, label, state: copyOf(this.state) });
      snapshots.sort(byMoment);
    }
    this.dirty = true;
    this.changed();
  }

  /** Starts this city again from Day 1, forgetting every timeline. */
  reset() {
    this.world = {
      ...this.world,
      explained: undefined,
      active: 'A',
      minute: START,
      timelines: [freshTimeline(this.world.seed)],
    };
    this.playing = false;
    this.seek(START);
  }

  /** Replaces the whole world, for a new or loaded simulation. */
  load(world: World) {
    this.world = world;
    this.playing = false;
    this.speed = 1;
    this.seek(world.minute);
    this.dirty = false;
  }
}

/** Moments worth marking on the timeline. */
export const markersOf = (t: Timeline) =>
  t.log.filter((e) => e.kind === 'city' || e.kind === 'milestone');

export const describe = (world: World) => `${world.city}, Day ${dayOf(world.minute)}`;
export const decisionName = (id: DecisionId) => DECISIONS[id].building;
