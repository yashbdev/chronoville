/**
 * Money moving between accounts. Every movement goes through `transfer`, in whole
 * rupees, from one account to another, and gets a number that is never used twice.
 */
import { personById, type PersonId } from '../../data/people';
import type { CityState } from './engine';

/** Residents pay from their savings. The supplier is outside the city. */
export type Account = PersonId | 'shop' | 'supplier' | 'bank' | 'trust' | 'city';

export type Tx = {
  /** The timeline it happened in and its number there, such as A-00042. */
  id: string;
  kind: 'sale' | 'restock' | 'loan' | 'repayment' | 'rent' | 'home' | 'tax';
  from: Account;
  to: Account;
  amount: number;
  /** Baskets sold or bought, the price of each at that moment and what each cost the shop. */
  units?: number;
  price?: number;
  cost?: number;
  /** The loan being repaid, and which of its installments this is. */
  loan?: string;
  part?: number;
  /** The flat rented or bought. */
  flat?: string;
  /** The day's pay that a tax was taken from. */
  gross?: number;
};

/** The part of the economy a save has lived with since a certain minute. */
export type Era = 'shop' | 'bank' | 'homes' | 'prices' | 'life' | 'phone';
export const ERAS: ReadonlyArray<Era> = ['shop', 'bank', 'homes', 'prices', 'life', 'phone'];
export type Since = Partial<Record<Era, number>>;
/** The timeline that numbers transactions from `at` onwards. */
export type Line = { id: string; at: number };

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

const ACCOUNTS: Partial<Record<Account, string>> = {
  shop: 'Green Basket',
  supplier: 'Wholesale supplier',
  bank: 'City Bank',
  trust: 'Housing trust',
  city: 'City treasury',
};
export const accountName = (id: Account) => ACCOUNTS[id] ?? personById(id as PersonId).name;

const agent = (state: CityState, id: Account) => state.agents.find((a) => a.id === id)!;

export function balanceOf(state: CityState, id: Account) {
  if (id === 'supplier') return Infinity;
  if (id === 'shop') return state.shop?.cash ?? 0;
  if (id === 'bank') return state.bank?.cash ?? 0;
  if (id === 'trust') return state.homes?.trust ?? 0;
  if (id === 'city') return state.city?.cash ?? 0;
  return agent(state, id).savings;
}

function add(state: CityState, id: Account, amount: number) {
  if (id === 'supplier') return;
  if (id === 'shop') state.shop!.cash += amount;
  else if (id === 'bank') state.bank!.cash += amount;
  else if (id === 'trust') state.homes!.trust += amount;
  else if (id === 'city') state.city!.cash += amount;
  else agent(state, id).savings += amount;
}

/**
 * Moves money once, or not at all: null when the payer does not have it. A tax is held back from
 * pay that has just come in, so an overdrawn account does not stop it.
 */
export function transfer(state: CityState, tx: Omit<Tx, 'id'>): Tx | null {
  const { from, to, amount, kind } = tx;
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  if (kind !== 'tax' && balanceOf(state, from) < amount) return null;
  add(state, from, -amount);
  add(state, to, amount);
  const n = (state.txs = (state.txs ?? 0) + 1);
  const line = state.lines?.filter((l) => l.at <= n).at(-1)?.id ?? 'A';
  return { id: `${line}-${String(n).padStart(5, '0')}`, ...tx };
}
