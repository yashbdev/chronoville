/**
 * How the city grows by the visitor's hand: a building of their choice on an empty plot, and new
 * people in its empty flats. Both use what is already there: the plots, the front doors, the rent
 * accounts, the daily routines and the walk network.
 */
import { NEWCOMERS, newcomerById, personById, type NewcomerId } from '../../data/people';
import { DAY, dayAndTime, minuteOfDay } from './calendar';
import {
  BUILD_MINUTES,
  agentFrom,
  setOff,
  slotAt,
  type Agent,
  type CityState,
  type Tell,
} from './engine';
import { flatById, flatName, isHome, moveIn, openFlats, type FlatId } from './homes';
import { remember } from './memory';
import { rupees, transfer } from './money';
import { INSIDE, NODES, PLACES, SITES, SPOTS, placeById, type PlaceId } from './places';

export type Model = 'residence' | 'library' | 'clinic';
export type Built = {
  plot: PlaceId;
  model: Model;
  name: string;
  start: number;
  opened: boolean;
};
export type GrowthDeal =
  | { type: 'construct'; plot: PlaceId; model: Model; name: string }
  | { type: 'arrive'; who: NewcomerId; flat: FlatId };

/** What can be built, and what it does for the city from the day it opens. */
export const MODELS: Record<
  Model,
  { title: string; kind: string; about: string; does: string; suggestion: string }
> = {
  residence: {
    title: 'Residence',
    kind: 'Homes',
    about: 'Three new flats, let by the housing trust.',
    does: 'Adds three flats that residents and newcomers can rent or buy.',
    suggestion: 'Willow House',
  },
  library: {
    title: 'Library',
    kind: 'Library',
    about: 'Reading rooms and evening courses, open to everyone.',
    does: 'Residents without education access study there and gain it. Others come to read.',
    suggestion: 'Lantern Library',
  },
  clinic: {
    title: 'Clinic',
    kind: 'Clinic',
    about: 'A neighbourhood clinic for check-ups.',
    does: 'Residents without healthcare access come for a check-up and gain it.',
    suggestion: 'Riverside Clinic',
  },
};
export const MODEL_IDS = Object.keys(MODELS) as Model[];
export const PLOTS: ReadonlyArray<PlaceId> = Object.values(SITES);

/** Monthly rents of the three flats in a new residence. Whole rupees a day, like all the others. */
const RENTS = [6600, 8400, 10_200] as const;
/** Minutes someone has to spend there for a course or a check-up to count. */
export const VISIT_MINUTES = 45;

export const builtAt = (state: CityState, id: PlaceId) => state.built?.[id];
/** What a place is called now: the visitor's own name for whatever stands there. */
export const placeName = (state: CityState, id: PlaceId) =>
  builtAt(state, id)?.name ?? placeById(id).name;

export const isVacant = (state: CityState, plot: PlaceId) =>
  !builtAt(state, plot) &&
  !Object.entries(SITES).some(
    ([decision, site]) => site === plot && state.projects[decision as keyof typeof SITES]
  );
export const vacantPlots = (state: CityState) => PLOTS.filter((id) => isVacant(state, id));

/** Where a plot lies, by its neighbours on the ring. */
export function plotName(id: PlaceId) {
  const ring = PLACES.filter((p) => p.radius > 0 && p.id !== 'garden').sort(
    (a, b) => a.angle - b.angle
  );
  const i = ring.findIndex((p) => p.id === id);
  const near = (step: number) => ring[(i + step + ring.length) % ring.length].name;
  return `Between ${near(-1)} and ${near(1)}`;
}

/** The name as it will be written: single spaces, none at the ends. */
export const tidyName = (name: string) => name.replace(/\s+/g, ' ').trim();

export function nameRefusal(state: CityState, typed: string) {
  const name = tidyName(typed);
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ’'&.-]{1,27}$/u.test(name))
    return 'Give it a name of 2 to 28 letters, digits or spaces.';
  const taken = [
    ...PLACES.map((p) => p.name),
    ...Object.values(state.built ?? {}).map((b) => b.name),
  ];
  return taken.some((t) => t.toLowerCase() === name.toLowerCase())
    ? `There is a ${name} in the city already.`
    : null;
}

/** Whether there is a walk from one point to the other. */
export function canWalk(from: number, to: number) {
  const seen = new Set([from]);
  const next = [from];
  while (next.length) {
    const n = next.pop()!;
    if (n === to) return true;
    for (const [other] of NODES[n].links)
      if (!seen.has(other)) {
        seen.add(other);
        next.push(other);
      }
  }
  return false;
}

/** Newcomers step off the metro at the Falls Garden: the first free place to stand there. */
const platform = (state: CityState) => {
  const taken = new Set(state.agents.filter((a) => !a.inside).map((a) => a.at));
  const spots = SPOTS.get('garden')!;
  return spots.find((s) => !taken.has(s)) ?? spots[0];
};

/** People who would like to come and do not live here yet. */
export const applicants = (state: CityState) =>
  NEWCOMERS.filter((n) => !state.agents.some((a) => a.id === n.id));
export const emptyFlats = (state: CityState) => state.homes?.flats.filter((f) => !f.occupant) ?? [];

export function growthRefusal(state: CityState, deal: GrowthDeal): string | null {
  if (deal.type === 'construct') {
    if (!PLOTS.includes(deal.plot)) return 'Nothing can be built there.';
    if (!isVacant(state, deal.plot))
      return `${placeName(state, deal.plot)} stands on that plot already.`;
    if (!MODELS[deal.model]) return 'That building is not supported.';
    if (deal.model === 'residence' && !state.homes)
      return 'Homes do not keep accounts yet, so no flats can be added.';
    return nameRefusal(state, deal.name);
  }
  const person = newcomerById(deal.who);
  if (!person) return 'Nobody by that name is looking for a home.';
  if (state.agents.some((a) => a.id === deal.who)) return `${person.name} lives here already.`;
  const flat = flatById(state, deal.flat);
  if (!flat) return 'There is no such flat.';
  if (flat.occupant) return 'Someone lives in that flat. Choose an empty one.';
  if (person.savings < flat.rent)
    return `${person.name} has ${rupees(person.savings)} and the first month costs ${rupees(flat.rent)}.`;
  if (!canWalk(platform(state), INSIDE.get(flat.place)!)) return 'There is no way to walk there.';
  return null;
}

export function grow(state: CityState, deal: GrowthDeal, tell: Tell) {
  if (deal.type === 'arrive') return welcome(state, deal.who, deal.flat, tell);
  const { plot, model } = deal;
  const name = tidyName(deal.name);
  (state.built ??= {})[plot] = { plot, model, name, start: state.minute, opened: false };
  tell({
    kind: 'city',
    text: `Construction of ${name} has begun, a ${MODELS[model].title.toLowerCase()} ${plotName(plot).replace('B', 'b')}. It opens ${dayAndTime(state.minute + BUILD_MINUTES)}.`,
    place: plot,
    policy: 'building',
  });
}

/** Someone new steps off the metro, pays the first month's rent and walks to their flat. */
function welcome(state: CityState, who: NewcomerId, id: FlatId, tell: Tell) {
  const person = newcomerById(who)!;
  const flat = flatById(state, id)!;
  const a = agentFrom(state.seed, person, {
    minute: state.minute,
    at: platform(state),
    place: 'garden',
    inside: false,
    activity: 'Stepping off the metro',
  });
  // A second hospital, once it reaches everyone, reaches people who come later too.
  const care = state.projects.hospital;
  if (care?.opened && state.minute >= care.start + BUILD_MINUTES + DAY) a.healthcare = true;
  state.agents.push(a);
  const tx = transfer(state, {
    kind: 'rent',
    from: who,
    to: flat.owner,
    amount: flat.rent,
    flat: flat.id,
  })!;
  a.spent += tx.amount;
  moveIn(state, who, flat);
  // They go home first, and join in with the next part of the day.
  a.slot = slotAt(state.seed, state.minute, who);
  a.say = { text: 'My new city!', until: state.minute + 45 };
  tell({
    kind: 'city',
    text: `${person.name} moved to Chronoville: ${person.occupation.toLowerCase()}, now at home in ${flatName(flat)} for ${rupees(flat.rent)} a month.`,
    who,
    place: flat.place,
    tx,
    policy: 'arrival',
  });
  setOff(
    state,
    a,
    { place: flat.place, inside: true, kind: 'rest', text: 'Carrying boxes to the new flat' },
    tell
  );
}

/* ---------------------------- What buildings do ---------------------------- */

const lacks = (a: Agent, model: Model) =>
  model === 'library' ? !a.education : model === 'clinic' ? !a.healthcare : false;

/** Books an evening, or the first part of the day without work, for everyone who still needs it. */
function invite(state: CityState, b: Built, workAt: (a: Agent, slot: number) => boolean) {
  if (b.model === 'residence') return;
  for (const a of state.agents) {
    const booked = a.appointment;
    // The booking fell through, because something else has taken that part of the day.
    if (booked && a.changes[booked.slot]?.place !== booked.place) delete a.appointment;
    if (a.appointment || !lacks(a, b.model)) continue;
    const slot = [4, 2, 0, 3].find((s) => !workAt(a, s)) ?? 2;
    a.appointment = { place: b.plot, slot, minutes: 0, before: a.changes[slot] };
    a.changes[slot] = {
      place: b.plot,
      inside: true,
      kind: b.model === 'library' ? 'study' : 'visit',
      text: b.model === 'library' ? `Evening course at ${b.name}` : `Check-up at ${b.name}`,
    };
  }
}

function open(state: CityState, b: Built, tell: Tell, workAt: (a: Agent, slot: number) => boolean) {
  b.opened = true;
  let what = MODELS[b.model].about;
  if (b.model === 'residence') {
    openFlats(state, b.plot, b.name, RENTS);
    what = `Three flats are free, from ${rupees(RENTS[0])} a month.`;
  }
  tell({
    kind: 'city',
    text: `${b.name} opened its doors. ${what}`,
    place: b.plot,
    policy: 'building',
  });
  invite(state, b, workAt);
  if (b.model !== 'library') return;
  // Two people with a free evening become regular readers.
  state.agents
    .filter((a) => !workAt(a, 4) && !a.changes[4] && a.education)
    .slice(0, 2)
    .forEach((a) => {
      a.changes[4] = { place: b.plot, inside: true, kind: 'leisure', text: `Reading at ${b.name}` };
    });
}

/** Opens what is finished, and gives people what they came for. Once a minute. */
export function runGrowth(
  state: CityState,
  tell: Tell,
  workAt: (a: Agent, slot: number) => boolean
) {
  if (!state.built) return;
  for (const b of Object.values(state.built)) {
    if (!b.opened && state.minute >= b.start + BUILD_MINUTES) open(state, b, tell, workAt);
    else if (b.opened && minuteOfDay(state.minute) === 6 * 60) invite(state, b, workAt);
  }
  for (const a of state.agents) {
    const booked = a.appointment;
    const b = booked && state.built[booked.place];
    if (!booked || !b || a.path || !a.inside || a.place !== b.plot || a.slot % 10 !== booked.slot)
      continue;
    if (++booked.minutes < VISIT_MINUTES) continue;
    const { name } = personById(a.id);
    delete a.appointment;
    const study = b.model === 'library';
    if (study) a.education = true;
    else {
      a.healthcare = true;
      // One check-up is enough; the evening is theirs again.
      if (booked.before) a.changes[booked.slot] = booked.before;
      else delete a.changes[booked.slot];
      a.slot = -1;
    }
    a.outlook = Math.min(100, a.outlook + 3);
    remember(
      a,
      state.minute,
      study ? `Joined the evening courses at ${b.name}.` : `Had a check-up at ${b.name}.`,
      {
        category: study ? 'achievement' : 'personal',
        importance: 4,
        emotion: study ? 'proud' : 'grateful',
        source: state.told,
      },
      state.seq++
    );
    tell({
      kind: 'milestone',
      text: study
        ? `${name} joined the evening courses at ${b.name} and now has access to education.`
        : `${name} had a check-up at ${b.name} and now has access to healthcare.`,
      who: a.id,
      place: b.plot,
    });
  }
}

/** How far a building of the visitor's own has come: 0 before work starts, 1 once open. */
export const growthOf = (state: CityState, plot: PlaceId, fraction = 0) => {
  const b = builtAt(state, plot);
  return b ? Math.min(1, (state.minute + fraction - b.start) / BUILD_MINUTES) : 0;
};
/** Places where people have flats: Lantern Row, and any residence that is open. */
export const hasFlats = (state: CityState, id: PlaceId) =>
  isHome(id) || !!state.homes?.flats.some((f) => f.place === id);
