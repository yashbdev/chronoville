/**
 * What a basket costs at Green Basket, reviewed once a day from the shop's own
 * stock and customers. The formula, with no chance in it:
 *
 *   days of stock = baskets on the shelves / baskets asked for per day
 *                   (average of the last three full days, including customers
 *                   who found the shop sold out)
 *   under 4 days  : aim for 100 + 30 x (4 - days) / 4, at most 130 rupees
 *   4 to 12 days  : aim for the usual 100 rupees
 *   over 12 days  : aim for 100 - 20 x (days - 12) / 12, at least 80 rupees
 *
 * The aim is rounded to whole rupees and the price moves towards it by no more
 * than 5 rupees a day. Without three days of customers it stays as it is.
 *
 * Inflation raises the usual price, and with it both limits, by its percentage.
 * A supply shortage makes baskets count as scarce sooner. A price set by hand
 * stays; the customers are still counted, so that automatic pricing can take
 * over again at any time.
 */
import { DAY, minuteOfDay } from './calendar';
import type { CityState, Tell } from './engine';
import { rupees } from './money';
import { supplyOf } from './policies';
import { SHOP, type Shop } from './shop';

export const PRICING = {
  /** Every day at 6 AM, before the first customer. */
  hour: 6 * 60,
  days: 3,
  scarce: 4,
  plenty: 12,
  highest: 130,
  lowest: 80,
  step: 5,
} as const;

export type PriceChange = { minute: number; from: number; to: number; why: string };
export type Market = {
  /** Baskets asked for since each review, newest first. Empty until the first review. */
  asked: number[];
  /** The latest changes, newest first. */
  changes: PriceChange[];
};
export const openMarket = (): Market => ({ asked: [], changes: [] });

/** The limits move with the usual price: 130% and 80% of it. */
export const boundsFor = (usual: number) => ({
  highest: Math.round((usual * PRICING.highest) / SHOP.price),
  lowest: Math.round((usual * PRICING.lowest) / SHOP.price),
});

/** What the formula makes of the stock and customers, or null without three full days of them. */
export function reviewOf(
  stock: number,
  days: ReadonlyArray<number>,
  { usual, scarce }: { usual: number; scarce: number } = {
    usual: SHOP.price,
    scarce: PRICING.scarce,
  }
) {
  if (days.length < PRICING.days) return null;
  const wanted = days.slice(0, PRICING.days).reduce((a, b) => a + b, 0);
  if (!wanted) return null;
  const cover = (stock * PRICING.days) / wanted;
  const { plenty } = PRICING;
  const { highest, lowest } = boundsFor(usual);
  const aim =
    cover < scarce
      ? usual + Math.round(((highest - usual) * (scarce - cover)) / scarce)
      : cover > plenty
        ? usual - Math.round((usual - lowest) * Math.min(1, (cover - plenty) / plenty))
        : usual;
  return { wanted, cover, aim };
}

/** The review as it would come out now, counting only full days. */
export const outlookOf = (shop: Shop, terms?: { usual: number; scarce: number }) =>
  shop.market ? reviewOf(shop.stock, shop.market.asked.slice(1), terms) : null;

export const nextReview = (minute: number) => {
  const today = minute - minuteOfDay(minute) + PRICING.hour;
  return today > minute ? today : today + DAY;
};

/** Adjusts the price once a day. Receipts already written keep the price that was paid. */
export function reviewPrice(state: CityState, tell: Tell) {
  const { shop } = state;
  if (!shop?.market || minuteOfDay(state.minute) !== PRICING.hour) return;
  const { market } = shop;
  const terms = supplyOf(state);
  const review = reviewOf(shop.stock, market.asked, terms);
  market.asked = [0, ...market.asked].slice(0, PRICING.days + 1);
  if (shop.manual || !review || review.aim === shop.price) return;
  const from = shop.price;
  const { step } = PRICING;
  const to = from + Math.max(-step, Math.min(step, review.aim - from));
  const stock = !shop.stock
    ? 'The shelves are empty'
    : `${shop.stock} ${shop.stock === 1 ? 'basket' : 'baskets'} left, ${review.cover.toFixed(1)} days of stock`;
  const reason =
    review.cover < terms.scarce
      ? 'that is scarce'
      : review.cover > PRICING.plenty
        ? 'that is plenty'
        : 'back towards the usual price';
  const why = `${stock}, with ${review.wanted} asked for in ${PRICING.days} days: ${reason}.`;
  shop.price = to;
  market.changes = [{ minute: state.minute, from, to, why }, ...market.changes].slice(0, 7);
  tell({
    kind: 'money',
    text: `Green Basket ${to > from ? 'raised' : 'lowered'} the price of a basket from ${rupees(from)} to ${rupees(to)}. ${why}`,
    who: SHOP.owner,
    place: 'grocery',
  });
}
