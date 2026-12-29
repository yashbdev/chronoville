/**
 * What the visitor can set for the whole city: salaries, the price of groceries, an income tax and
 * passing troubles. Each is a command like any other, carried out once at its own minute. Nothing
 * here rewrites a base amount that something else counts on: taxes and scenarios are worked out
 * afresh each time money moves, so the same effect can never pile up.
 */
import type { PersonId } from '../../data/people';
import { DAY, dayAndTime, minuteOfDay } from './calendar';
import { careerOf, type Agent, type CityEvent, type CityState, type Tell } from './engine';
import { remember } from './memory';
import { rupees, transfer } from './money';
import type { PlaceId } from './places';
import { SHOP } from './shop';

export type ScenarioKind = 'inflation' | 'shortage';
export type PolicyDeal =
  | { type: 'salary'; employer: string; percent: number }
  | { type: 'price'; price: number | null }
  | { type: 'tax'; rate: number }
  | { type: 'scenario'; kind: ScenarioKind; level: number; days: number }
  | { type: 'calm' };

export const LIMITS = {
  /** Percent by which salaries may change at once. */
  salary: { least: -50, most: 100 },
  /** Whole rupees a basket may be set to. */
  price: { least: 40, most: 250 },
  /** Percent of the day's pay. */
  tax: { least: 0, most: 40 },
  days: { least: 1, most: 30 },
} as const;
export const PAYDAY = 18 * 60;

/** The evening on which a change made now is first paid. */
export const nextPayday = (minute: number) => {
  const today = minute - minuteOfDay(minute) + PAYDAY;
  return today > minute ? today : today + DAY;
};

const whole = (n: number, { least, most }: { least: number; most: number }) =>
  Number.isSafeInteger(n) && n >= least && n <= most;

/* --------------------------------- Salaries -------------------------------- */

/** People who work for themselves have no salary for anyone else to set. */
const PAYS = /^(?!Own |Freelance$|No employer$)/;
const WORKPLACES: Record<string, PlaceId> = {
  'Chronoville Hospital': 'hospital',
  'Chronoville University': 'university',
  'City newsroom, Civic Offices': 'office',
  'Civic Offices': 'office',
  'Corner Coffee': 'cafe',
  'Northstar Labs': 'northstar',
};

/** Everyone who pays a salary now, and whom they pay it to. */
export function employersOf(state: CityState) {
  const all = new Map<string, PersonId[]>();
  for (const a of state.agents) {
    if (!a.employed) continue;
    const { employer } = careerOf(state, a.id);
    if (PAYS.test(employer)) all.set(employer, [...(all.get(employer) ?? []), a.id]);
  }
  return [...all].map(([name, staff]) => ({ name, staff }));
}

/** What a change would do to each person's monthly pay. The visitor sees it, and the city does it. */
export const salaryPlan = (state: CityState, employer: string, percent: number) =>
  (employersOf(state).find((e) => e.name === employer)?.staff ?? []).map((who) => {
    const { income } = state.agents.find((a) => a.id === who)!;
    return { who, from: income, to: Math.round((income * (100 + percent)) / 100) };
  });

/* ----------------------------------- Tax ----------------------------------- */

/** The city's own account. It opens with the first tax and starts from nothing. */
export type Treasury = { cash: number; rate: number; collected: number; since: number };
/** What reached someone on their latest payday. */
export type Slip = { minute: number; gross: number; tax: number };

export const taxRate = (state: CityState) => state.city?.rate ?? 0;

/**
 * Tax on one day's pay. Hundredths of a rupee that cannot be taken yet are carried to the next
 * payday, as payroll carries thirtieths, so that nothing is lost or taken twice.
 */
export const taxOn = (gross: number, rate: number, carry = 0) => {
  const due = gross * rate + carry;
  return { tax: Math.floor(due / 100), carry: due % 100 };
};

/** A day's pay for a month's salary, and the thirtieths that wait for the next one. */
export const payOn = (income: number, carry = 0) => ({
  pay: Math.floor((income + carry) / 30),
  carry: (income + carry) % 30,
});

const COUNT = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen'];

/** Every evening: the day's pay, the tax on it, and one line for the whole city. */
export function payday(state: CityState, tell: Tell, name: (id: PersonId) => string) {
  const rate = taxRate(state);
  const total = { gross: 0, tax: 0 };
  for (const a of state.agents) {
    let pay = Math.round(a.income / 30);
    if (state.minute > (state.payFrom ?? 0)) {
      const slip = payOn(a.income, a.carry);
      pay = slip.pay;
      a.carry = slip.carry;
    }
    a.savings += pay;
    a.earned += pay;
    if (a.job) {
      a.job.paid = (a.job.paid ?? 0) + pay;
      a.job.paydays = (a.job.paydays ?? 0) + 1;
    }
    if (!state.city) continue;
    const { tax, carry } = taxOn(pay, rate, a.taxCarry);
    if (rate) a.taxCarry = carry;
    a.slip = { minute: state.minute, gross: pay, tax: rate ? tax : 0 };
    total.gross += pay;
    if (!rate || !tax) continue;
    // Held back from pay that has just arrived, so it can always be taken.
    const tx = transfer(state, { kind: 'tax', from: a.id, to: 'city', amount: tax, gross: pay });
    if (!tx) continue;
    total.tax += tax;
    a.taxed = (a.taxed ?? 0) + tax;
    state.city.collected += tax;
    tell({
      kind: 'money',
      text: `${name(a.id)} earned ${rupees(pay)}: ${rupees(tax)} income tax, ${rupees(pay - tax)} to take home.`,
      who: a.id,
      place: 'office',
      tx,
    });
  }
  const n = COUNT[state.agents.length - 10] ?? String(state.agents.length);
  const line = `The day’s earnings were paid to all ${n} residents`;
  tell({
    kind: 'money',
    text: rate
      ? `${line}: ${rupees(total.gross)} gross, ${rupees(total.tax)} income tax at ${rate}%, ${rupees(total.gross - total.tax)} to take home.`
      : `${line}.`,
  });
}

/* -------------------------------- Scenarios -------------------------------- */

/** A passing trouble. Only one at a time, and it ends by itself. */
export type Trouble = {
  kind: ScenarioKind;
  /** Percent: how much dearer things are, or how much of the usual supply is missing. */
  level: number;
  start: number;
  end: number;
  /** Baskets delivered today, while deliveries are short. */
  delivered: { day: number; units: number };
};
export const LEVELS: Record<ScenarioKind, readonly number[]> = {
  inflation: [10, 20, 40],
  shortage: [25, 40, 60],
};
/** Baskets the supplier can deliver on an ordinary day of a shortage, before the cut. */
export const DELIVERIES = 40;

/** How much dearer living costs, café meals, wholesale and the usual price are now, in percent. */
const inflation = (t?: Pick<Trouble, 'kind' | 'level'>) => (t?.kind === 'inflation' ? t.level : 0);
/** A price as inflation leaves it. The base amount itself is never changed. */
export const dearer = (state: CityState, amount: number) =>
  Math.round((amount * (100 + inflation(state.scenario))) / 100);

/** What supply looks like under some trouble, or under none. */
export const supplyUnder = (t?: Pick<Trouble, 'kind' | 'level'>) => {
  const short = t?.kind === 'shortage' ? t.level : 0;
  return {
    /** The shop's purchase cost of one basket: dearer with inflation, and when supply is short. */
    wholesale: Math.round((SHOP.cost * (100 + inflation(t) + short / 2)) / 100),
    /** The price automatic pricing goes back to. */
    usual: Math.round((SHOP.price * (100 + inflation(t))) / 100),
    /** Baskets the supplier brings in a day. */
    daily: short ? Math.round((DELIVERIES * (100 - short)) / 100) : Infinity,
    /** Days of stock under which automatic pricing calls baskets scarce. */
    scarce: short ? Math.round(4000 / (100 - short)) / 10 : 4,
  };
};
export const supplyOf = (state: CityState) => supplyUnder(state.scenario);

/** Baskets the supplier can still bring today. */
export const deliverable = (state: CityState) => {
  const { daily } = supplyOf(state);
  const { delivered } = state.scenario ?? {};
  const today = Math.floor(state.minute / DAY);
  return daily - (delivered?.day === today ? delivered.units : 0);
};
export function countDelivery(state: CityState, units: number) {
  if (state.scenario?.kind !== 'shortage') return;
  const day = Math.floor(state.minute / DAY);
  const { delivered } = state.scenario;
  state.scenario.delivered = { day, units: units + (delivered.day === day ? delivered.units : 0) };
}

export const troubleName = ({ kind, level }: Pick<Trouble, 'kind' | 'level'>) =>
  kind === 'inflation' ? `Inflation of ${level}%` : `A ${level}% supply shortage`;

/** Ends a scenario on its last minute, after that minute's own costs and prices. */
export function endScenario(state: CityState, tell: Tell, early = false) {
  const t = state.scenario;
  if (!t || (!early && state.minute < t.end)) return;
  delete state.scenario;
  tell({
    kind: 'city',
    text: `${troubleName(t)} ended${early ? ' early' : ' as planned'}. ${
      t.kind === 'inflation'
        ? 'Living costs, café meals and wholesale prices are back to normal.'
        : 'The supplier delivers as usual again.'
    }`,
    place: 'grocery',
    policy: 'scenario',
  });
}

/* ------------------------------ Carrying it out ---------------------------- */

export function policyRefusal(state: CityState, deal: PolicyDeal): string | null {
  if (deal.type === 'salary') {
    const plan = salaryPlan(state, deal.employer, deal.percent);
    if (!plan.length) return `${deal.employer} pays nobody a salary now.`;
    if (!whole(deal.percent, LIMITS.salary) || !deal.percent)
      return `Choose a change from ${LIMITS.salary.least}% to ${LIMITS.salary.most}%, other than 0.`;
    return plan.every((p) => p.from === p.to) ? 'That would not change anyone’s pay.' : null;
  }
  if (deal.type === 'price') {
    const { shop } = state;
    if (!shop?.market) return 'Green Basket does not set prices of its own yet.';
    if (deal.price === null) return shop.manual ? null : 'Pricing is automatic already.';
    if (!whole(deal.price, LIMITS.price))
      return `Choose whole rupees from ${rupees(LIMITS.price.least)} to ${rupees(LIMITS.price.most)}.`;
    return shop.manual && shop.price === deal.price
      ? `The price is set to ${rupees(deal.price)} already.`
      : null;
  }
  if (deal.type === 'tax') {
    if (!whole(deal.rate, LIMITS.tax))
      return `Choose a whole rate from ${LIMITS.tax.least}% to ${LIMITS.tax.most}%.`;
    return deal.rate === taxRate(state) ? `Income tax is ${deal.rate}% already.` : null;
  }
  const running = state.scenario;
  if (deal.type === 'calm') return running ? null : 'No scenario is running.';
  if (running)
    return `${troubleName(running)} is running until ${dayAndTime(running.end)}. One scenario at a time.`;
  if (!LEVELS[deal.kind]?.includes(deal.level)) return 'Choose one of the levels on offer.';
  if (!whole(deal.days, LIMITS.days))
    return `Choose from ${LIMITS.days.least} to ${LIMITS.days.most} days.`;
  return null;
}

function setSalaries(
  state: CityState,
  { employer, percent }: PolicyDeal & { type: 'salary' },
  tell: Tell,
  name: (id: PersonId) => string
) {
  const plan = salaryPlan(state, employer, percent);
  const verb = percent > 0 ? 'raised' : 'cut';
  for (const { who, from, to } of plan) {
    const a = state.agents.find((x) => x.id === who)!;
    a.income = to;
    remember(
      a,
      state.minute,
      `${employer} ${verb} my pay from ${rupees(from)} to ${rupees(to)} a month.`,
      {
        category: 'finance',
        importance: 4,
        emotion: percent > 0 ? 'grateful' : 'worried',
        source: state.told,
      },
      state.seq++
    );
  }
  tell({
    kind: 'city',
    text: `${employer} ${verb} salaries by ${Math.abs(percent)}%: ${plan
      .map((p) => `${name(p.who)} from ${rupees(p.from)} to ${rupees(p.to)} a month`)
      .join(', ')}. First paid ${dayAndTime(nextPayday(state.minute))}.`,
    place: WORKPLACES[employer],
    policy: 'salary',
  });
}

function setPrice(state: CityState, price: number | null, tell: Tell) {
  const shop = state.shop!;
  const from = shop.price;
  if (price === null) {
    delete shop.manual;
    tell({
      kind: 'city',
      text: `Green Basket went back to automatic pricing, starting from ${rupees(from)} a basket.`,
      place: 'grocery',
      policy: 'price',
    });
    return;
  }
  shop.manual = { since: state.minute };
  shop.price = price;
  if (price !== from)
    shop.market!.changes = [
      { minute: state.minute, from, to: price, why: 'Set by hand in World Controls.' },
      ...shop.market!.changes,
    ].slice(0, 7);
  tell({
    kind: 'city',
    text: `The price of a basket was set by hand to ${rupees(price)} (it was ${rupees(from)}). Automatic pricing is off.`,
    place: 'grocery',
    policy: 'price',
  });
}

export function setPolicy(
  state: CityState,
  deal: PolicyDeal,
  tell: Tell,
  name: (id: PersonId) => string
) {
  if (deal.type === 'salary') return setSalaries(state, deal, tell, name);
  if (deal.type === 'price') return setPrice(state, deal.price, tell);
  if (deal.type === 'tax') {
    const before = taxRate(state);
    state.city ??= { cash: 0, rate: 0, collected: 0, since: state.minute };
    state.city.rate = deal.rate;
    tell({
      kind: 'city',
      text: `Income tax ${deal.rate > before ? 'rose' : 'fell'} from ${before}% to ${deal.rate}% of daily pay${
        deal.rate ? ', paid into the city treasury' : ''
      }. First applied ${dayAndTime(nextPayday(state.minute))}.`,
      place: 'office',
      policy: 'tax',
    });
    return;
  }
  if (deal.type === 'calm') return endScenario(state, tell, true);
  const { kind, level, days } = deal;
  state.scenario = {
    kind,
    level,
    start: state.minute,
    end: state.minute + days * DAY,
    delivered: { day: 0, units: 0 },
  };
  const supply = supplyOf(state);
  tell({
    kind: 'city',
    text: `${troubleName(deal)} began. ${
      kind === 'inflation'
        ? 'Living costs, café meals and wholesale prices are dearer.'
        : `Wholesale baskets cost ${rupees(supply.wholesale)} and at most ${supply.daily} arrive a day.`
    } It ends ${dayAndTime(state.scenario.end)}.`,
    place: 'grocery',
    policy: 'scenario',
  });
}

/**
 * The gross pay of the latest payday before there was a tax to keep slips for, worked back from what
 * was carried over; null when nobody was paid yet, or when the pay has changed since.
 */
export function untaxedPay(state: CityState, a: Agent, log: ReadonlyArray<CityEvent>) {
  const paid = nextPayday(state.minute) - DAY;
  if (!a.income || a.carry === undefined || paid < 0 || (a.job?.since ?? 0) > paid) return null;
  for (let i = log.length - 1; i >= 0 && log[i].minute >= paid; i--)
    if (log[i].policy === 'salary' || (log[i].policy === 'arrival' && log[i].who === a.id))
      return null;
  return Math.ceil((a.income - a.carry) / 30);
}

/** Pay as it stands now: the latest slip, or what the next payday will bring. */
export function paySlip(state: CityState, a: Agent) {
  const { pay } = payOn(a.income, a.carry);
  const { tax } = taxOn(pay, taxRate(state), a.taxCarry);
  return { last: a.slip ?? null, next: { gross: pay, tax, net: pay - tax } };
}
