/**
 * Two timelines at one and the same moment, and the records behind whatever differs. Everything here
 * reads: it never lives a timeline forward, and history that both share is left out of the lists.
 */
import { personById, type PersonId } from '../../data/people';
import { DECISIONS, type DecisionId } from '../../data/decisions';
import { commonOf, refOf, timelineOf, type Common } from './branches';
import { DAY, START, dayAndTime } from './calendar';
import { agentOf, careerOf, statsOf, type CityEvent, type CityState } from './engine';
import { MODELS, builtAt } from './growth';
import { JOBS } from './jobs';
import type { Memory } from './memory';
import { rupees } from './money';
import { weigh } from './paper';
import { SITES } from './places';
import { nextPayday, payOn, taxOn, taxRate, troubleName, type Slip } from './policies';
import { glimpse, type Timeline, type TimelineId, type World } from './simulation';
import { stageOf, tieOf } from './social';
import { grossProfit } from './shop';

/** One line of evidence: an event with its reference, or a memory or figure without one. */
export type Rec = { text: string; minute?: number; ref?: string; tx?: string };
/** One evening's pay, worked out from the minute before it and the rules of the payroll. */
export type Payslip = {
  minute: number;
  /** Monthly pay, and what was carried over from the payday before, in thirtieths of a rupee. */
  salary: number;
  carried: number;
  left: number;
  exact: boolean;
  gross: number;
  rate: number;
  /** Hundredths of a rupee of tax carried in and out. */
  taxCarried: number;
  taxLeft: number;
  tax: number;
  net: number;
  /** What the city itself wrote down, once it has a treasury. */
  slip: Slip | null;
};
export type GroupId = 'work' | 'people' | 'shop' | 'city';
export type Diff = {
  id: string;
  group: GroupId;
  who?: PersonId;
  label: string;
  a: string;
  b: string;
  /** How far apart, when both are amounts. */
  gap?: string;
  records: [Rec[], Rec[]];
  payslips?: [Payslip | null, Payslip | null];
};
export type Own = { event: CityEvent; n: number; ref: string };
export type Side = {
  id: TimelineId;
  t: Timeline;
  state: CityState;
  /** Events since the common history, and those of them the other timeline does not have. */
  own: Own[];
  only: Own[];
  slips: Map<PersonId, Payslip>;
};
export type Comparison = {
  minute: number;
  /** What was asked for, when one of the two has not come that far. */
  wanted: number;
  common: Common;
  sides: [Side, Side];
  /** The state both had when their histories parted. */
  start: CityState;
  diffs: Diff[];
  /** Said outright, because no difference is a finding too. */
  same: string[];
};

const nameOf = (id: PersonId) => personById(id).name;

/* ------------------------------- Pay per day ------------------------------- */

/** The latest payday up to a minute, or null before the first one. */
export const lastPayday = (minute: number) => {
  const paid = nextPayday(minute) - DAY;
  return paid > START ? paid : null;
};

/** Everyone's latest pay. The payroll's rules are applied again to the state just before it. */
export function payslips(t: Timeline, now: CityState, minute: number) {
  const slips = new Map<PersonId, Payslip>();
  const paid = lastPayday(minute);
  if (paid === null) return slips;
  const before = glimpse(t, paid - 1);
  for (const a of before.agents) {
    const exact = paid > (before.payFrom ?? 0);
    const { pay, carry } = exact
      ? payOn(a.income, a.carry)
      : { pay: Math.round(a.income / 30), carry: 0 };
    const rate = taxRate(before);
    const { tax, carry: taxLeft } = taxOn(pay, rate, a.taxCarry);
    const taken = rate ? tax : 0;
    const latest = now.agents.find((x) => x.id === a.id)?.slip;
    slips.set(a.id, {
      minute: paid,
      salary: a.income,
      carried: a.carry ?? 0,
      left: carry,
      exact,
      gross: pay,
      rate,
      taxCarried: a.taxCarry ?? 0,
      taxLeft: rate ? taxLeft : (a.taxCarry ?? 0),
      tax: taken,
      net: pay - taken,
      slip: latest?.minute === paid ? latest : null,
    });
  }
  return slips;
}

/* --------------------------------- One side -------------------------------- */

/** The latest few moments looked at, so that a panel can ask again without cost. */
const seen = new WeakMap<Timeline, { key: string; state: CityState }[]>();
function look(t: Timeline, minute: number) {
  const key = `${minute} ${t.commands.length} ${t.log.length}`;
  const kept = seen.get(t) ?? [];
  const known = kept.find((k) => k.key === key);
  if (known) return known.state;
  const state = glimpse(t, minute);
  seen.set(t, [{ key, state }, ...kept].slice(0, 4));
  return state;
}

const mark = (e: CityEvent) => `${e.minute}|${e.text}`;

function sideOf(world: World, id: TimelineId, minute: number, shared: number): Side {
  const t = timelineOf(world, id);
  const state = look(t, minute);
  const own: Own[] = [];
  for (let n = shared; n < state.told; n++)
    own.push({ event: t.log[n], n, ref: refOf(world, id, n) });
  return { id, t, state, own, only: own, slips: payslips(t, state, minute) };
}

/** Keeps what the other side has no equal for, counting repeats. */
function without(mine: Own[], other: Own[]) {
  const left = new Map<string, number>();
  for (const { event } of other) left.set(mark(event), (left.get(mark(event)) ?? 0) + 1);
  return mine.filter(({ event }) => {
    const n = left.get(mark(event)) ?? 0;
    if (n) left.set(mark(event), n - 1);
    return !n;
  });
}

export const recOf = ({ event, ref }: Own): Rec => ({
  text: event.text,
  minute: event.minute,
  ref,
  ...(event.tx && { tx: event.tx.id }),
});

/** The state from which both sides went their own way. */
function partingOf(world: World, common: Common): CityState {
  const child = common.forks
    .filter((t) => t !== null)
    .sort((a, b) => a.from - b.from)
    .find((t) => t.from === common.minute);
  const kept = child?.snapshots.find(
    (s) => s.minute === common.minute && s.state.told === common.events
  );
  return kept?.state ?? look(timelineOf(world, common.id), common.minute);
}

/* ---------------------------- What events concern --------------------------- */

const names = (e: CityEvent, who: PersonId) => new RegExp(`\\b${nameOf(who)}\\b`).test(e.text);

/** Whether an event set someone's work or pay. */
export const setsPay = (e: CityEvent, who: PersonId) =>
  e.policy === 'salary'
    ? names(e, who)
    : (e.kind === 'milestone' && !e.tx && e.who === who) ||
      (e.kind === 'decision' && e.who === who) ||
      (e.policy === 'arrival' && e.who === who);
export const setsTax = (e: CityEvent) => e.policy === 'tax';
/** Money that came to someone or left them, whatever for. */
export const movesMoney = (e: CityEvent, who: PersonId) =>
  e.tx ? e.tx.from === who || e.tx.to === who : e.kind === 'money' && e.who === who;
export const isShopping = (e: CityEvent) =>
  e.tx?.kind === 'sale' || (e.kind === 'money' && / ordered at Corner Coffee /.test(e.text));
const isPayroll = (e: CityEvent) => /^The day’s earnings were paid/.test(e.text);
const isStock = (e: CityEvent) =>
  e.tx?.kind === 'sale' || e.tx?.kind === 'restock' || / found Green Basket sold out/.test(e.text);
const isPricing = (e: CityEvent) =>
  e.policy === 'price' || / the price of a basket from /.test(e.text) || e.policy === 'scenario';

/** What was bought since the parting, in a form that can be compared. */
export const shoppingOf = (side: Side, who?: PersonId) =>
  side.own.filter(({ event: e }) => isShopping(e) && (!who || e.who === who));
export const sameShopping = (a: Own[], b: Own[]) =>
  a.map((x) => mark(x.event)).join('\n') === b.map((x) => mark(x.event)).join('\n');

/* -------------------------------- Comparing -------------------------------- */

const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + rupees(Math.abs(n));

/** Two timelines at a minute, or at the latest one both have lived. */
export function compareAt(world: World, a: TimelineId, b: TimelineId, wanted: number): Comparison {
  const heads = [a, b].map((id) => timelineOf(world, id).head);
  const minute = Math.min(wanted, ...heads);
  const common = commonOf(world, a, b);
  const left = sideOf(world, a, minute, common.events);
  const right = sideOf(world, b, minute, common.events);
  [left.only, right.only] = [without(left.own, right.own), without(right.own, left.own)];
  const sides: Comparison['sides'] = [left, right];
  const diffs: Diff[] = [];
  const same: string[] = [];
  const from = (side: Side, fits: (e: CityEvent) => boolean) =>
    side.own.filter((o) => fits(o.event)).map(recOf);
  const add = (
    d: Pick<Diff, 'id' | 'group' | 'label' | 'who' | 'payslips'>,
    values: [string | number, string | number],
    fits: (e: CityEvent) => boolean,
    show: (v: string | number) => string = String,
    extra?: [Rec[], Rec[]]
  ) => {
    const [x, y] = values.map(show);
    if (x === y) return;
    diffs.push({
      ...d,
      a: x,
      b: y,
      ...(show === money && {
        gap: signed(Number(values[1]) - Number(values[0])),
      }),
      records: [
        [...(extra?.[0] ?? []), ...from(left, fits)],
        [...(extra?.[1] ?? []), ...from(right, fits)],
      ],
    });
  };
  const money = (v: string | number) => (typeof v === 'number' ? rupees(v) : v);

  /* Work and pay */
  const everyone = [...left.state.agents, ...right.state.agents]
    .map((x) => x.id)
    .filter((id, i, all) => all.indexOf(id) === i);
  const lives = (side: Side, id: PersonId) => side.state.agents.some((x) => x.id === id);
  const both = everyone.filter((id) => lives(left, id) && lives(right, id));
  for (const who of everyone.filter((id) => !both.includes(id)))
    add(
      { id: `lives:${who}`, group: 'work', who, label: 'Lives in Chronoville' },
      [lives(left, who) ? 'Yes' : 'No', lives(right, who) ? 'Yes' : 'No'],
      (e) => e.policy === 'arrival' && e.who === who
    );
  for (const who of both) {
    const [p, q] = [careerOf(left.state, who), careerOf(right.state, who)];
    const [s, u] = [left.slips.get(who), right.slips.get(who)];
    const [x, y] = [agentOf(left.state, who), agentOf(right.state, who)];
    const row = (field: string, label: string) => ({
      id: `${field}:${who}`,
      group: 'work' as const,
      who,
      label,
    });
    const pay = (e: CityEvent) => setsPay(e, who);
    const taxed = (e: CityEvent) => pay(e) || setsTax(e);
    add(row('title', 'Job'), [p.title, q.title], pay);
    add(row('employer', 'Employer'), [p.employer, q.employer], pay);
    add(row('salary', 'Monthly pay'), [p.pay, q.pay], pay, money);
    if (s && u) {
      const slip = { payslips: [s, u] as Diff['payslips'] };
      const of = (e: CityEvent) => e.tx?.kind === 'tax' && e.who === who && e.minute === s.minute;
      add({ ...row('gross', 'Gross pay'), ...slip }, [s.gross, u.gross], pay, money);
      add(
        { ...row('tax', 'Income tax'), ...slip },
        [s.tax, u.tax],
        (e) => taxed(e) || of(e),
        money
      );
      add(
        { ...row('net', 'Take-home pay'), ...slip },
        [s.net, u.net],
        (e) => taxed(e) || of(e),
        money
      );
    }
    add(
      { ...row('savings', 'Savings'), payslips: [s ?? null, u ?? null] },
      [x.savings, y.savings],
      (e) => taxed(e) || movesMoney(e, who),
      money
    );
  }
  if (!diffs.length) same.push('Jobs, pay, tax and savings are the same for everyone.');

  /* Relationships, memories and decisions */
  const before = diffs.length;
  for (let i = 0; i < both.length; i++)
    for (const other of both.slice(i + 1)) {
      const who = both[i];
      const [p, q] = sides.map((side) => tieOf(side.state, who, other));
      const say = (t: typeof p) =>
        `${stageOf(t)}, friendship ${Math.round(t.friendship)}, trust ${Math.round(t.trust)}${
          Math.round(t.conflict) ? `, conflict ${Math.round(t.conflict)}` : ''
        }`;
      add(
        {
          id: `tie:${who}:${other}`,
          group: 'people',
          label: `${nameOf(who)} and ${nameOf(other)}`,
        },
        [say(p), say(q)],
        (e) =>
          (e.kind === 'talk' || e.kind === 'social' || e.kind === 'decision') &&
          names(e, who) &&
          (names(e, other) || e.kind === 'decision')
      );
    }
  for (const who of both) {
    const key = (m: Memory) => `${m.minute}|${m.text}`;
    const [p, q] = sides.map((side) => agentOf(side.state, who).memories);
    const own = (mine: Memory[], theirs: Memory[]) => {
      const known = new Set(theirs.map(key));
      return mine.filter((m) => !known.has(key(m)));
    };
    const [mine, theirs] = [own(p, q), own(q, p)];
    const rec = (side: Side, m: Memory): Rec => ({
      text: m.text,
      minute: m.minute,
      ...(m.source !== null &&
        m.source >= common.events &&
        m.source < side.state.told && { ref: refOf(world, side.id, m.source) }),
    });
    const count = (list: Memory[]) =>
      list.length ? `${list.length} of its own` : 'None of its own';
    if (mine.length || theirs.length)
      diffs.push({
        id: `memories:${who}`,
        group: 'people',
        who,
        label: `${nameOf(who)}’s memories`,
        a: count(mine),
        b: count(theirs),
        records: [mine.map((m) => rec(left, m)), theirs.map((m) => rec(right, m))],
      });
    const chose = (e: CityEvent) => e.kind === 'decision' && e.who === who;
    const said = (side: Side) =>
      side.only
        .filter((o) => chose(o.event))
        .map((o) => {
          const { decisions } = agentOf(side.state, who);
          const reason = decisions?.find((d) => d.minute === o.event.minute)?.reason;
          return { ...recOf(o), text: `${o.event.text}${reason ? ` “${reason}”` : ''}` };
        });
    const [c, d] = [said(left), said(right)];
    const list = (l: Rec[]) =>
      l.length
        ? l.map((r) => r.text.replace(/^\S+ chose to /, '').split('. ')[0]).join('; ')
        : 'None of its own';
    if (c.length || d.length)
      diffs.push({
        id: `decisions:${who}`,
        group: 'people',
        who,
        label: `${nameOf(who)}’s decisions`,
        a: list(c),
        b: list(d),
        records: [c, d],
      });
  }
  for (const job of JOBS) {
    const answer = (side: Side) => {
      const o = side.state.offers?.[job.id];
      return o ? (o.accept ? 'Accepted' : 'Declined') : 'Not answered';
    };
    add(
      {
        id: `offer:${job.id}`,
        group: 'people',
        who: job.who,
        label: `${nameOf(job.who)}: ${job.title} offer`,
      },
      [answer(left), answer(right)],
      (e) => e.kind === 'milestone' && e.who === job.who && / (accepted|declined) /.test(e.text)
    );
  }
  if (diffs.length === before)
    same.push('Relationships, memories and decisions are the same in both.');

  /* The shop */
  const [m, n] = [left.state.shop, right.state.shop];
  if (m && n) {
    const row = (id: string, label: string) => ({
      id: `shop:${id}`,
      group: 'shop' as const,
      label,
    });
    const mode = (s: typeof m) => (s.manual ? 'Set by hand' : 'Automatic');
    add(row('mode', 'Pricing'), [mode(m), mode(n)], isPricing);
    add(row('price', 'Price of a basket'), [m.price, n.price], isPricing, money);
    add(row('stock', 'Baskets in stock'), [m.stock, n.stock], isStock);
    add(row('sold', 'Baskets sold'), [m.sold, n.sold], isStock);
    add(row('sales', 'Sales'), [m.sales, n.sales], (e) => isStock(e) || isPricing(e), money);
    add(
      row('profit', 'Gross profit'),
      [grossProfit(m), grossProfit(n)],
      (e) => isStock(e) || isPricing(e),
      money
    );
    add(row('cash', 'Shop cash'), [m.cash, n.cash], (e) => isStock(e) || isPricing(e), money);
  }
  const [bought, sold] = [shoppingOf(left), shoppingOf(right)];
  if (minute > common.minute && sameShopping(bought, sold)) {
    const baskets = bought.filter((o) => o.event.tx).length;
    const cups = bought.length - baskets;
    same.push(
      bought.length
        ? `Shopping was identical since the timelines parted: ${baskets} ${baskets === 1 ? 'basket' : 'baskets'} at Green Basket and ${cups} ${cups === 1 ? 'order' : 'orders'} at Corner Coffee, by the same people at the same minutes and prices.`
        : 'Shopping was identical since the timelines parted: nobody has bought anything in either.'
    );
  }

  /* The city */
  const row = (id: string, label: string) => ({ id: `city:${id}`, group: 'city' as const, label });
  const [c, d] = [left.state, right.state];
  add(
    row('population', 'Population'),
    [c.agents.length, d.agents.length],
    (e) => e.policy === 'arrival'
  );
  for (const decision of Object.keys(SITES) as DecisionId[]) {
    const plot = SITES[decision];
    const stands = (s: CityState) => {
      const own = builtAt(s, plot);
      if (own)
        return `${own.name} (${MODELS[own.model].title.toLowerCase()}), ${own.opened ? 'open' : 'being built'}`;
      const p = s.projects[decision];
      return p
        ? `${DECISIONS[decision].building}, ${p.opened ? 'open' : 'being built'}`
        : 'Empty plot';
    };
    add(
      row(`plot:${plot}`, `Plot of ${DECISIONS[decision].building}`),
      [stands(c), stands(d)],
      (e) => e.kind === 'city' && e.place === plot && (!e.policy || e.policy === 'building')
    );
  }
  add(row('rate', 'Income tax rate'), [`${taxRate(c)}%`, `${taxRate(d)}%`], setsTax);
  add(
    row('treasury', 'City treasury'),
    [c.city?.cash ?? 0, d.city?.cash ?? 0],
    (e) => setsTax(e) || e.tx?.to === 'city' || (isPayroll(e) && / income tax at /.test(e.text)),
    money
  );
  const trouble = (s: CityState) =>
    s.scenario ? `${troubleName(s.scenario)}, until ${dayAndTime(s.scenario.end)}` : 'None';
  add(row('scenario', 'Scenario'), [trouble(c), trouble(d)], (e) => e.policy === 'scenario');
  const policies = (side: Side) =>
    side.own.filter((o) => o.event.policy === 'salary').map((o) => o.event.text.split(':')[0]);
  add(
    row('salaries', 'Salary changes'),
    [
      policies(left).join('; ') || 'None of its own',
      policies(right).join('; ') || 'None of its own',
    ],
    (e) => e.policy === 'salary'
  );
  const [f, g] = [statsOf(c), statsOf(d)];
  const whole = (x: number) => `${Math.round(x)}%`;
  add(row('employment', 'Employment'), [whole(f.employment), whole(g.employment)], () => false);
  add(
    row('income', 'Average monthly pay'),
    [Math.round(f.income), Math.round(g.income)],
    (e) => e.policy === 'salary' || e.policy === 'arrival',
    money
  );
  add(
    row('savings', 'Savings of all residents'),
    [f.savings, g.savings],
    (e) => setsTax(e) || e.policy === 'salary' || e.policy === 'arrival',
    money
  );
  add(
    row('happiness', 'Average happiness'),
    [f.happiness.toFixed(1), g.happiness.toFixed(1)],
    () => false
  );
  add(row('education', 'Education access'), [whole(f.education), whole(g.education)], () => false);
  add(
    row('healthcare', 'Healthcare access'),
    [whole(f.healthcare), whole(g.healthcare)],
    () => false
  );
  if (!diffs.some((x) => x.group === 'city'))
    same.push('Population, buildings, treasury and policies are the same.');

  return {
    minute,
    wanted,
    common,
    sides,
    start: partingOf(world, common),
    diffs,
    same,
  };
}

/** Events of one side alone that are worth reading, newest last, and how many small ones there are. */
export function uniqueTo(side: Side) {
  const notable = side.only.filter(({ event: e }) => weigh(e) > 0 || isPayroll(e));
  return { notable, others: side.only.length - notable.length };
}

/** What someone did to one timeline and not the other: the decisions that set them apart. */
export const steps = (side: Side) =>
  side.only.filter(
    ({ event: e }) =>
      (e.policy && !/ (opened its doors|ended as planned)/.test(e.text)) ||
      (e.kind === 'city' && /^Construction of /.test(e.text)) ||
      (e.kind === 'milestone' && / (accepted|declined) /.test(e.text))
  );
/** Where to look for the latest moment both have lived. */
export const latestShared = (world: World, a: TimelineId, b: TimelineId) =>
  Math.min(timelineOf(world, a).head, timelineOf(world, b).head);
