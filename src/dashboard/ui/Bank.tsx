import { FastForward, HandCoins } from 'lucide-react';
import { useState } from 'react';
import { personById, type PersonId } from '../../data/people';
import {
  BANK,
  LOAN_SIZES,
  loanTerms,
  owedOn,
  repaidOf,
  type Bank,
  type Installment,
  type Loan,
} from '../sim/bank';
import { dayAndTime } from '../sim/calendar';
import { rupees } from '../sim/money';
import type { Simulation } from '../sim/simulation';
import { Facts, NotYet, Result, Transactions } from './Money';
import { useDeals } from './useDeals';

/** The dates and amounts of a loan. An offer has no statuses yet. */
function Schedule({ parts, offer }: { parts: Installment[]; offer?: boolean }) {
  const status = (p: Installment) => {
    if (p.paid !== null) return p.missed ? `Paid late, ${dayAndTime(p.paid)}` : 'Paid';
    return p.missed ? 'Missed, still owed' : 'To come';
  };
  return (
    <ol className="cs-schedule">
      {parts.map((p, i) => (
        <li key={p.due} data-missed={p.missed && p.paid === null}>
          <span>
            {i + 1}. {dayAndTime(p.due)}
          </span>
          <b>{rupees(p.amount)}</b>
          {!offer && (
            <small>
              {status(p)}
              {p.tx && ` · ${p.tx}`}
            </small>
          )}
        </li>
      ))}
    </ol>
  );
}

function LoanCard({ loan }: { loan: Loan }) {
  const owed = owedOn(loan);
  return (
    <div className="cs-offer cs-loan">
      <h3>
        {personById(loan.who).name}, loan {loan.id}
      </h3>
      <Facts
        rows={[
          ['Borrowed', `${rupees(loan.principal)}, ${dayAndTime(loan.taken)}`],
          ['Interest', rupees(loan.interest)],
          ['Repaid', `${rupees(repaidOf(loan))} of ${rupees(loan.total)}`],
          ['Still owed', <b key="owed">{owed ? rupees(owed) : 'Nothing, paid off'}</b>],
          ['Missed payments', loan.parts.filter((p) => p.missed).length],
        ]}
      />
      <Schedule parts={loan.parts} />
    </div>
  );
}

/** Repayments made or missed so far, to notice the next one. */
const settled = (bank: Bank) =>
  bank.loans.flatMap((l) => l.parts).reduce((n, p) => n + +(p.paid !== null) + +p.missed, 0);

/** Shown on Civic Offices, where the bank has its counter. */
export function BankCounter({ sim }: { sim: Simulation }) {
  const { deal, message, past } = useDeals(sim);
  const [who, setWho] = useState<PersonId>('aarav');
  const [principal, setPrincipal] = useState<number>(10_000);
  const { bank, minute } = sim.state;
  if (!bank) return <NotYet what="Chronoville City Bank has not opened its counter yet." />;
  const terms = loanTerms(minute, principal);
  const { name } = personById(who);
  const running = bank.loans.filter((l) => owedOn(l) > 0).length;
  return (
    <section className="cs-books" aria-label="City Bank">
      <div className="cs-offer">
        <h3>Chronoville City Bank</h3>
        <Facts
          rows={[
            ['Opened with', rupees(BANK.opening)],
            ['Cash now', <b key="cash">{rupees(bank.cash)}</b>],
            ['Owed to it', rupees(bank.loans.reduce((n, l) => n + owedOn(l), 0))],
            ['Loans', `${running} running, ${bank.loans.length - running} paid off`],
          ]}
        />
        <p className="cs-quiet">A fictional bank with its counter at Civic Offices.</p>
      </div>
      <div className="cs-offer cs-terms">
        <h3>Loan offer</h3>
        <div className="cs-row">
          <label>
            Borrower
            <select value={who} onChange={(e) => setWho(e.target.value as PersonId)}>
              {sim.state.agents.map(({ id }) => (
                <option key={id} value={id}>
                  {personById(id).name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Amount
            <select value={principal} onChange={(e) => setPrincipal(Number(e.target.value))}>
              {LOAN_SIZES.map((n) => (
                <option key={n} value={n}>
                  {rupees(n)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Facts
          rows={[
            ['Principal', rupees(terms.principal)],
            ['Interest', `${rupees(terms.interest)} (${BANK.rate}% flat)`],
            ['Total due', <b key="total">{rupees(terms.total)}</b>],
            ['Repayments', `${BANK.installments}, one every ${BANK.every} days`],
          ]}
        />
        <Schedule parts={terms.parts} offer />
        {past && (
          <p className="cs-quiet">You are viewing the past: you will be offered a branch first.</p>
        )}
        <button
          type="button"
          className="cs-btn"
          onClick={() =>
            deal(
              { type: 'loan', who, principal },
              `${name} accepted: ${rupees(principal)} moved from the bank to ${name}’s savings.`
            )
          }
        >
          <HandCoins aria-hidden="true" /> Accept for {name}
        </button>
        <Result message={message} />
      </div>
      {running > 0 && (
        <button
          type="button"
          className="cs-btn"
          disabled={past}
          onClick={() => {
            const before = settled(bank);
            sim.skipUntil((s) => settled(s.bank!) > before);
          }}
        >
          <FastForward aria-hidden="true" />
          {past ? 'Return to the latest moment to skip' : 'Skip to the next repayment'}
        </button>
      )}
      {[...bank.loans].reverse().map((loan) => (
        <LoanCard key={loan.id} loan={loan} />
      ))}
      <Transactions
        sim={sim}
        title="Paid out and repaid"
        fits={(tx) => tx.from === 'bank' || tx.to === 'bank'}
        empty="No loans so far."
      />
    </section>
  );
}
