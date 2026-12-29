/** Chronoville City Bank: a fictional bank that lends to residents at flat interest. */
import { personById, type PersonId } from '../../data/people';
import { DAY, dayOf, minuteOfDay } from './calendar';
import type { CityState, Tell } from './engine';
import { rupees, transfer } from './money';
import { remember } from './memory';

export const BANK = {
  opening: 500_000,
  /** Flat interest on the amount borrowed, in percent, whatever the pace of repayment. */
  rate: 5,
  installments: 5,
  /** Days from one repayment to the next, and the time of day they are collected. */
  every: 7,
  hour: 10 * 60,
  least: 1000,
  most: 100_000,
} as const;
export const LOAN_SIZES = [5000, 10_000, 25_000, 50_000, 100_000] as const;

export type Installment = {
  due: number;
  amount: number;
  /** When it was paid, and the number of that one transaction. */
  paid: number | null;
  tx: string | null;
  /** It could not be collected on its day. */
  missed: boolean;
};
export type LoanTerms = {
  principal: number;
  interest: number;
  total: number;
  parts: Installment[];
};
/** The loan carries the number of the transfer that paid it out. */
export type Loan = LoanTerms & { id: string; who: PersonId; taken: number };
export type Bank = { opened: number; cash: number; loans: Loan[] };

export const openBank = (minute: number): Bank => ({
  opened: minute,
  cash: BANK.opening,
  loans: [],
});

/** Everything a borrower is told before accepting, worked out in whole rupees. */
export function loanTerms(minute: number, principal: number): LoanTerms {
  const interest = Math.round((principal * BANK.rate) / 100);
  const total = principal + interest;
  const each = Math.floor(total / BANK.installments);
  const midnight = (dayOf(minute) - 1) * DAY;
  return {
    principal,
    interest,
    total,
    parts: Array.from({ length: BANK.installments }, (_, i) => ({
      due: midnight + (i + 1) * BANK.every * DAY + BANK.hour,
      // The last one takes up whatever does not divide evenly.
      amount: i < BANK.installments - 1 ? each : total - each * (BANK.installments - 1),
      paid: null,
      tx: null,
      missed: false,
    })),
  };
}

export const repaidOf = (loan: Loan) =>
  loan.parts.reduce((sum, p) => sum + (p.paid === null ? 0 : p.amount), 0);
export const owedOn = (loan: Loan) => loan.total - repaidOf(loan);
/** What someone still owes the bank, interest included. */
export const debtOf = (state: CityState, who: PersonId) =>
  (state.bank?.loans ?? []).reduce((sum, l) => sum + (l.who === who ? owedOn(l) : 0), 0);

export function loanRefusal(state: CityState, who: PersonId, principal: number) {
  const { bank } = state;
  if (!bank) return 'The bank has not opened yet.';
  if (!Number.isSafeInteger(principal) || principal < BANK.least || principal > BANK.most)
    return `The bank lends from ${rupees(BANK.least)} to ${rupees(BANK.most)}.`;
  const { name } = personById(who);
  const debt = debtOf(state, who);
  if (debt > 0) return `${name} still owes ${rupees(debt)}. One loan at a time.`;
  if (principal > bank.cash)
    return `The bank has ${rupees(bank.cash)} left to lend. Nothing was paid out.`;
  return null;
}

/** Pays out a loan. It is debt: neither salary nor anyone's profit. */
export function lend(state: CityState, who: PersonId, principal: number, tell: Tell) {
  const terms = loanTerms(state.minute, principal);
  const tx = transfer(state, { kind: 'loan', from: 'bank', to: who, amount: principal });
  if (!tx) return;
  state.bank!.loans.push({ id: tx.id, who, taken: state.minute, ...terms });
  const a = state.agents.find((x) => x.id === who)!;
  const text = `borrowed ${rupees(principal)} from the City Bank, to repay ${rupees(terms.total)}`;
  remember(
    a,
    state.minute,
    `I ${text} in ${BANK.installments} installments.`,
    { category: 'finance', importance: 4, emotion: 'hopeful', source: state.told },
    state.seq++
  );
  tell({ kind: 'milestone', text: `${personById(who).name} ${text}.`, who, place: 'office', tx });
}

/** Once a day, collects what has fallen due. Whatever cannot be paid is asked for again the next day. */
export function collectLoans(state: CityState, tell: Tell) {
  if (!state.bank || minuteOfDay(state.minute) !== BANK.hour) return;
  for (const loan of state.bank.loans) {
    const { who, parts } = loan;
    const { name } = personById(who);
    for (const [i, part] of parts.entries()) {
      if (part.paid !== null) continue;
      if (part.due > state.minute) break;
      const nth = `${i + 1} of ${parts.length}`;
      const tx = transfer(state, {
        kind: 'repayment',
        from: who,
        to: 'bank',
        amount: part.amount,
        loan: loan.id,
        part: i + 1,
      });
      if (!tx) {
        // Told once. Later parts are never smaller, so none is paid ahead of it.
        if (!part.missed) {
          part.missed = true;
          remember(
            state.agents.find((x) => x.id === who)!,
            state.minute,
            `I missed a loan payment of ${rupees(part.amount)}.`,
            { category: 'finance', importance: 4, emotion: 'worried', source: state.told },
            state.seq++
          );
          tell({
            kind: 'milestone',
            text: `${name} missed loan payment ${nth}: ${rupees(part.amount)} was due.`,
            who,
            place: 'office',
          });
        }
        continue;
      }
      part.paid = state.minute;
      part.tx = tx.id;
      const done = owedOn(loan) === 0;
      tell({
        kind: done ? 'milestone' : 'money',
        text: `${name} repaid ${rupees(part.amount)} to the City Bank (${nth}${part.missed ? ', late' : ''}).${done ? ' The loan is paid off.' : ''}`,
        who,
        place: 'office',
        tx,
      });
    }
  }
}
