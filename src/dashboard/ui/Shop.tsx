import { FastForward, PackagePlus } from 'lucide-react';
import { DAY, dayAndTime } from '../sim/calendar';
import { accountName, rupees } from '../sim/money';
import { deliverable, supplyOf, troubleName } from '../sim/policies';
import { PRICING, boundsFor, nextReview, outlookOf } from '../sim/pricing';
import type { CityState } from '../sim/engine';
import { SHOP, grossProfit, type Shop } from '../sim/shop';
import type { Simulation } from '../sim/simulation';
import { Facts, NotYet, Result, Transactions } from './Money';
import { useDeals } from './useDeals';

/** Everyone who has come for a basket, served or not. */
const visits = ({ sold, missed }: Shop) => sold + missed.stock + missed.funds;

/** The price, where it is heading and why it last moved. */
function Price({ shop, state }: { shop: Shop; state: CityState }) {
  if (!shop.market) return null;
  const { minute, scenario } = state;
  const { usual, scarce } = supplyOf(state);
  const look = outlookOf(shop, { usual, scarce });
  const { changes } = shop.market;
  const { lowest, highest } = boundsFor(usual);
  const { step, plenty, days } = PRICING;
  return (
    <div className="cs-offer cs-price">
      <h3>Supply, demand and price</h3>
      <Facts
        rows={[
          ['Price now', <b key="price">{rupees(shop.price)}</b>],
          ['Mode', shop.manual ? 'Set by hand, in World Controls' : 'Automatic'],
          ['Demand', look ? `${look.wanted} baskets in ${days} days` : `Known after ${days} days`],
          ['Supply', look ? `${look.cover.toFixed(1)} days of stock` : `${shop.stock} baskets`],
          [
            'Heading for',
            shop.manual
              ? `Stays at ${rupees(shop.price)}`
              : look
                ? rupees(look.aim)
                : rupees(shop.price),
          ],
          ['Next review', dayAndTime(nextReview(minute))],
        ]}
      />
      <p className="cs-quiet">
        Under {scarce} days of stock the price rises, over {plenty} it falls, otherwise it returns
        to {rupees(usual)}. Always between {rupees(lowest)} and {rupees(highest)}, by at most{' '}
        {rupees(step)} a day.
        {scenario && ` ${troubleName(scenario)} is taken into account until it ends.`}
        {shop.manual && ' None of this applies while the price is set by hand.'}
      </p>
      <h4>Why it changed</h4>
      {!changes.length && <p className="cs-quiet">It has not changed so far.</p>}
      <ul className="cs-receipts">
        {changes.map((c) => (
          <li key={c.minute}>
            <span>
              <b>
                {rupees(c.from)} → {rupees(c.to)}
              </b>{' '}
              {dayAndTime(c.minute)}
            </span>
            <small>{c.why}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Shown on Green Basket Grocery. */
export function ShopBooks({ sim }: { sim: Simulation }) {
  const { deal, message, past } = useDeals(sim);
  const { shop, minute } = sim.state;
  const { wholesale, daily } = supplyOf(sim.state);
  if (!shop) return <NotYet what="Green Basket does not keep books of its own yet." />;
  const asked = visits(shop);
  const toNextCustomer = () => sim.skipUntil((s) => visits(s.shop!) > asked, 7);
  const skipTo = (then: number) => sim.skipUntil((s) => s.minute >= then, 8);
  return (
    <section className="cs-books" aria-label="Shop books">
      <div className="cs-offer">
        <h3>Shop books</h3>
        <Facts
          rows={[
            ['Owner', accountName(SHOP.owner)],
            ['Shop cash', <b key="cash">{rupees(shop.cash)}</b>],
            ['Stock', `${shop.stock} ${shop.stock === 1 ? 'basket' : 'baskets'}`],
            ['Price now', `${rupees(shop.price)} a basket`],
            ['Purchase cost', `${rupees(wholesale)} a basket`],
            ['Sold', `${shop.sold} for ${rupees(shop.sales)}`],
            ['Cost of those', rupees(shop.costOfSales)],
            ['Gross profit', <b key="profit">{rupees(grossProfit(shop))}</b>],
            ['Restocked', `${shop.bought} for ${rupees(shop.purchases)}`],
          ]}
        />
        {asked > shop.sold && (
          <p className="cs-quiet">
            Left empty-handed: {shop.missed.stock} because it was sold out, {shop.missed.funds}{' '}
            without enough money.
          </p>
        )}
        <p className="cs-quiet">
          Opened with {rupees(SHOP.cash)} and {SHOP.stock} baskets. Kabir’s own savings are kept
          apart.
        </p>
      </div>
      <div className="cs-offer">
        <h3>Restock</h3>
        <div className="cs-row">
          {[10, 20, 40].map((units) => (
            <button
              key={units}
              type="button"
              className="cs-btn"
              onClick={() =>
                deal(
                  { type: 'restock', units },
                  `${units} baskets bought for ${rupees(units * wholesale)} from the shop’s cash.`
                )
              }
            >
              <PackagePlus aria-hidden="true" /> {units} for {rupees(units * wholesale)}
            </button>
          ))}
        </div>
        {daily < Infinity && (
          <p className="cs-quiet">
            Supplies are short: {deliverable(sim.state)} more baskets can come today.
          </p>
        )}
        {past && (
          <p className="cs-quiet">You are viewing the past: you will be offered a branch first.</p>
        )}
        <Result message={message} />
      </div>
      <Price shop={shop} state={sim.state} />
      <div className="cs-offer">
        <h3>Skip ahead to</h3>
        <div className="cs-row">
          <button type="button" className="cs-btn" disabled={past} onClick={toNextCustomer}>
            <FastForward aria-hidden="true" /> Next customer
          </button>
          <button
            type="button"
            className="cs-btn"
            disabled={past}
            onClick={() => skipTo(nextReview(minute))}
          >
            <FastForward aria-hidden="true" /> Next price review
          </button>
          <button
            type="button"
            className="cs-btn"
            disabled={past}
            onClick={() => skipTo(minute + 7 * DAY)}
          >
            <FastForward aria-hidden="true" /> One week later
          </button>
        </div>
        {past && <p className="cs-quiet">Return to the latest moment to skip ahead.</p>}
      </div>
      <Transactions
        sim={sim}
        title="Receipts and payments"
        fits={(tx) => tx.from === 'shop' || tx.to === 'shop'}
        empty="Nothing sold or bought yet."
      />
    </section>
  );
}
