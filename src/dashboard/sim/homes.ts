/** The flats of Lantern Row: who owns them, who lives there, and the rent. */
import { personById, type PersonId } from '../../data/people';
import { DAY, dayOf, minuteOfDay } from './calendar';
import type { CityState, Tell } from './engine';
import { balanceOf, rupees, transfer, type Account } from './money';
import { remember } from './memory';
import type { PlaceId } from './places';

export const RENT = {
  /** A month here is thirty days, as it is for salaries. */
  days: 30,
  hour: 9 * 60,
  /** Days until everyone's first rent is due. */
  first: 14,
  /** A flat sells for this many months of its rent. */
  price: 24,
} as const;

export type HomePlace = 'home1' | 'home2' | 'home3' | 'home4';
export const isHome = (id: PlaceId): id is HomePlace => id.startsWith('home');
/** The house and the number of the flat in it, such as home1-3. */
export type FlatId = `${PlaceId}-${number}`;

export type Flat = {
  id: FlatId;
  place: PlaceId;
  /** The name of the house, for one that the visitor has built. */
  building?: string;
  owner: Account;
  occupant: PersonId | null;
  rent: number;
  price: number;
  /** When rent is next due. Null when empty, or when the owner lives there. */
  due: number | null;
  /** That rent could not be paid on its day and is still owed. */
  late: boolean;
};
export type Homes = {
  opened: number;
  /** What the housing trust, which owns every flat at first, has taken. It starts from nothing. */
  trust: number;
  flats: Flat[];
};

/**
 * Monthly rents, all whole rupees a day so that nothing is lost in the daily
 * living costs. Everyone lives where they always have; two flats stand empty.
 */
const FLATS: ReadonlyArray<readonly [FlatId, PersonId | null, number]> = [
  ['home1-1', 'aarav', 6000],
  ['home1-2', 'dev', 6600],
  ['home1-3', null, 5400],
  ['home2-1', 'meera', 15000],
  ['home2-2', 'vikram', 18000],
  ['home2-3', 'ishaan', 9000],
  ['home3-1', 'kabir', 7500],
  ['home3-2', 'arjun', 12000],
  ['home3-3', null, 7200],
  ['home4-1', 'anaya', 2400],
  ['home4-2', 'riya', 4800],
  ['home4-3', 'tara', 9000],
];
const FIRST_RENT = new Map(FLATS.map(([, who, rent]) => [who, rent]));

const morning = (minute: number, days: number) => (dayOf(minute) - 1 + days) * DAY + RENT.hour;

export const openHomes = (minute: number): Homes => ({
  opened: minute,
  trust: 0,
  flats: FLATS.map(([id, occupant, rent]) => ({
    id,
    place: id.slice(0, 5) as HomePlace,
    owner: 'trust',
    occupant,
    rent,
    price: rent * RENT.price,
    due: occupant ? morning(minute, RENT.first) : null,
    late: false,
  })),
});

/**
 * The part of someone's daily living costs that used to be their rent. It is
 * left out of those once homes keep accounts, so housing is only charged once.
 */
export const housingPerDay = (state: CityState, who: PersonId) =>
  state.homes ? (FIRST_RENT.get(who) ?? 0) / RENT.days : 0;

export const flatOf = (state: CityState, who: PersonId) =>
  state.homes?.flats.find((f) => f.occupant === who);
export const flatById = (state: CityState, id: FlatId) =>
  state.homes?.flats.find((f) => f.id === id);
export const flatName = (f: Pick<Flat, 'id' | 'building'>) =>
  `${f.building ?? `Lantern Row ${f.id[4]}`}, Flat ${f.id.split('-')[1]}`;

export type HomeDeal = { type: 'rent' | 'buy'; who: PersonId; flat: FlatId };

export function homeRefusal(state: CityState, { type, who, flat: id }: HomeDeal) {
  if (!state.homes) return 'Homes do not keep accounts yet.';
  const flat = flatById(state, id);
  const now = flatOf(state, who);
  if (!flat || !now) return 'There is no such flat.';
  const { name } = personById(who);
  const has = balanceOf(state, who);
  if (flat.occupant && flat.occupant !== who)
    return `${personById(flat.occupant).name} lives there.`;
  if (now.late) return `${name} has to pay the overdue rent of ${rupees(now.rent)} first.`;
  if (flat.owner === who && (type === 'buy' || flat === now)) return `${name} already owns it.`;
  if (type === 'rent' && flat === now) return `${name} already rents it.`;
  const cost = type === 'buy' ? flat.price : flat.owner === who ? 0 : flat.rent;
  if (has < cost)
    return `${name} has ${rupees(has)}, which is ${rupees(cost - has)} short of ${rupees(cost)}. Nothing was charged.`;
  return null;
}

/** The flats of a residence that has just opened: owned by the trust, and empty. */
export function openFlats(
  state: CityState,
  place: PlaceId,
  building: string,
  rents: ReadonlyArray<number>
) {
  state.homes!.flats.push(
    ...rents.map((rent, i) => ({
      id: `${place}-${i + 1}` as const,
      place,
      building,
      owner: 'trust' as const,
      occupant: null,
      rent,
      price: rent * RENT.price,
      due: null,
      late: false,
    }))
  );
}

/** Leaves the old flat empty and sets up the new one, for whoever keeps the routine to follow. */
export function moveIn(state: CityState, who: PersonId, flat: Flat) {
  const old = flatOf(state, who);
  flat.occupant = who;
  if (!old) {
    flat.due = morning(state.minute, RENT.days);
    return;
  }
  old.occupant = null;
  old.due = null;
  const a = state.agents.find((x) => x.id === who)!;
  for (const block of Object.values(a.changes))
    if (block?.place === old.place) block.place = flat.place;
  // They look at the clock again, and walk over if they should be at home.
  if (old.place !== flat.place) {
    a.slot = -1;
    a.detour = null;
  }
}

/** Signs a lease: the first month is paid now, the next in thirty days. */
export function rentFlat(state: CityState, who: PersonId, flat: Flat, tell: Tell) {
  const own = flat.owner === who;
  const tx = own
    ? undefined
    : transfer(state, {
        kind: 'rent',
        from: who,
        to: flat.owner,
        amount: flat.rent,
        flat: flat.id,
      });
  if (tx === null) return;
  const a = state.agents.find((x) => x.id === who)!;
  if (tx) a.spent += tx.amount;
  moveIn(state, who, flat);
  flat.due = own ? null : morning(state.minute, RENT.days);
  const text = own
    ? `moved back into ${flatName(flat)}`
    : `moved to ${flatName(flat)} for ${rupees(flat.rent)} a month`;
  remember(
    a,
    state.minute,
    `I ${text}.`,
    { category: 'personal', importance: 4, emotion: 'hopeful', source: state.told },
    state.seq++
  );
  tell({
    kind: 'milestone',
    text: `${personById(who).name} ${text}.`,
    who,
    place: flat.place,
    tx,
  });
}

/** Buys a flat outright. An owner living at home pays no rent from then on. */
export function buyFlat(state: CityState, who: PersonId, flat: Flat, tell: Tell) {
  const tx = transfer(state, {
    kind: 'home',
    from: who,
    to: flat.owner,
    amount: flat.price,
    flat: flat.id,
  });
  if (!tx) return;
  const a = state.agents.find((x) => x.id === who)!;
  a.spent += tx.amount;
  if (flat.occupant !== who) moveIn(state, who, flat);
  flat.owner = who;
  flat.due = null;
  const text = `bought ${flatName(flat)} for ${rupees(flat.price)}`;
  remember(
    a,
    state.minute,
    `I ${text}. No more rent.`,
    { category: 'achievement', importance: 5, emotion: 'proud', source: state.told },
    state.seq++
  );
  tell({
    kind: 'milestone',
    text: `${personById(who).name} ${text}. No more rent to pay.`,
    who,
    place: flat.place,
    tx,
  });
}

/** Each morning, collects the rents that have fallen due. A late one is asked for again the next day. */
export function collectRents(state: CityState, tell: Tell) {
  if (!state.homes || minuteOfDay(state.minute) !== RENT.hour) return;
  for (const flat of state.homes.flats) {
    const who = flat.occupant;
    if (!who || flat.due === null || flat.due > state.minute) continue;
    const { name } = personById(who);
    const tx = transfer(state, {
      kind: 'rent',
      from: who,
      to: flat.owner,
      amount: flat.rent,
      flat: flat.id,
    });
    if (!tx) {
      if (!flat.late) {
        flat.late = true;
        tell({
          kind: 'milestone',
          text: `${name} could not pay the rent of ${rupees(flat.rent)}.`,
          who,
          place: flat.place,
        });
      }
      continue;
    }
    state.agents.find((x) => x.id === who)!.spent += tx.amount;
    tell({
      kind: 'money',
      text: `${name} paid ${rupees(flat.rent)} rent for ${flatName(flat)}${flat.late ? ', late' : ''}.`,
      who,
      place: flat.place,
      tx,
    });
    flat.late = false;
    flat.due += RENT.days * DAY;
  }
}
