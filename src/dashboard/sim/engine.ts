/**
 * Deterministic rules for the living city. The whole state is plain data and
 * moves forward one minute at a time; the same seed and the same commands
 * always give the same history. No AI, no network, no hidden randomness.
 */
import { feel, type Couple, type Feeling } from './bonds';
import { advanceLife, type Plan } from './life';
import { advanceTasks, answerTask, type Task, type TaskOrder } from './tasks';
import { DECISIONS, type DecisionId } from '../../data/decisions';
import {
  RESIDENTS,
  newcomerById,
  numberOf,
  personById,
  type Person,
  type PersonId,
} from '../../data/people';
import {
  DAY,
  START,
  dayOf,
  isWeekend,
  minuteOfDay,
  noise,
  time12,
  weatherAt,
  clock,
} from './calendar';
import {
  CHOICES,
  NEXT_ACTIONS,
  allowedActions,
  friendFor,
  type ChoiceId,
  type Emotion,
  type NextAction,
} from './choices';
import {
  INSIDE,
  NODES,
  SEATS,
  SITES,
  SPOTS,
  findPath,
  lengthOf,
  isOpenAir,
  placeById,
  walkAlong,
  type PlaceId,
} from './places';
import {
  SHIFT_MINUTES,
  jobById,
  type Job,
  type JobId,
  type OfferAnswer,
  type OfferRecord,
} from './jobs';
import type { Bank } from './bank';
import { runEconomy, type Deal } from './economy';
import { builtAt, MODELS, placeName, runGrowth, type Built } from './growth';
import { flatOf, housingPerDay, type Homes } from './homes';
import { remember as keep, type Category, type Memory } from './memory';
import type { Line, Since, Tx } from './money';
import { PAYDAY, dearer, payday, type Slip, type Treasury, type Trouble } from './policies';
import { sell, type Shop } from './shop';
import {
  TALK_MINUTES,
  TOPIC_LABEL,
  changeFor,
  free,
  move,
  share,
  stageOf,
  tieOf,
  together,
  type Talk,
  type Tie,
} from './social';
import { advanceCalls, type Call, type Callback, type CallOrder, type Party } from './calls';

export type { Memory };

/** Metres walked in one simulated minute. */
export const WALK_SPEED = 2.4;
export const BUILD_MINUTES = DAY;

export type BlockKind = 'work' | 'study' | 'meal' | 'leisure' | 'sleep' | 'rest' | 'visit';
export type Block = { place: PlaceId; inside: boolean; kind: BlockKind; text: string };

export type Agent = {
  id: PersonId;
  /** Node they stand on, or are walking towards. */
  at: number;
  place: PlaceId;
  inside: boolean;
  path: number[] | null;
  walked: number;
  /** The last time they went indoors: where, the exact minute, how far they walked, and past how many doors. */
  came?: { place: PlaceId; at: number; walk: number; doors: number };
  activity: string;
  kind: BlockKind;
  /** Which block of the day they are on, as `day * 10 + slot`. */
  slot: number;
  detour: { place: PlaceId; until: number; text: string; plan?: string } | null;
  /** Their telephone is out: a call or a message, ringing until it is answered. */
  phone?: {
    task: string;
    mode: 'phone' | 'text';
    with: Party;
    since: number;
    ringing?: boolean;
  };
  resting: boolean;
  energy: number;
  happiness: number;
  outlook: number;
  drain: number;
  income: number;
  savings: number;
  earned: number;
  spent: number;
  employed: boolean;
  education: boolean;
  healthcare: boolean;
  visits: number;
  met: PersonId[];
  bonds: Partial<Record<PersonId, number>>;
  /** Blocks of the day changed by city decisions. */
  changes: Partial<Record<number, Block>>;
  memories: Memory[];
  say: { text: string; until: number } | null;
  /** Missing in states saved before residents made choices. */
  decisions?: Decided[];
  /** Standing talking to someone until this minute. */
  talk?: { with: PersonId; id: string; from: number; until: number } | null;
  talkedAt?: number;
  /** The visitor's request they are caught up in, which the routine waits for. */
  task?: string | null;
  /** A feeling left by something that happened, which fades. */
  feeling?: { emotion: Feeling; since: number };
  /** A role taken up through a job offer. */
  job?: {
    id: JobId;
    title: string;
    employer: string;
    since: number;
    slots: number[];
    hours: string;
    /** Work shifts completed for this employer, and minutes counted in the current one. */
    shifts?: number;
    shift?: { slot: number; minutes: number };
    /** Paid at the current salary. */
    paid?: number;
    paydays?: number;
  };
  /** Thirtieths of a rupee still owed, so thirty paydays add up to a month's pay. */
  carry?: number;
  /** Hundredths of a rupee of income tax still owed, the latest payday, and all tax paid. */
  taxCarry?: number;
  slip?: Slip;
  taxed?: number;
  /** A course or check-up at a building of the visitor's own, and what it took the place of. */
  appointment?: { place: PlaceId; slot: number; minutes: number; before?: Block };
};

/** An answer to a choice, from the model or from the built-in rules. */
export type Answer = {
  who: PersonId;
  choice: ChoiceId;
  action: string;
  next: NextAction;
  emotion: Emotion;
  reason: string;
  source: 'ai' | 'rules';
  /** What this person had in mind: friends, friction, memories. */
  because?: string[];
};
export type Decided = Answer & { minute: number; label: string };

export type Project = { start: number; opened: boolean; applied: PersonId[] };

export type CityState = {
  seed: number;
  minute: number;
  /** Commands carried out and events told so far, so a replay never repeats either. */
  applied: number;
  told: number;
  agents: Agent[];
  projects: Partial<Record<DecisionId, Project>>;
  /** Only pairs that have had something happen between them. */
  ties: Record<string, Tie>;
  social: { day: number; count: number; last: number };
  /** Numbers memories apart. */
  seq: number;
  /** Requests made of residents, oldest first. */
  tasks?: Task[];
  /** What residents mean to do, and what came of it. */
  plans?: Plan[];
  couples?: Couple[];
  /** When someone last said no to a request, by what, who and whom. */
  refused?: Record<string, number>;
  /** Job offers already answered, so each is processed once. */
  offers?: Partial<Record<JobId, OfferRecord>>;
  /** Paydays after this minute carry their remainder; earlier ones stay as they were lived. */
  payFrom?: number;
  /** When each part of the economy begins, and which timeline numbers its transactions. */
  since?: Since;
  lines?: Line[];
  /** Transactions so far. */
  txs?: number;
  shop?: Shop;
  bank?: Bank;
  homes?: Homes;
  /** The treasury and its tax, a passing scenario, and buildings by plot. */
  city?: Treasury;
  scenario?: Trouble;
  built?: Partial<Record<PlaceId, Built>>;
  /** Calls promised to the visitor. */
  callbacks?: Callback[];
  /** Telephone calls, oldest first. */
  calls?: Call[];
  /** Residents who have the visitor's number. */
  knows?: PersonId[];
};

export type EventKind =
  'move' | 'work' | 'money' | 'social' | 'rest' | 'city' | 'milestone' | 'decision' | 'talk';
export type CityEvent = {
  minute: number;
  kind: EventKind;
  text: string;
  who?: PersonId;
  place?: PlaceId;
  /** Set on a resident's choice or conversation: who made it. */
  source?: 'ai' | 'assisted' | 'rules';
  /** The conversation this reports. */
  talk?: string;
  /** The money that moved, exactly as it did. The log is the city's ledger. */
  tx?: Tx;
  /** Set on a change made through World Controls or Build, and on what it brought about. */
  policy?: PolicyKind;
};
export type PolicyKind = 'salary' | 'price' | 'tax' | 'scenario' | 'building' | 'arrival';
/** Something done to the city from outside the rules, replayed at the same minute. */
type Orders = {
  build: DecisionId;
  decide: Answer;
  talk: Talk;
  offer: OfferAnswer;
  deal: Deal;
  task: TaskOrder;
  call: CallOrder;
};
export type Command = {
  [K in keyof Orders]: { minute: number } & Pick<Orders, K> & {
      [Other in Exclude<keyof Orders, K>]?: never;
    };
}[keyof Orders];
export type Tell = (event: Omit<CityEvent, 'minute'>) => void;

/* --------------------------------- Routines -------------------------------- */

const HOMES: Record<PersonId, PlaceId> = {
  aarav: 'home1',
  dev: 'home1',
  meera: 'home2',
  vikram: 'home2',
  ishaan: 'home2',
  kabir: 'home3',
  arjun: 'home3',
  anaya: 'home4',
  riya: 'home4',
  tara: 'home4',
  // Only a stand-in: newcomers always have a flat, and their routine calls it by this name.
  noor: 'home1',
  leo: 'home1',
  zoya: 'home1',
  omar: 'home1',
};
/** Where someone lives now: their flat, once homes keep accounts. */
export const homeOf = (state: CityState, id: PersonId): PlaceId =>
  flatOf(state, id)?.place ?? HOMES[id];

export const SLOTS = [7 * 60, 9 * 60, 12 * 60 + 30, 15 * 60, 18 * 60 + 30, 22 * 60];

/** Place, `in` or `out`, and kind for the first five blocks of each resident's day. */
type Entry = [PlaceId, 'in' | 'out', BlockKind];
const DAYS: Record<PersonId, [Entry, Entry, Entry, Entry, Entry]> = {
  aarav: [
    ['garden', 'out', 'leisure'],
    ['home1', 'in', 'work'],
    ['cafe', 'out', 'meal'],
    ['plaza', 'out', 'work'],
    ['cafe', 'out', 'leisure'],
  ],
  meera: [
    ['home2', 'in', 'leisure'],
    ['hospital', 'in', 'work'],
    ['plaza', 'out', 'meal'],
    ['hospital', 'in', 'work'],
    ['garden', 'out', 'leisure'],
  ],
  kabir: [
    ['grocery', 'out', 'work'],
    ['grocery', 'out', 'work'],
    ['grocery', 'in', 'meal'],
    ['grocery', 'in', 'work'],
    ['grocery', 'out', 'work'],
  ],
  anaya: [
    ['home4', 'in', 'study'],
    ['university', 'in', 'study'],
    ['plaza', 'out', 'meal'],
    ['university', 'in', 'study'],
    ['garden', 'out', 'leisure'],
  ],
  arjun: [
    ['home3', 'in', 'leisure'],
    ['plaza', 'out', 'work'],
    ['cafe', 'out', 'meal'],
    ['office', 'in', 'work'],
    ['garden', 'out', 'leisure'],
  ],
  riya: [
    ['garden', 'out', 'leisure'],
    ['plaza', 'out', 'work'],
    ['grocery', 'out', 'meal'],
    ['plaza', 'out', 'work'],
    ['cafe', 'out', 'leisure'],
  ],
  vikram: [
    ['home2', 'in', 'leisure'],
    ['tower', 'in', 'work'],
    ['cafe', 'out', 'meal'],
    ['tower', 'in', 'work'],
    ['grocery', 'out', 'leisure'],
  ],
  ishaan: [
    ['home2', 'in', 'work'],
    ['university', 'in', 'work'],
    ['university', 'in', 'meal'],
    ['plaza', 'out', 'work'],
    ['garden', 'out', 'leisure'],
  ],
  tara: [
    ['home4', 'in', 'leisure'],
    ['grocery', 'out', 'work'],
    ['plaza', 'out', 'meal'],
    ['office', 'in', 'work'],
    ['plaza', 'out', 'leisure'],
  ],
  dev: [
    ['grocery', 'out', 'work'],
    ['cafe', 'in', 'work'],
    ['cafe', 'out', 'work'],
    ['cafe', 'in', 'work'],
    ['cafe', 'out', 'work'],
  ],
  noor: [
    ['home1', 'in', 'leisure'],
    ['hospital', 'in', 'work'],
    ['plaza', 'out', 'meal'],
    ['hospital', 'in', 'work'],
    ['cafe', 'out', 'leisure'],
  ],
  leo: [
    ['garden', 'out', 'leisure'],
    ['office', 'in', 'work'],
    ['cafe', 'out', 'meal'],
    ['office', 'in', 'work'],
    ['plaza', 'out', 'leisure'],
  ],
  zoya: [
    ['cafe', 'in', 'work'],
    ['cafe', 'in', 'work'],
    ['plaza', 'out', 'meal'],
    ['home1', 'in', 'leisure'],
    ['garden', 'out', 'leisure'],
  ],
  omar: [
    ['home1', 'in', 'work'],
    ['university', 'in', 'work'],
    ['grocery', 'out', 'meal'],
    ['university', 'in', 'work'],
    ['plaza', 'out', 'leisure'],
  ],
};
/** Essential services stay open at weekends. */
const ALWAYS_ON: PersonId[] = ['kabir', 'dev', 'meera', 'noor', 'zoya'];

/** Where a city decision changes someone's day: resident, block, inside or out. */
const SHIFTS: Record<DecisionId, Partial<Record<PersonId, [number, 'in' | 'out']>>> = {
  company: { aarav: [1, 'in'], riya: [3, 'in'], arjun: [1, 'out'], anaya: [4, 'in'] },
  university: {
    anaya: [3, 'in'],
    ishaan: [1, 'in'],
    aarav: [3, 'in'],
    tara: [4, 'in'],
    riya: [1, 'out'],
  },
  hospital: {
    meera: [3, 'in'],
    anaya: [4, 'in'],
    aarav: [3, 'in'],
    arjun: [1, 'out'],
    riya: [3, 'out'],
  },
};

/** When a block begins for someone today: the hour, plus or minus a few minutes. */
const blockStart = (seed: number, day: number, who: number, slot: number) =>
  SLOTS[slot] + Math.round((noise(seed, day, who, slot) - 0.5) * 24);

export function slotAt(seed: number, minute: number, id: PersonId) {
  const who = numberOf(id);
  const day = dayOf(minute);
  const m = minuteOfDay(minute);
  let slot = -1;
  for (let s = 0; s < SLOTS.length; s++) if (m >= blockStart(seed, day, who, s)) slot = s;
  return day * 10 + slot;
}

export function blockFor(state: CityState, a: Agent, slotKey: number): Block {
  const slot = (slotKey % 10) as number;
  const home = homeOf(state, a.id);
  const { routine } = personById(a.id);
  // Before the first block of the day `slotKey % 10` is 9 (minus one).
  if (slot === 9 || slot === 5)
    return { place: home, inside: true, kind: 'sleep', text: 'Sleeping at home' };
  const who = numberOf(a.id);
  const [place, where, kind] = DAYS[a.id][slot];
  let block: Block = {
    // The routine names the first home; someone who moved spends that time at the new one.
    place: place === HOMES[a.id] ? home : place,
    inside: where === 'in',
    kind,
    text: routine[slot][1],
  };
  const changed = a.changes[slot];
  if (changed) block = changed;
  if (isWeekend(state.minute) && (slot === 1 || slot === 3) && !ALWAYS_ON.includes(a.id)) {
    const pick = Math.floor(noise(state.seed, dayOf(state.minute), who, slot, 5) * 3);
    block = [
      { place: 'plaza', inside: false, kind: 'leisure', text: 'Weekend at the fountain' },
      { place: 'garden', inside: false, kind: 'leisure', text: 'Weekend in the Falls Garden' },
      { place: 'cafe', inside: false, kind: 'meal', text: 'A slow weekend coffee' },
    ][pick] as Block;
  }
  if (isOpenAir(block.place) && weatherAt(state.seed, state.minute) === 'rain')
    block = { place: home, inside: true, kind: 'rest', text: 'Sheltering at home from the rain' };
  return block;
}

/* ---------------------------------- State --------------------------------- */

/** Someone as they begin their time in the city. */
export function agentFrom(
  seed: number,
  r: Person,
  start: Pick<Agent, 'at' | 'place' | 'inside' | 'activity'> & { minute: number }
): Agent {
  const { minute, at, place, inside, activity } = start;
  return {
    id: r.id,
    at,
    place,
    inside,
    path: null,
    walked: 0,
    activity,
    kind: 'rest',
    slot: slotAt(seed, minute, r.id),
    detour: null,
    resting: false,
    energy: r.energy,
    happiness: r.happiness,
    outlook: r.happiness,
    drain: 0,
    income: r.income,
    savings: r.savings,
    earned: 0,
    spent: 0,
    employed: r.employed,
    education: r.education,
    healthcare: r.healthcare,
    visits: 0,
    met: [],
    bonds: Object.fromEntries(
      r.relationships.map(([id]) => [
        id,
        45 + Math.round(noise(seed, numberOf(r.id), numberOf(id)) * 25),
      ])
    ),
    changes: {},
    memories: [
      {
        minute,
        text: r.memory,
        id: `${r.id}-${minute}-0`,
        category: 'personal',
        importance: 3,
        related: [],
        emotion: 'calm',
        source: null,
      },
    ],
    say: null,
  };
}

export const createState = (seed: number): CityState => ({
  seed,
  minute: START,
  applied: 0,
  told: 0,
  projects: {},
  ties: {},
  social: { day: 0, count: 0, last: 0 },
  seq: 1,
  agents: RESIDENTS.map((r) =>
    agentFrom(seed, r, {
      minute: START,
      at: INSIDE.get(HOMES[r.id])!,
      place: HOMES[r.id],
      inside: true,
      activity: 'Waking up at home',
    })
  ),
});

const remember = (state: CityState, a: Agent, text: string, note: Parameters<typeof keep>[3]) =>
  keep(a, state.minute, text, note, state.seq++);
const name = (id: PersonId) => personById(id).name;
export const agentOf = (state: CityState, id: PersonId) => {
  // The ten always come first and in order; whoever came later stands where they arrived.
  const usual = state.agents[numberOf(id)];
  return usual?.id === id ? usual : state.agents.find((a) => a.id === id)!;
};
const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** Can someone go indoors here yet? Development plots only admit people once open. */
export const isOpen = (state: CityState, place: PlaceId) => {
  const own = builtAt(state, place);
  if (own) return own.opened;
  const project = (Object.keys(SITES) as DecisionId[]).find((d) => SITES[d] === place);
  return !project || !!state.projects[project]?.opened;
};

/** Somewhere to be outside a place: a seat for meals and free time, otherwise room to stand. */
export function freeSpot(state: CityState, a: Agent, block: Block) {
  const taken = new Set(state.agents.filter((o) => o !== a && !o.inside).map((o) => o.at));
  const offset = numberOf(a.id);
  const from = (all: number[] = []) =>
    all.map((_, i) => all[(i + offset) % all.length]).filter((s) => !taken.has(s));
  if (block.kind === 'meal' || block.kind === 'leisure') {
    const seats = from(SEATS.get(block.place));
    // As near as possible to friends who are already there, otherwise the usual seat.
    const friends = personById(a.id)
      .relationships.map(([id]) => agentOf(state, id))
      .filter((o) => !o.inside && o.place === block.place)
      .map((o) => NODES[o.at]);
    const gap = (s: number) =>
      Math.min(...friends.map((f) => Math.hypot(f.x - NODES[s].x, f.z - NODES[s].z)));
    if (friends.length) seats.sort((p, q) => gap(p) - gap(q));
    if (seats.length) return seats[0];
  }
  return from(SPOTS.get(block.place))[0];
}

export function setOff(state: CityState, a: Agent, block: Block, tell: Tell) {
  const inside = block.inside && isOpen(state, block.place);
  a.activity = block.text;
  a.kind = block.kind;
  if (a.place === block.place && a.inside === inside) return arrive(state, a, tell, false);
  const spots = SPOTS.get(block.place) ?? [];
  const free = freeSpot(state, a, block);
  const goInside = inside || free === undefined;
  const target =
    goInside && INSIDE.has(block.place) ? INSIDE.get(block.place)! : (free ?? spots[0]);
  if (a.place === homeOf(state, a.id) && a.inside)
    tell({ kind: 'move', text: `${name(a.id)} left home.`, who: a.id, place: a.place });
  else if (block.place === homeOf(state, a.id))
    tell({ kind: 'move', text: `${name(a.id)} is heading home.`, who: a.id, place: a.place });
  a.path = findPath(a.at, target);
  a.walked = 0;
  a.at = target;
  a.place = block.place;
  a.inside = goInside && INSIDE.has(block.place);
}

/** Pays for something. Part of the price goes to the shopkeeper. */
export function buy(
  state: CityState,
  a: Agent,
  price: number,
  from: 'cafe' | 'grocery',
  tell: Tell
) {
  const owner = agentOf(state, from === 'cafe' ? 'dev' : 'kabir');
  if (owner === a) return;
  // Once the grocery keeps books of its own, its customers pay the shop, not the shopkeeper.
  if (from === 'grocery' && state.shop) return void sell(state, a, tell);
  if (a.savings < price) return;
  const share = Math.round(price * 0.35);
  a.savings -= price;
  a.spent += price;
  owner.savings += share;
  owner.earned += share;
  a.visits += 1;
  const what = from === 'cafe' ? 'ordered at Corner Coffee' : 'shopped at Green Basket';
  tell({ kind: 'money', text: `${name(a.id)} ${what} for ₹${price}.`, who: a.id, place: from });
}

function arrive(state: CityState, a: Agent, tell: Tell, walked: boolean) {
  if (a.path && a.inside) {
    const walk = lengthOf(a.path);
    const doors = [...INSIDE.values()].includes(a.path[0]) ? 2 : 1;
    a.came = { place: a.place, at: state.minute - (a.walked - walk) / WALK_SPEED, walk, doors };
  }
  a.path = null;
  a.walked = 0;
  if (a.detour) return;
  const at = placeName(state, a.place);
  if (a.place === homeOf(state, a.id)) {
    if (walked) tell({ kind: 'rest', text: `${name(a.id)} got home.`, who: a.id, place: a.place });
    return;
  }
  if (a.place === 'cafe') buy(state, a, dearer(state, 180), 'cafe', tell);
  else if (a.place === 'grocery') buy(state, a, 240, 'grocery', tell);
  if (!walked) return;
  if (a.kind === 'work')
    tell({ kind: 'work', text: `${name(a.id)} started work at ${at}.`, who: a.id, place: a.place });
  else if (a.kind === 'study')
    tell({
      kind: 'work',
      text: `${name(a.id)} began studying at ${at}.`,
      who: a.id,
      place: a.place,
    });
  else if (isOpenAir(a.place))
    tell({ kind: 'move', text: `${name(a.id)} arrived at ${at}.`, who: a.id, place: a.place });
}

/** Carries out a city decision: work starts, and the people it touches come to look. */
export function build(state: CityState, id: DecisionId, tell: Tell) {
  // Nothing goes up on a plot that is taken.
  if (state.projects[id] || builtAt(state, SITES[id])) return;
  const d = DECISIONS[id];
  const site = SITES[id];
  state.projects[id] = { start: state.minute, opened: false, applied: [] };
  tell({ kind: 'city', text: `Construction of ${d.building} has begun.`, place: site });
  const m = minuteOfDay(state.minute);
  for (const who of d.affected) {
    const a = agentOf(state, who);
    remember(state, a, `Heard that ${d.building} is being built.`, {
      category: 'city',
      importance: 3,
      emotion: 'curious',
      source: state.told - 1,
    });
    if (m < 7 * 60 || m > 21 * 60 || a.kind === 'sleep') continue;
    a.talk = null;
    a.say = { text: 'Something new is coming!', until: state.minute + 45 };
    a.detour = { place: site, until: state.minute + 75, text: `Watching ${d.building} go up` };
    tell({
      kind: 'social',
      text: `${name(who)} went to see the ${d.building} site.`,
      who,
      place: site,
    });
  }
}

/** Applies a recorded choice. Anything not offered to this person now is ignored. */
export function choose(state: CityState, answer: Answer, tell: Tell) {
  const a = agentOf(state, answer.who);
  const action = allowedActions(a, answer.choice).find((x) => x.id === answer.action);
  if (!action) return;
  const e = action.effect;
  const friend = friendFor(state.seed, dayOf(state.minute), a.id);
  if (e.cost) {
    const before = a.savings;
    a.savings -= e.cost;
    a.spent += e.cost;
    const floor = personById(a.id).income * 0.3;
    if (before >= floor && a.savings < floor)
      remember(state, a, `Money got tight after ${action.label.toLowerCase()}.`, {
        category: 'finance',
        importance: 4,
        emotion: 'worried',
        source: state.told,
      });
  }
  if (e.income) a.income += e.income;
  if (e.employed) a.employed = true;
  if (e.education) a.education = true;
  a.outlook = clamp(a.outlook + (e.happiness ?? 0) / 2);
  a.happiness = clamp(a.happiness + (e.happiness ?? 0));
  a.energy = clamp(a.energy + (e.energy ?? 0));
  if (e.bond) {
    if (a.bonds[friend] !== undefined) a.bonds[friend] = clamp(a.bonds[friend]! + e.bond);
    const tie = move(state, a.id, friend, { friendship: e.bond / 2, familiarity: 2 });
    share(tie, state.minute, `${name(a.id)}: ${action.label}`);
  }
  const place = NEXT_ACTIONS[answer.next].place;
  if (place)
    a.detour = {
      place: place === 'home' ? homeOf(state, a.id) : place,
      until: state.minute + 45,
      text: action.label,
    };
  const label = `${CHOICES[answer.choice].title}: ${action.label}`;
  a.decisions = [{ ...answer, minute: state.minute, label }, ...(a.decisions ?? [])].slice(0, 6);
  const kind: Record<ChoiceId, Category> = {
    job: 'career',
    career: 'career',
    education: 'personal',
    money: 'finance',
    business: 'finance',
    social: 'friendship',
    goal: 'personal',
  };
  remember(state, a, `${label}. ${answer.reason}`, {
    category: e.employed || e.education ? 'achievement' : kind[answer.choice],
    importance: e.employed || e.cost ? 4 : 2,
    related: e.bond ? [friend] : [],
    emotion: answer.emotion,
    source: state.told,
  });
  a.say = { text: action.label, until: state.minute + 20 };
  tell({
    kind: 'decision',
    text: `${name(a.id)} chose to ${action.label[0].toLowerCase()}${action.label.slice(1)}.`,
    who: a.id,
    place: a.place,
    source: answer.source,
  });
}

/**
 * Carries out a recorded conversation. Ignored unless both are still free and
 * in the same place; the tone and topic alone decide what it changes.
 */
export function converse(state: CityState, talk: Talk, tell: Tell) {
  const [first, second] = talk.with;
  const a = agentOf(state, first);
  const b = agentOf(state, second);
  if (talk.task) return answerTask(state, talk, tell);
  if (first === second || !free(a, state.minute) || !free(b, state.minute) || !together(a, b))
    return;
  const before = stageOf(tieOf(state, first, second));
  const change = changeFor(talk.tone, talk.topic);
  const tie = move(state, first, second, change);
  tie.count += 1;
  tie.last = state.minute;
  const topic = TOPIC_LABEL[talk.topic].toLowerCase();
  share(
    tie,
    state.minute,
    `Talked about ${topic}${talk.tone === 'negative' ? ' and disagreed' : ''}`
  );
  const day = dayOf(state.minute);
  state.social = {
    day,
    count: (state.social.day === day ? state.social.count : 0) + 1,
    last: state.minute,
  };
  for (const [p, q] of [
    [a, b],
    [b, a],
  ]) {
    p.talk = { with: q.id, id: talk.id, from: state.minute, until: state.minute + TALK_MINUTES };
    p.talkedAt = state.minute;
    p.say = null;
    p.happiness = clamp(
      p.happiness + (talk.tone === 'negative' ? -3 : talk.tone === 'positive' ? 2 : 0)
    );
    if (p.bonds[q.id] !== undefined) p.bonds[q.id] = clamp(p.bonds[q.id]! + change.friendship);
    const said = talk.lines.find((l) => l.who === q.id)?.text;
    remember(
      state,
      p,
      `${talk.tone === 'negative' ? 'Disagreed with' : 'Talked with'} ${name(q.id)} about ${topic}.${said ? ` ${name(q.id)} said: “${said}”` : ''}`,
      {
        category: talk.tone === 'negative' ? 'conflict' : 'conversation',
        importance: talk.tone === 'negative' ? 4 : 3,
        related: [q.id],
        emotion:
          talk.tone === 'negative' ? 'frustrated' : talk.tone === 'positive' ? 'content' : 'calm',
        source: state.told,
      }
    );
  }
  tell({
    kind: 'talk',
    text: `${name(first)} and ${name(second)} ${talk.tone === 'negative' ? 'disagreed over' : 'talked about'} ${topic}.`,
    who: first,
    place: a.place,
    source: talk.source,
    talk: talk.id,
  });
  if (lives(state) && talk.tone !== 'neutral')
    for (const p of [a, b])
      feel(state, p, talk.tone === 'positive' ? 'happy' : tie.conflict >= 20 ? 'angry' : 'sad');
  const after = stageOf(tie);
  if (after !== before) {
    const now =
      after === 'Rival'
        ? 'have become rivals'
        : after === 'Stranger'
          ? 'have drifted apart'
          : `are now ${after === 'Acquaintance' ? 'acquaintances' : `${after.toLowerCase()}s`}`;
    tell({ kind: 'social', text: `${name(first)} and ${name(second)} ${now}.`, who: first });
    for (const [p, q] of [
      [a, b],
      [b, a],
    ])
      remember(state, p, `${name(q.id)} and I ${now}.`, {
        category: after === 'Rival' ? 'conflict' : 'friendship',
        importance: 5,
        related: [q.id],
        emotion: after === 'Rival' ? 'frustrated' : 'grateful',
        source: state.told - 1,
      });
  }
}

/** The routine block's kind, with any change a city decision or a job made to it. */
const kindAt = (a: Agent, slot: number) => (a.changes[slot] ?? { kind: DAYS[a.id][slot][2] }).kind;

export const occupationOf = (a: Agent) => a.job?.title ?? personById(a.id).occupation;

/** What someone does for a living right now: role, employer, pay and hours. */
export function careerOf(state: CityState, id: PersonId) {
  const a = agentOf(state, id);
  if (a.job)
    return { title: a.job.title, employer: a.job.employer, pay: a.income, hours: a.job.hours };
  // A city project can hire someone outright; then their work has moved to its building.
  const hired =
    RESIDENTS.some((r) => r.id === id && DECISIONS.company.effects[r.id].employed) &&
    Object.values(a.changes).some((c) => c?.kind === 'work' && c.place === SITES.company);
  return {
    title: personById(id).occupation,
    employer: hired
      ? placeById(SITES.company).name
      : a.employed
        ? (EMPLOYERS[id] ?? newcomerById(id)!.employer)
        : 'No employer',
    pay: a.income,
    // Someone without work may still have workshops in their day; those are not hours.
    hours: a.employed ? hoursOf(a) : 'No work hours',
  };
}

/** Who each resident works for at the start. */
const EMPLOYERS: Partial<Record<PersonId, string>> = {
  aarav: 'Freelance',
  meera: 'Chronoville Hospital',
  kabir: 'Own shop, Green Basket',
  anaya: 'No employer',
  arjun: 'Own practice',
  riya: 'Freelance',
  vikram: 'Own business, Skyline Tower',
  ishaan: 'Chronoville University',
  tara: 'City newsroom, Civic Offices',
  dev: 'Corner Coffee',
};

/** The stretches of the routine spent working, such as "09:00 AM – 12:30 PM". */
function hoursOf(a: Agent) {
  const times = personById(a.id).routine;
  const spans: [number, number][] = [];
  for (let s = 0; s < 5; s++) {
    if (kindAt(a, s) !== 'work') continue;
    const last = spans.at(-1);
    if (last && last[1] === s) last[1] = s + 1;
    else spans.push([s, s + 1]);
  }
  return spans.length
    ? spans.map(([x, y]) => `${time12(times[x][0])} – ${time12(times[y][0])}`).join(' and ')
    : 'No set hours';
}

/**
 * Records a resident's answer to a job offer. Each offer is answered once; on
 * acceptance the role, pay and weekday routine change from this minute, and the
 * ordinary evening payroll pays the new rate.
 */
export function answerOffer(state: CityState, answer: OfferAnswer, tell: Tell) {
  const job = jobById(answer.id);
  if (!job || !isOfferOpen(state, job)) return;
  const a = agentOf(state, job.who);
  (state.offers ??= {})[job.id] = { ...answer, minute: state.minute };
  if (answer.accept) {
    // The previous working day ends. Evening workshops and the like stay.
    for (const s of a.job?.slots ?? [1, 3])
      if (a.employed && kindAt(a, s) === 'work')
        a.changes[s] = {
          place: homeOf(state, a.id),
          inside: true,
          kind: 'leisure',
          text: 'Time of their own',
        };
    for (const s of job.slots)
      a.changes[s] = { place: SITES.company, inside: true, kind: 'work', text: job.doing };
    a.job = {
      id: job.id,
      title: job.title,
      employer: job.employer,
      since: state.minute,
      slots: job.slots,
      hours: job.hours,
      // Time served with the employer carries over; pay is counted afresh.
      shifts: a.job?.shifts ?? 0,
      shift: a.job?.shift,
    };
    a.employed = true;
    a.income = job.pay;
    // Look at the clock again, so a shift already under way starts now.
    a.slot = -1;
    a.detour = null;
  }
  const promotion = !!job.requires;
  const verb = answer.accept ? 'accepted' : 'declined';
  const what = promotion ? `promotion to ${job.title}` : `${job.employer}’s ${job.title} offer`;
  a.happiness = clamp(a.happiness + (answer.accept ? 4 : 1));
  a.say = {
    text: answer.accept
      ? promotion
        ? 'I got promoted!'
        : 'I’m taking the job!'
      : 'Not for me, thank you.',
    until: state.minute + 20,
  };
  remember(
    state,
    a,
    `${answer.accept ? 'Accepted' : 'Declined'} ${promotion ? 'a' : 'the'} ${what}. ${answer.reason}`,
    {
      category: 'career',
      importance: 5,
      emotion: answer.emotion,
      source: state.told,
    }
  );
  tell({
    kind: 'milestone',
    text: `${name(a.id)} ${verb} ${promotion ? 'a ' : ''}${what}${
      promotion && answer.accept
        ? `, effective Day ${dayOf(state.minute)}, ${clock(state.minute)}`
        : ''
    }: ${answer.reason}`,
    who: a.id,
    place: SITES.company,
    source: answer.source,
  });
}

/** How far someone is towards a promotion, from what has actually happened. */
export function promotionProgress(state: CityState, job: Job) {
  const a = agentOf(state, job.who);
  const holds = a.job?.id === job.requires?.job;
  const shifts = a.job?.shifts ?? 0;
  const needed = job.requires?.shifts ?? 0;
  return { holds, shifts, needed, eligible: holds && shifts >= needed };
}

/** Company open, not yet answered and, for a promotion, earned. */
export const isOfferOpen = (state: CityState, job: Job) =>
  !!state.projects.company?.opened &&
  !state.offers?.[job.id] &&
  (!job.requires || promotionProgress(state, job).eligible);

/** When each person's life changes after opening: at once, a day later or two days later. */
const LAG = { 10: 0, 20: DAY, 30: 2 * DAY } as const;

function advanceProjects(state: CityState, tell: Tell) {
  for (const id of Object.keys(state.projects) as DecisionId[]) {
    const p = state.projects[id]!;
    const d = DECISIONS[id];
    const site = SITES[id];
    const opening = p.start + BUILD_MINUTES;
    if (!p.opened && state.minute >= opening) {
      p.opened = true;
      tell({ kind: 'city', text: `${d.building} opened its doors.`, place: site });
    }
    if (!p.opened) continue;
    for (const r of RESIDENTS) {
      const e = d.effects[r.id];
      if (p.applied.includes(r.id) || state.minute < opening + LAG[e.day]) continue;
      p.applied.push(r.id);
      const a = agentOf(state, r.id);
      a.income += e.income ?? 0;
      a.outlook = clamp(a.outlook + e.happiness);
      a.drain += (e.energy ?? 0) / 100;
      if (e.employed) a.employed = true;
      if (e.education) a.education = true;
      if (e.healthcare) a.healthcare = true;
      // A job taken by offer keeps its own hours.
      const shift = a.job ? undefined : SHIFTS[id][r.id];
      if (shift)
        a.changes[shift[0]] = {
          place: site,
          inside: shift[1] === 'in',
          kind: id === 'university' && r.id !== 'ishaan' && r.id !== 'riya' ? 'study' : 'work',
          text: e.activity,
        };
      if (e.reaction) a.say = { text: e.reaction, until: state.minute + 60 };
      remember(state, a, e.outcome, {
        category: e.employed || e.education ? 'achievement' : 'city',
        importance: 5,
        emotion: e.happiness >= 0 ? 'hopeful' : 'worried',
        source: state.told,
      });
      tell({ kind: 'milestone', text: `${r.name}: ${e.outcome}`, who: r.id, place: site });
    }
    // A second hospital brings everyone within reach of care the next day.
    if (id === 'hospital' && state.minute === opening + DAY)
      for (const a of state.agents) a.healthcare = true;
  }
}

function meetings(state: CityState, tell: Tell) {
  for (const a of state.agents) {
    if (a.path || a.kind === 'sleep' || a.place === homeOf(state, a.id)) continue;
    for (const [otherId, kind] of personById(a.id).relationships) {
      const b = agentOf(state, otherId);
      if (b.path || b.kind === 'sleep' || b.place !== a.place || b.inside !== a.inside) continue;
      if (a.met.includes(b.id) || b.met.includes(a.id)) continue;
      a.met.push(b.id);
      b.met.push(a.id);
      for (const [p, q] of [
        [a, b],
        [b, a],
      ]) {
        if (p.bonds[q.id] !== undefined) p.bonds[q.id] = clamp(p.bonds[q.id]! + 2);
        p.happiness = clamp(p.happiness + 1.5);
        remember(state, p, `Caught up with ${name(q.id)} at ${placeName(state, p.place)}.`, {
          category: 'friendship',
          importance: 1,
          related: [q.id],
          emotion: 'content',
          source: state.told,
        });
      }
      const tie = move(state, a.id, b.id, { friendship: 0.5, familiarity: 1.5, conflict: -0.5 });
      share(tie, state.minute, `Caught up at ${placeName(state, a.place)}`);
      tell({
        kind: 'social',
        text: `${name(a.id)} met ${name(b.id)} (${kind.toLowerCase()}) at ${placeName(state, a.place)}.`,
        who: a.id,
        place: a.place,
      });
    }
  }
}

/**
 * Food at home and bills for a day: a little over half of what someone first earned, less the rent
 * once that is collected by itself. Newcomers have paid rent from the start.
 */
export const livingCost = (state: CityState, id: PersonId) =>
  dearer(
    state,
    Math.round((personById(id).income * (newcomerById(id) ? 0.35 : 0.55)) / 30) -
      housingPerDay(state, id)
  );

/** Whether residents have begun leading their own lives at this moment of the timeline. */
export const lives = (state: CityState) => state.minute >= (state.since?.life ?? Infinity);

/** Moves the city on by one minute. */
export function step(state: CityState, tell: Tell) {
  state.minute += 1;
  const m = minuteOfDay(state.minute);
  if (m === 0)
    for (const a of state.agents) {
      a.met = [];
      const cost = livingCost(state, a.id);
      a.savings -= cost;
      a.spent += cost;
    }
  if (m === PAYDAY) payday(state, tell, name);
  runEconomy(state, tell);
  advanceProjects(state, tell);
  runGrowth(state, tell, (a, slot) => kindAt(a, slot) === 'work');
  advanceTasks(state, tell);
  if (lives(state)) advanceLife(state, tell);
  advanceCalls(state, tell);

  const raining = weatherAt(state.seed, state.minute) === 'rain';
  state.agents.forEach((a) => {
    if (a.say && state.minute >= a.say.until) a.say = null;
    if (a.talk && state.minute >= a.talk.until) a.talk = null;
    if (a.talk) {
      // Standing and talking: the day's routine resumes when they finish.
    } else if (a.path) {
      a.walked += WALK_SPEED;
      if (walkAlong(a.path, a.walked).done) arrive(state, a, tell, true);
    } else if (!a.task) {
      const slot = slotAt(state.seed, state.minute, a.id);
      if (a.detour) {
        if (state.minute >= a.detour.until) {
          a.detour = null;
          a.slot = -1;
        } else if (a.place !== a.detour.place)
          setOff(
            state,
            a,
            { place: a.detour.place, inside: false, kind: 'visit', text: a.detour.text },
            tell
          );
      }
      if (!a.detour) {
        if (!a.resting && a.energy < 16 && a.kind !== 'sleep') {
          a.resting = true;
          a.slot = slot;
          setOff(
            state,
            a,
            { place: homeOf(state, a.id), inside: true, kind: 'rest', text: 'Resting at home' },
            tell
          );
          tell({
            kind: 'rest',
            text: `${name(a.id)} is worn out and needs a rest.`,
            who: a.id,
            place: a.place,
          });
        } else if (a.slot !== slot && (!a.resting || a.energy > 45 || slot % 10 === 5)) {
          a.resting = false;
          a.slot = slot;
          setOff(state, a, blockFor(state, a, slot), tell);
        }
      }
    }
    // A shift is completed once enough of the job's own hours has been spent at the workplace.
    // A workshop in the same building, outside those hours, is not one.
    if (
      a.job?.slots.includes(a.slot % 10) &&
      a.kind === 'work' &&
      !a.path &&
      a.inside &&
      a.place === SITES.company
    ) {
      if (a.job.shift?.slot !== a.slot) a.job.shift = { slot: a.slot, minutes: 0 };
      if (++a.job.shift.minutes === SHIFT_MINUTES) a.job.shifts = (a.job.shifts ?? 0) + 1;
    }
    const asleep = a.kind === 'sleep' && !a.path;
    const rate = asleep
      ? 0.1
      : a.path
        ? -0.06
        : a.kind === 'work' || a.kind === 'study'
          ? -0.062
          : a.kind === 'rest'
            ? 0.12
            : -0.028;
    a.energy = clamp(a.energy + rate + (rate < 0 ? a.drain * 0.06 : 0));
    const target = clamp(
      a.outlook + Math.min(6, a.met.length * 2) - (a.energy < 25 ? 8 : 0) - (raining ? 2 : 0)
    );
    a.happiness += (target - a.happiness) * 0.003;
  });
  meetings(state, tell);
}

/* -------------------------------- Read-outs -------------------------------- */

export type CityStats = {
  population: number;
  employment: number;
  income: number;
  happiness: number;
  energy: number;
  savings: number;
  education: number;
  healthcare: number;
};

export function statsOf(state: CityState): CityStats {
  const n = state.agents.length;
  const sum = (f: (a: Agent) => number) => state.agents.reduce((t, a) => t + f(a), 0);
  return {
    population: n,
    employment: (sum((a) => +a.employed) / n) * 100,
    income: sum((a) => a.income) / n,
    happiness: sum((a) => a.happiness) / n,
    energy: sum((a) => a.energy) / n,
    savings: sum((a) => a.savings),
    education: (sum((a) => +a.education) / n) * 100,
    healthcare: (sum((a) => +a.healthcare) / n) * 100,
  };
}

/** 0 before work starts, 1 once open. */
export const progressOf = (state: CityState, id: DecisionId, fraction = 0) => {
  const p = state.projects[id];
  return p ? Math.min(1, (state.minute + fraction - p.start) / BUILD_MINUTES) : 0;
};

export const statusOf = (state: CityState, a: Agent) =>
  a.path
    ? `Walking to ${placeName(state, a.place)}`
    : a.kind === 'sleep'
      ? 'Asleep'
      : `${a.inside ? 'Inside' : 'At'} ${placeName(state, a.place)}`;

/** What kind of place this is right now; development plots change as they are built. */
export function kindOf(state: CityState, id: PlaceId) {
  const own = builtAt(state, id);
  if (own) return own.opened ? MODELS[own.model].kind : 'Under construction';
  const decision = (Object.keys(SITES) as DecisionId[]).find((d) => SITES[d] === id);
  if (!decision) return placeById(id).kind;
  const project = state.projects[decision];
  return project ? (project.opened ? 'Open to everyone' : 'Under construction') : 'Empty plot';
}

/** Where someone is `fraction` of the way through the current minute. */
export function positionOf(a: Agent, fraction = 0) {
  if (a.path) return walkAlong(a.path, a.walked + fraction * WALK_SPEED);
  const n = NODES[a.at];
  return { x: n.x, z: n.z, heading: 0, done: true };
}
