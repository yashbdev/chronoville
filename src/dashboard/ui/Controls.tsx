/**
 * World Controls: what the visitor can set for the whole city. Every control says how things stand,
 * what would change, for whom and from when, before anything is applied.
 */
import { FastForward, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { personById } from '../../data/people';
import { DAY, dayAndTime } from '../sim/calendar';
import type { Deal } from '../sim/economy';
import { agentOf, livingCost, type CityEvent } from '../sim/engine';
import { rupees } from '../sim/money';
import {
  LEVELS,
  LIMITS,
  deliverable,
  employersOf,
  nextPayday,
  payOn,
  paySlip,
  salaryPlan,
  supplyOf,
  supplyUnder,
  taxOn,
  taxRate,
  troubleName,
  type ScenarioKind,
} from '../sim/policies';
import { boundsFor, nextReview, outlookOf } from '../sim/pricing';
import type { Simulation } from '../sim/simulation';
import { Facts, NotYet, Result, Transactions } from './Money';
import Panel from './Panel';
import { useDeals } from './useDeals';
import { useSim } from './useSim';

const TABS = [
  ['pay', 'Salaries'],
  ['price', 'Prices'],
  ['tax', 'Income tax'],
  ['scenario', 'Scenario'],
] as const;
type Tab = (typeof TABS)[number][0];

const everyone = (sim: Simulation) => `all ${sim.state.agents.length} residents`;
const signed = (n: number) => `${n > 0 ? '+' : ''}${n}%`;

/** A whole number typed by the visitor. Empty while they are still typing. */
function Whole({
  label,
  value,
  onChange,
  least,
  most,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  least: number;
  most: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        step={1}
        min={least}
        max={most}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
const numberFrom = (text: string) => (/^-?\d+$/.test(text.trim()) ? Number(text) : NaN);

function Apply({
  sim,
  deal,
  done,
  children,
}: {
  sim: Simulation;
  deal: Deal;
  done: () => string;
  children: ReactNode;
}) {
  const { deal: arrange, message, past } = useDeals(sim);
  return (
    <>
      {past && (
        <p className="cs-quiet">You are viewing the past: you will be offered a branch first.</p>
      )}
      <button
        type="button"
        className="cs-btn cs-btn--main"
        onClick={() => {
          // Written out beforehand: once applied, the present is already the changed one.
          const text = done();
          arrange(deal, text);
        }}
      >
        {children}
      </button>
      <Result message={message} />
    </>
  );
}

/* --------------------------------- Salaries -------------------------------- */

function Salaries({ sim }: { sim: Simulation }) {
  const { state } = sim;
  const employers = employersOf(state);
  const [chosen, setChosen] = useState('');
  const [typed, setTyped] = useState('10');
  const employer = employers.find((e) => e.name === chosen) ?? employers[0];
  if (!employer) return <p className="cs-quiet">Nobody pays a salary in the city now.</p>;
  const percent = numberFrom(typed);
  const plan = salaryPlan(state, employer.name, Number.isNaN(percent) ? 0 : percent);
  const rate = taxRate(state);
  const total = (key: 'from' | 'to') => plan.reduce((n, p) => n + p[key], 0);
  const first = nextPayday(state.minute);
  return (
    <div className="cs-offer">
      <h3>Salaries by employer</h3>
      <div className="cs-row">
        <label>
          Employer
          <select value={employer.name} onChange={(e) => setChosen(e.target.value)}>
            {employers.map((e) => (
              <option key={e.name} value={e.name}>
                {e.name} ({e.staff.length})
              </option>
            ))}
          </select>
        </label>
        <Whole label="Change in percent" value={typed} onChange={setTyped} {...LIMITS.salary} />
      </div>
      <Facts
        rows={[
          ['Now', `${rupees(total('from'))} a month in all`],
          [
            'Proposed',
            <b key="to">{`${rupees(total('to'))} a month (${signed(percent || 0)})`}</b>,
          ],
          ['Applies to', plan.map((p) => personById(p.who).name).join(', ')],
          ['Takes effect', dayAndTime(state.minute)],
          ['First payday', dayAndTime(first)],
        ]}
      />
      <table className="cs-plan">
        <thead>
          <tr>
            <th scope="col">Resident</th>
            <th scope="col">Now, a month</th>
            <th scope="col">New, a month</th>
            <th scope="col">First pay</th>
          </tr>
        </thead>
        <tbody>
          {plan.map((p) => {
            const a = agentOf(state, p.who);
            const { pay } = payOn(p.to, a.carry);
            const { tax } = taxOn(pay, rate, a.taxCarry);
            return (
              <tr key={p.who}>
                <th scope="row">{personById(p.who).name}</th>
                <td>{rupees(p.from)}</td>
                <td>
                  <b>{rupees(p.to)}</b>
                </td>
                <td>
                  {rupees(pay)}
                  {tax > 0 && <small> less {rupees(tax)} tax</small>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Apply
        sim={sim}
        deal={{ type: 'salary', employer: employer.name, percent }}
        done={() =>
          `Done. ${plan.map((p) => `${personById(p.who).name} now earns ${rupees(p.to)}`).join(', ')}. First paid ${dayAndTime(first)}.`
        }
      >
        Apply to {employer.name}
      </Apply>
      <p className="cs-quiet">
        Pay arrives every evening at 06:00 PM, a thirtieth of the month at a time. What does not
        divide evenly is carried to the next payday. People who work for themselves have no salary
        to set, and a promotion still brings the pay it was advertised with.
      </p>
    </div>
  );
}

/* ---------------------------------- Prices --------------------------------- */

function Prices({ sim }: { sim: Simulation }) {
  const { state } = sim;
  const { shop, minute, scenario } = state;
  const [typed, setTyped] = useState(String(shop?.price ?? 100));
  const { deal, message, past } = useDeals(sim);
  if (!shop?.market) return <NotYet what="Green Basket does not set prices of its own yet." />;
  const price = numberFrom(typed);
  const supply = supplyOf(state);
  const aim = outlookOf(shop, supply)?.aim ?? shop.price;
  const { lowest, highest } = boundsFor(supply.usual);
  return (
    <>
      <div className="cs-offer">
        <h3>Price of a basket</h3>
        <p className="cs-mode" data-manual={!!shop.manual}>
          {shop.manual ? 'Set by hand' : 'Automatic pricing'}
          <small>
            {shop.manual
              ? `Since ${dayAndTime(shop.manual.since)}`
              : `Next review ${dayAndTime(nextReview(minute))}`}
          </small>
        </p>
        <Whole label="New price in rupees" value={typed} onChange={setTyped} {...LIMITS.price} />
        <Facts
          rows={[
            ['Now', `${rupees(shop.price)}, ${shop.manual ? 'set by hand' : 'automatic'}`],
            [
              'Proposed',
              <b key="to">{Number.isNaN(price) ? '—' : `${rupees(price)}, set by hand`}</b>,
            ],
            ['Applies to', 'Every basket sold at Green Basket'],
            ['Takes effect', `${dayAndTime(minute)}, from the next customer`],
          ]}
        />
        {price < supply.wholesale && (
          <p className="cs-quiet">
            That is below the purchase cost of {rupees(supply.wholesale)}, so the shop would lose
            money on each basket.
          </p>
        )}
        <Apply
          sim={sim}
          deal={{ type: 'price', price }}
          done={() => `A basket costs ${rupees(price)} from now on. Automatic pricing is off.`}
        >
          Set this price
        </Apply>
      </div>
      <div className="cs-offer">
        <h3>Return to automatic pricing</h3>
        <Facts
          rows={[
            ['Now', shop.manual ? 'Set by hand' : 'Automatic'],
            ['Proposed', 'Automatic, one review a day at 06:00 AM'],
            ['Heading for', `${rupees(aim)} with today’s stock and customers`],
            ['Range', `${rupees(lowest)} to ${rupees(highest)}, at most ₹5 a day`],
            ['First review', dayAndTime(nextReview(minute))],
          ]}
        />
        {scenario && (
          <p className="cs-quiet">
            {troubleName(scenario)} is running, so {rupees(supply.usual)} counts as the usual price
            and under {supply.scarce} days of stock as scarce, until {dayAndTime(scenario.end)}.
          </p>
        )}
        {past && shop.manual && (
          <p className="cs-quiet">You are viewing the past: you will be offered a branch first.</p>
        )}
        <button
          type="button"
          className="cs-btn"
          disabled={!shop.manual}
          onClick={() =>
            deal(
              { type: 'price', price: null },
              `Automatic again, starting from ${rupees(shop.price)}. It moves by at most ₹5 at each review.`
            )
          }
        >
          <RotateCcw aria-hidden="true" />
          {shop.manual ? 'Return to automatic' : 'Automatic already'}
        </button>
        <Result message={message} />
      </div>
    </>
  );
}

/* ------------------------------------ Tax ---------------------------------- */

function Tax({ sim }: { sim: Simulation }) {
  const { state } = sim;
  const now = taxRate(state);
  const [typed, setTyped] = useState(String(now || 10));
  const rate = numberFrom(typed);
  const shown = Number.isNaN(rate) ? now : rate;
  const first = nextPayday(state.minute);
  const rows = state.agents.map((a) => {
    const { pay } = payOn(a.income, a.carry);
    const { tax } = taxOn(pay, shown, a.taxCarry);
    return { id: a.id, pay, tax, last: paySlip(state, a).last };
  });
  const sum = (key: 'pay' | 'tax') => rows.reduce((n, r) => n + r[key], 0);
  return (
    <>
      <div className="cs-offer">
        <h3>Income tax</h3>
        <Whole
          label="Rate in percent of daily pay"
          value={typed}
          onChange={setTyped}
          {...LIMITS.tax}
        />
        <Facts
          rows={[
            ['Now', now ? `${now}%` : 'No income tax'],
            ['Proposed', <b key="to">{Number.isNaN(rate) ? '—' : `${rate}%`}</b>],
            ['Applies to', `The daily pay of ${everyone(sim)}`],
            ['Takes effect', dayAndTime(state.minute)],
            ['First payday', dayAndTime(first)],
          ]}
        />
        <table className="cs-plan">
          <caption>Next payday at {shown}%</caption>
          <thead>
            <tr>
              <th scope="col">Resident</th>
              <th scope="col">Gross</th>
              <th scope="col">Tax</th>
              <th scope="col">Take-home</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">{personById(r.id).name}</th>
                <td>{rupees(r.pay)}</td>
                <td>{rupees(r.tax)}</td>
                <td>
                  <b>{rupees(r.pay - r.tax)}</b>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Together</th>
              <td>{rupees(sum('pay'))}</td>
              <td>{rupees(sum('tax'))}</td>
              <td>{rupees(sum('pay') - sum('tax'))}</td>
            </tr>
          </tfoot>
        </table>
        <Apply
          sim={sim}
          deal={{ type: 'tax', rate }}
          done={() =>
            rate
              ? `Income tax is ${rate}%. The treasury receives it from ${dayAndTime(first)}.`
              : 'No more income tax. What the treasury holds stays there.'
          }
        >
          Apply this rate
        </Apply>
      </div>
      <div className="cs-offer">
        <h3>City treasury</h3>
        <Facts
          rows={[
            ['Balance', <b key="cash">{rupees(state.city?.cash ?? 0)}</b>],
            ['Collected so far', rupees(state.city?.collected ?? 0)],
          ]}
        />
        <p className="cs-quiet">
          The tax is held back from the evening’s pay. Rent, café takings and shop profits are not
          taxed, and the treasury does not spend anything yet.
        </p>
      </div>
      <Transactions
        sim={sim}
        title="Paid into the treasury"
        fits={(tx) => tx.to === 'city'}
        empty="No tax collected so far."
      />
    </>
  );
}

/* --------------------------------- Scenarios ------------------------------- */

const KINDS: Record<ScenarioKind, { title: string; level: string }> = {
  inflation: { title: 'Inflation', level: 'Prices rise by' },
  shortage: { title: 'Supply shortage', level: 'Supplies missing' },
};

/** The costs and supplies a scenario touches, before and during it. */
function Effects({ sim, kind, level }: { sim: Simulation; kind: ScenarioKind; level: number }) {
  const { state } = sim;
  const calm = { ...state, scenario: undefined };
  const living = calm.agents.reduce((n, a) => n + livingCost(calm, a.id), 0);
  const up = (n: number) => Math.round((n * (100 + level)) / 100);
  const [before, during] = [supplyUnder(), supplyUnder({ kind, level })];
  const costly = calm.agents.reduce((n, a) => n + up(livingCost(calm, a.id)), 0);
  const range = (usual: number) => {
    const { lowest, highest } = boundsFor(usual);
    return `${rupees(lowest)}–${rupees(highest)}`;
  };
  const rows: [string, string, string][] =
    kind === 'inflation'
      ? [
          ['Living costs of everyone, a day', rupees(living), rupees(costly)],
          ['A meal at Corner Coffee', rupees(180), rupees(up(180))],
          ['Wholesale cost of a basket', rupees(before.wholesale), rupees(during.wholesale)],
          ['Usual price automatic pricing aims for', rupees(before.usual), rupees(during.usual)],
          ['Its lowest and highest price', range(before.usual), range(during.usual)],
        ]
      : [
          ['Baskets delivered, a day', 'No limit', `At most ${during.daily}`],
          ['Wholesale cost of a basket', rupees(before.wholesale), rupees(during.wholesale)],
          [
            'Stock that counts as scarce',
            `Under ${before.scarce} days`,
            `Under ${during.scarce} days`,
          ],
        ];
  return (
    <table className="cs-plan">
      <caption>What changes</caption>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">What</span>
          </th>
          <th scope="col">Normally</th>
          <th scope="col">Meanwhile</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([what, a, b]) => (
          <tr key={what}>
            <th scope="row">{what}</th>
            <td>{a}</td>
            <td>
              <b>{b}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** How the daily price review takes the scenario into account, for the mode it is in now. */
const Interplay = ({ sim, kind }: { sim: Simulation; kind: ScenarioKind }) => (
  <p className="cs-quiet">
    {kind === 'inflation'
      ? 'Automatic pricing follows by at most ₹5 a day, and heads back the same way once it is over. '
      : 'Automatic pricing raises the price sooner, because baskets count as scarce earlier. '}
    {sim.state.shop?.manual
      ? 'The price is set by hand now, so it will not move by itself.'
      : 'A price set by hand would stay as it is.'}{' '}
    Salaries, rents and loans do not change. Every cost is worked out from its normal amount each
    time, so nothing adds up twice.
  </p>
);

function Scenarios({ sim }: { sim: Simulation }) {
  const { state } = sim;
  const { minute, scenario } = state;
  const { deal, message, past } = useDeals(sim);
  const [kind, setKind] = useState<ScenarioKind>('inflation');
  const [level, setLevel] = useState(20);
  const [typed, setTyped] = useState('5');
  const days = numberFrom(typed);
  if (scenario)
    return (
      <div className="cs-offer">
        <h3>{troubleName(scenario)}</h3>
        <Facts
          rows={[
            ['Began', dayAndTime(scenario.start)],
            ['Ends', <b key="end">{dayAndTime(scenario.end)}</b>],
            ['Applies to', `The shop, the café and ${everyone(sim)}`],
            ...(scenario.kind === 'shortage'
              ? ([['Still to come today', `${deliverable(state)} baskets`]] as const)
              : []),
          ]}
        />
        <Effects sim={sim} kind={scenario.kind} level={scenario.level} />
        <Interplay sim={sim} kind={scenario.kind} />
        <div className="cs-row">
          <button
            type="button"
            className="cs-btn"
            onClick={() =>
              deal({ type: 'calm' }, 'It is over. Everything costs its normal amount.')
            }
          >
            End it now
          </button>
          <button
            type="button"
            className="cs-btn"
            disabled={past}
            onClick={() => sim.skipUntil((s) => s.minute >= scenario.end, LIMITS.days.most + 1)}
          >
            <FastForward aria-hidden="true" /> Skip to its end
          </button>
        </div>
        <Result message={message} />
      </div>
    );
  return (
    <div className="cs-offer">
      <h3>A passing scenario</h3>
      <div className="cs-row">
        <label>
          Scenario
          <select
            value={kind}
            onChange={(e) => {
              const next = e.target.value as ScenarioKind;
              setKind(next);
              setLevel(LEVELS[next][1]);
            }}
          >
            {(Object.keys(KINDS) as ScenarioKind[]).map((k) => (
              <option key={k} value={k}>
                {KINDS[k].title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {KINDS[kind].level}
          <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>
            {LEVELS[kind].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
        <Whole label="Days" value={typed} onChange={setTyped} {...LIMITS.days} />
      </div>
      <Facts
        rows={[
          ['Now', 'No scenario'],
          [
            'Proposed',
            <b key="to">{`${troubleName({ kind, level })}${days > 0 ? ` for ${days} days` : ''}`}</b>,
          ],
          ['Applies to', `The shop, the café and ${everyone(sim)}`],
          ['Takes effect', dayAndTime(minute)],
          ['Ends by itself', days > 0 ? dayAndTime(minute + days * DAY) : '—'],
        ]}
      />
      <Effects sim={sim} kind={kind} level={level} />
      <Interplay sim={sim} kind={kind} />
      <Apply
        sim={sim}
        deal={{ type: 'scenario', kind, level, days }}
        done={() =>
          `${troubleName({ kind, level })} began. It ends ${dayAndTime(minute + days * DAY)}.`
        }
      >
        Start {KINDS[kind].title.toLowerCase()}
      </Apply>
      <Result message={message} />
    </div>
  );
}

/* ---------------------------------- Panel ---------------------------------- */

/** Everything changed so far in this timeline, each an entry in its log. */
function Changes({ sim, onOpen }: { sim: Simulation; onOpen: (e: CityEvent) => void }) {
  const [size, setSize] = useState(4);
  const all = sim.events.map((e, n) => ({ e, n })).filter(({ e }) => e.policy);
  const list = all.reverse().slice(0, size);
  return (
    <>
      <h3>Changes in Timeline {sim.world.active}</h3>
      {!list.length && <p className="cs-quiet">Nothing has been changed here so far.</p>}
      <ul className="cs-receipts">
        {list.map(({ e, n }) => (
          <li key={n}>
            <button type="button" className="cs-link" onClick={() => onOpen(e)}>
              {e.text}
            </button>
            <small>
              {dayAndTime(e.minute)} · event {n + 1}
              {e.tx && ` · ${e.tx.id}`}
            </small>
          </li>
        ))}
      </ul>
      {all.length > size && (
        <button type="button" className="cs-btn cs-btn--quiet" onClick={() => setSize(size + 12)}>
          Show earlier
        </button>
      )}
    </>
  );
}

export function ControlsPanel({
  sim,
  onClose,
  onOpen,
}: {
  sim: Simulation;
  onClose: () => void;
  onOpen: (e: CityEvent) => void;
}) {
  useSim(sim);
  const [tab, setTab] = useState<Tab>('pay');
  const past = !sim.atPresent;
  const { minute } = sim.state;
  return (
    <Panel title="World Controls" note="Set the rules of the whole city" onClose={onClose}>
      <div className="cs-tabs cs-tabs--wrap" role="tablist" aria-label="World Controls">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <section className="cs-books" aria-label={TABS.find(([id]) => id === tab)![1]}>
        {tab === 'pay' && <Salaries sim={sim} />}
        {tab === 'price' && <Prices sim={sim} />}
        {tab === 'tax' && <Tax key={taxRate(sim.state)} sim={sim} />}
        {tab === 'scenario' && <Scenarios sim={sim} />}
        <button
          type="button"
          className="cs-btn"
          disabled={past}
          onClick={() => sim.skipUntil((s) => s.minute >= nextPayday(minute), 2)}
        >
          <FastForward aria-hidden="true" />
          {past ? 'Return to the latest moment to skip' : 'Skip to the next payday'}
        </button>
        <Changes sim={sim} onOpen={onOpen} />
      </section>
    </Panel>
  );
}

/** The way in, from the Stats panel. */
export const ControlsButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="cs-btn cs-btn--main" onClick={onClick}>
    <SlidersHorizontal aria-hidden="true" /> World Controls
  </button>
);
