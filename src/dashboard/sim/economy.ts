/** Opens the city's books, keeps them day by day, and carries out what a visitor arranges. */
import { personById, type PersonId } from '../../data/people';
import { collectLoans, lend, loanRefusal, openBank } from './bank';
import type { CityState, Tell } from './engine';
import {
  buyFlat,
  collectRents,
  flatById,
  homeRefusal,
  openHomes,
  rentFlat,
  type HomeDeal,
} from './homes';
import { grow, growthRefusal, type GrowthDeal } from './growth';
import type { Era } from './money';
import { endScenario, policyRefusal, setPolicy, type PolicyDeal } from './policies';
import { openMarket, reviewPrice } from './pricing';
import { openShop, restock, restockRefusal } from './shop';

/** Something arranged by the visitor. Recorded as a command and replayed like any other. */
export type Deal =
  | { type: 'restock'; units: number }
  | { type: 'loan'; who: PersonId; principal: number }
  | HomeDeal
  | PolicyDeal
  | GrowthDeal;

/** Each part begins at its own minute, so days an older save has already lived stay as they were. */
export function openBooks(state: CityState) {
  const due = (era: Era) => state.minute >= (state.since?.[era] ?? Infinity);
  if (!state.shop && due('shop')) state.shop = openShop(state.minute);
  if (state.shop && !state.shop.market && due('prices')) state.shop.market = openMarket();
  if (!state.bank && due('bank')) state.bank = openBank(state.minute);
  if (!state.homes && due('homes')) state.homes = openHomes(state.minute);
}

/** What the clock brings by itself, once a minute. */
export function runEconomy(state: CityState, tell: Tell) {
  reviewPrice(state, tell);
  collectRents(state, tell);
  collectLoans(state, tell);
  endScenario(state, tell);
}

const name = (id: PersonId) => personById(id).name;

/** Why something cannot be arranged now, in words for the visitor, or null if it can. */
export function refusal(state: CityState, deal: Deal): string | null {
  switch (deal.type) {
    case 'restock':
      return restockRefusal(state, deal.units);
    case 'loan':
      return loanRefusal(state, deal.who, deal.principal);
    case 'rent':
    case 'buy':
      return homeRefusal(state, deal);
    case 'construct':
    case 'arrive':
      return growthRefusal(state, deal);
    default:
      return policyRefusal(state, deal);
  }
}

export function carryOut(state: CityState, deal: Deal, tell: Tell) {
  if (refusal(state, deal)) return;
  switch (deal.type) {
    case 'restock':
      return restock(state, deal.units, tell);
    case 'loan':
      return lend(state, deal.who, deal.principal, tell);
    case 'rent':
      return rentFlat(state, deal.who, flatById(state, deal.flat)!, tell);
    case 'buy':
      return buyFlat(state, deal.who, flatById(state, deal.flat)!, tell);
    case 'construct':
    case 'arrive':
      return grow(state, deal, tell);
    default:
      return setPolicy(state, deal, tell, name);
  }
}
