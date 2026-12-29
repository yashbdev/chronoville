/** Green Basket Grocery: Kabir's shop, with money and shelves of its own. */
import type { Agent, CityState, Tell } from './engine';
import { rupees, transfer } from './money';
import type { Market } from './pricing';
import { countDelivery, deliverable, supplyOf } from './policies';
import { personById, type PersonId } from '../../data/people';

/** What the shop starts with, and what it trades in: baskets of groceries. */
export const SHOP = {
  owner: 'kabir' as PersonId,
  cash: 5000,
  stock: 60,
  /** The usual selling price, and the purchase cost, of one basket. */
  price: 100,
  cost: 60,
  /** The most baskets the shelves hold. */
  room: 200,
} as const;

export type Shop = {
  /** Minute at which its books begin. */
  opened: number;
  cash: number;
  stock: number;
  price: number;
  /** Baskets sold, money taken for them and what those baskets had cost. */
  sold: number;
  sales: number;
  costOfSales: number;
  /** Baskets bought since the books began, and what was paid for them. */
  bought: number;
  purchases: number;
  /** Customers who left without a basket. */
  missed: { stock: number; funds: number };
  /** What the daily price review goes by. */
  market?: Market;
  /** The price was set by hand at this minute, and the daily review leaves it alone. */
  manual?: { since: number };
  /** Baskets on the shelves by what they cost, oldest first. Only kept while those differ. */
  lots?: { units: number; cost: number }[];
};

export const openShop = (minute: number): Shop => ({
  opened: minute,
  cash: SHOP.cash,
  stock: SHOP.stock,
  price: SHOP.price,
  sold: 0,
  sales: 0,
  costOfSales: 0,
  bought: 0,
  purchases: 0,
  missed: { stock: 0, funds: 0 },
});

export const grossProfit = (shop: Shop) => shop.sales - shop.costOfSales;

/** Sells one basket to a customer, or nothing at all. */
export function sell(state: CityState, a: Agent, tell: Tell): 'sold' | 'stock' | 'funds' {
  const shop = state.shop!;
  const { name } = personById(a.id);
  const refuse = (why: 'stock' | 'funds', text: string) => {
    shop.missed[why] += 1;
    tell({ kind: 'money', text, who: a.id, place: 'grocery' });
    return why;
  };
  // Everyone who comes for a basket counts as demand, whether or not there is one left.
  if (shop.market?.asked.length) shop.market.asked[0] += 1;
  if (shop.stock < 1) return refuse('stock', `${name} found Green Basket sold out.`);
  const { price } = shop;
  // Baskets leave in the order they came.
  const cost = shop.lots?.[0].cost ?? SHOP.cost;
  const tx = transfer(state, {
    kind: 'sale',
    from: a.id,
    to: 'shop',
    amount: price,
    units: 1,
    price,
    cost,
  });
  if (!tx) return refuse('funds', `${name} could not afford a basket at Green Basket.`);
  shop.stock -= 1;
  shop.sold += 1;
  shop.sales += price;
  shop.costOfSales += cost;
  if (shop.lots) {
    if (!--shop.lots[0].units) shop.lots.shift();
    if (shop.lots.every((l) => l.cost === SHOP.cost)) delete shop.lots;
  }
  a.spent += price;
  a.visits += 1;
  tell({
    kind: 'money',
    text: `${name} shopped at Green Basket for ${rupees(price)}.`,
    who: a.id,
    place: 'grocery',
    tx,
  });
  return 'sold';
}

/** Why the shop cannot buy this many baskets, or null if it can. */
export function restockRefusal(state: CityState, units: number) {
  const { shop } = state;
  if (!shop) return 'The shop’s books have not begun yet.';
  if (!Number.isSafeInteger(units) || units < 1) return 'Choose at least one basket.';
  const cost = units * supplyOf(state).wholesale;
  const left = deliverable(state);
  if (units > left)
    return `Supplies are short: the supplier can bring ${left} more baskets today. Nothing was bought.`;
  if (cost > shop.cash)
    return `${units} baskets cost ${rupees(cost)} and the shop has ${rupees(shop.cash)}. Nothing was bought.`;
  if (shop.stock + units > SHOP.room) return `The shelves hold ${SHOP.room} baskets at most.`;
  return null;
}

/** Buys baskets from the supplier with the shop's own money. */
export function restock(state: CityState, units: number, tell: Tell) {
  const shop = state.shop!;
  const cost = supplyOf(state).wholesale;
  const amount = units * cost;
  const tx = transfer(state, {
    kind: 'restock',
    from: 'shop',
    to: 'supplier',
    amount,
    units,
    cost,
  });
  if (!tx) return;
  countDelivery(state, units);
  if (shop.lots || cost !== SHOP.cost)
    shop.lots = [
      ...(shop.lots ?? (shop.stock ? [{ units: shop.stock, cost: SHOP.cost }] : [])),
      { units, cost },
    ];
  shop.stock += units;
  shop.bought += units;
  shop.purchases += amount;
  tell({
    kind: 'milestone',
    text: `Kabir restocked Green Basket: ${units} baskets for ${rupees(amount)}, paid by the shop.`,
    who: SHOP.owner,
    place: 'grocery',
    tx,
  });
}
