/**
 * Why two timelines differ, from what was recorded and nothing else. Each sentence says what kind of
 * thing it is: a calculation, a recorded cause, something both inherited, or only an observation.
 */
import { personById } from '../../data/people';
import { dayAndTime } from './calendar';
import {
  isShopping,
  sameShopping,
  setsPay,
  setsTax,
  shoppingOf,
  type Comparison,
  type Diff,
  type Own,
  type Payslip,
  type Side,
} from './compare';
import { refOf } from './branches';
import { agentOf, type CityEvent } from './engine';
import { rupees } from './money';
import type { World } from './simulation';

export type Statement = {
  kind: 'calculation' | 'cause' | 'shared' | 'observation';
  text: string;
  /** The events it rests on. */
  refs: string[];
};
export const KINDS: Record<Statement['kind'], string> = {
  calculation: 'Calculation',
  cause: 'Recorded cause',
  shared: 'Inherited by both',
  observation: 'Observation',
};

const T = (side: Side) => `Timeline ${side.id}`;
const paise = (n: number) => `₹${(n / 100).toFixed(2)}`;
const apart = (x: number, y: number, a: Side, b: Side) =>
  x === y
    ? `${T(a)} and ${T(b)} both have ${rupees(x)}.`
    : `${T(a)} has ${rupees(x)} and ${T(b)} has ${rupees(y)}: a difference of ${rupees(Math.abs(y - x))}.`;

const grossLine = (s: Payslip) =>
  s.exact
    ? `${rupees(s.salary)} a month${s.carried ? ` plus ${s.carried} carried over` : ''}, divided by 30, gives ${rupees(s.gross)} gross${s.left ? ` and carries ${s.left} to the next payday` : ''}.`
    : `${rupees(s.salary)} a month, divided by 30, gives ${rupees(s.gross)} gross.`;
const taxLine = (s: Payslip) =>
  s.rate
    ? `${s.rate}% of ${rupees(s.gross)}${s.taxCarried ? ` plus ${paise(s.taxCarried)} carried over` : ''} is ${paise(s.gross * s.rate + s.taxCarried)}: ${rupees(s.tax)} was taken${s.taxLeft ? ` and ${paise(s.taxLeft)} waits for the next payday` : ''}.`
    : 'There was no income tax, so nothing was taken.';

/** An event that only one of the two has, and where that one has it from. */
const quote = (side: Side, o: Own): Statement => {
  const owner = o.ref.split('#')[0];
  const where =
    owner === side.id
      ? `Recorded in ${T(side)} only`
      : `Recorded in Timeline ${owner} and inherited by ${T(side)} alone`;
  return {
    kind: 'cause',
    text: `${where}, ${dayAndTime(o.event.minute)}: ${o.event.text}`,
    refs: [o.ref],
  };
};
const step = (from: number, to: number, what: string) =>
  from === to
    ? `the same ${what}`
    : `${rupees(Math.abs(to - from))} ${to > from ? 'more' : 'less'} ${what}`;

/** The explanation of one difference. The first sentence is always the difference itself. */
export function explain(world: World, c: Comparison, d: Diff): Statement[] {
  const [a, b] = c.sides;
  const [field, key] = d.id.split(':');
  const out: Statement[] = [];
  const calc = (text: string, refs: string[] = []) => out.push({ kind: 'calculation', text, refs });
  const note = (text: string, refs: string[] = []) => out.push({ kind: 'observation', text, refs });
  /** Events of one side alone that brought this about, up to the moment that counts. */
  const causes = (fits: (e: CityEvent) => boolean, until = c.minute, most = 4) => {
    let found = 0;
    for (const side of c.sides) {
      const list = side.only.filter((o) => fits(o.event) && o.event.minute <= until);
      list.slice(0, most).forEach((o) => out.push(quote(side, o)));
      if (list.length > most)
        note(
          `${T(side)} has ${list.length - most} more records of this kind, listed under Records.`
        );
      found += list.length;
    }
    return found;
  };
  /** The latest event before the parting that both still go by. */
  const handedDown = (fits: (e: CityEvent) => boolean) => {
    for (let n = c.common.events - 1; n >= 0; n--) {
      const e = a.t.log[n];
      if (!fits(e)) continue;
      out.push({
        kind: 'shared',
        text: `Both have this from before they parted, ${dayAndTime(e.minute)}: ${e.text}`,
        refs: [refOf(world, a.id, n)],
      });
      return;
    }
  };
  const noCause = () =>
    note('No recorded event names a cause, so this is an observation and not an explanation.');

  if (d.who && (field === 'gross' || field === 'tax' || field === 'net') && d.payslips) {
    const who = d.who;
    const { name } = personById(who);
    const [s, u] = d.payslips as [Payslip, Payslip];
    const pick = (p: Payslip) => p[field];
    calc(`${name}, payday ${dayAndTime(s.minute)}. ${apart(pick(s), pick(u), a, b)}`);
    if (field !== 'tax' || s.gross !== u.gross)
      for (const [side, p] of [
        [a, s],
        [b, u],
      ] as const)
        calc(`${T(side)}: ${grossLine(p)}`);
    if (field !== 'gross')
      for (const [side, p] of [
        [a, s],
        [b, u],
      ] as const)
        calc(`${T(side)}: ${taxLine(p)}`);
    if (field === 'net')
      calc(
        `${T(b)} has ${step(s.gross, u.gross, 'gross pay')} and ${step(s.tax, u.tax, 'tax')} than ${T(a)}, so ${step(s.net, u.net, 'to take home')}.`.replace(
          /the same (gross pay|tax) than/,
          'the same $1 as'
        )
      );
    const pay = s.gross !== u.gross;
    const taxed = field !== 'gross' && s.rate !== u.rate;
    if (!causes((e) => (pay && setsPay(e, who)) || (taxed && setsTax(e)), s.minute)) noCause();
    if (!pay) {
      note(`Gross pay is the same in both: ${rupees(s.gross)}.`);
      handedDown((e) => e.policy === 'salary' && setsPay(e, who));
    }
    if (field !== 'gross' && s.rate === u.rate)
      note(`The tax rate is the same in both: ${s.rate}%.`);
  } else if (field === 'savings') {
    const who = d.who!;
    const { name } = personById(who);
    const [x, y] = c.sides.map((side) => agentOf(side.state, who));
    calc(`${name}, ${dayAndTime(c.minute)}. ${apart(x.savings, y.savings, a, b)}`);
    const first = c.start.agents.find((p) => p.id === who);
    if (first) {
      calc(`When the timelines parted, both had ${rupees(first.savings)}.`);
      for (const side of c.sides) {
        const now = agentOf(side.state, who);
        const earned = now.earned - first.earned;
        const taxed = (now.taxed ?? 0) - (first.taxed ?? 0);
        const spent = now.spent - first.spent;
        const other = now.savings - first.savings - earned + taxed + spent;
        calc(
          `Since then in ${T(side)}: ${rupees(earned)} came in, ${rupees(taxed)} went to income tax and ${rupees(spent)} was spent${
            other
              ? `, and loans, repayments and sales ${other > 0 ? 'brought' : 'took'} ${rupees(Math.abs(other))}`
              : ''
          }.`
        );
      }
    }
    const [p, q] = d.payslips ?? [];
    causes((e) => setsPay(e, who) || (p?.rate !== q?.rate && setsTax(e)));
  } else if (field === 'title' || field === 'employer' || field === 'salary') {
    calc(`${personById(d.who!).name}: ${T(a)} has ${d.a}, ${T(b)} has ${d.b}.`);
    if (!causes((e) => setsPay(e, d.who!))) noCause();
  } else if (field === 'lives') {
    calc(`${personById(d.who!).name} lives in ${T(d.a === 'Yes' ? a : b)} only.`);
    if (!causes((e) => e.policy === 'arrival' && e.who === d.who)) noCause();
  } else if (field === 'shop') {
    const [m, n] = c.sides.map((side) => side.state.shop!);
    calc(`${d.label} at Green Basket: ${d.a} in ${T(a)}, ${d.b} in ${T(b)}.`);
    if (key === 'mode' || key === 'price') {
      if (
        !causes(
          (e) =>
            e.policy === 'price' ||
            e.policy === 'scenario' ||
            / the price of a basket from /.test(e.text)
        )
      )
        noCause();
    } else {
      for (const side of c.sides) {
        const sales = side.own.filter((o) => o.event.tx?.kind === 'sale');
        const taken = sales.reduce((sum, o) => sum + o.event.tx!.amount, 0);
        const cost = sales.reduce((sum, o) => sum + o.event.tx!.cost!, 0);
        const bought = side.own.filter((o) => o.event.tx?.kind === 'restock');
        const paid = bought.reduce((sum, o) => sum + o.event.tx!.amount, 0);
        const units = bought.reduce((sum, o) => sum + o.event.tx!.units!, 0);
        calc(
          `Since the timelines parted, ${T(side)} sold ${sales.length} baskets for ${rupees(taken)}, which had cost ${rupees(cost)}, and bought ${units} baskets for ${rupees(paid)}.`
        );
      }
      causes((e) => e.tx?.kind === 'restock' || e.policy === 'price' || e.policy === 'scenario');
      if (m.sold !== n.sold)
        note(
          'The records show who bought and when. They do not record why someone came or stayed away.'
        );
    }
  } else if (field === 'city' && key === 'treasury') {
    calc(`The treasury holds ${d.a} in ${T(a)} and ${d.b} in ${T(b)}.`);
    for (const side of c.sides) {
      const taxes = side.own.filter((o) => o.event.tx?.to === 'city');
      const total = taxes.reduce((sum, o) => sum + o.event.tx!.amount, 0);
      calc(
        `Since the timelines parted, ${T(side)} collected ${rupees(total)} in ${taxes.length} tax payments.`,
        taxes.slice(0, 14).map((o) => o.ref)
      );
    }
    if (!causes(setsTax)) noCause();
  } else if (field === 'city') {
    calc(`${d.label}: ${d.a} in ${T(a)}, ${d.b} in ${T(b)}.`);
    const known = new Set(d.records.flat().map((r) => r.ref));
    const found = known.size
      ? causes(
          (e) =>
            c.sides.some((side) => side.only.some((o) => o.event === e && known.has(o.ref))) &&
            !isShopping(e)
        )
      : 0;
    if (!found)
      note(
        'This is a total over all residents. The differences between single residents, above, show where it comes from.'
      );
  } else if (field === 'tie') {
    calc(`${d.label}: ${d.a} in ${T(a)}, ${d.b} in ${T(b)}.`);
    const known = new Set(d.records.flat().map((r) => r.ref));
    const found = causes((e) =>
      c.sides.some((side) => side.only.some((o) => o.event === e && known.has(o.ref)))
    );
    note(
      found
        ? 'Ties change only by recorded meetings, conversations and decisions, each by a fixed amount.'
        : 'No meeting or conversation of these two is recorded in one timeline alone.'
    );
  } else {
    // Memories, decisions and offers: their records already say what happened, and why if it was said.
    calc(`${d.label}: ${d.a} in ${T(a)}, ${d.b} in ${T(b)}.`);
    d.records.forEach((list, i) => {
      list.slice(0, 4).forEach((r) =>
        out.push({
          kind: 'cause',
          text: `Recorded in ${T(c.sides[i])} only${r.minute === undefined ? '' : `, ${dayAndTime(r.minute)}`}: ${r.text}`,
          refs: r.ref ? [r.ref] : [],
        })
      );
      if (list.length > 4)
        note(`${T(c.sides[i])} has ${list.length - 4} more, listed under Records.`);
    });
  }

  // What people bought is worth saying next to anything about money, but it is not a cause.
  if (d.who && ['gross', 'tax', 'net', 'savings'].includes(field)) {
    const [x, y] = c.sides.map((side) => shoppingOf(side, d.who));
    const { name } = personById(d.who);
    if (sameShopping(x, y))
      note(
        `${name}’s shopping was the same in both since the timelines parted: ${x.length || 'no'} ${x.length === 1 ? 'purchase' : 'purchases'}. That is what happened, not proof that pay never changes it.`
      );
    else
      note(
        `${name}’s shopping differs: ${x.length} purchases in ${T(a)} and ${y.length} in ${T(b)}. The records do not say why.`
      );
  }
  return out;
}

/** An event that only one timeline has. */
export function explainEvent(c: Comparison, side: Side, o: Own): Statement[] {
  const other = c.sides.find((s) => s !== side)!;
  const reason =
    o.event.kind === 'decision' &&
    side.state.agents
      .find((x) => x.id === o.event.who)
      ?.decisions?.find((x) => x.minute === o.event.minute)?.reason;
  return [
    quote(side, o),
    ...(reason
      ? [{ kind: 'cause' as const, text: `Reason given at the time: ${reason}`, refs: [o.ref] }]
      : []),
    {
      kind: 'observation',
      text: `${T(other)} has no such event up to ${dayAndTime(c.minute)}. The records do not say why it is missing there.`,
      refs: [],
    },
  ];
}

/** Belongs to exactly these timelines, this moment and these records. Any change makes a new one. */
export function keyOf(c: Comparison, id: string, said: ReadonlyArray<Statement>) {
  const [a, b] = c.sides;
  let h = 2166136261;
  for (const ch of said.map((s) => s.refs.join() + s.text).join('\n'))
    h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return [a.id, b.id, c.minute, id, (h >>> 0).toString(36)].join('|');
}
