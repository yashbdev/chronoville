/** What the shop, the bank and the homes share: facts, deals and numbered transactions. */
import { useState, type ReactNode } from 'react';
import { dayAndTime } from '../sim/calendar';
import { flatById, flatName, type FlatId } from '../sim/homes';
import { accountName, rupees, type Tx } from '../sim/money';
import type { Simulation } from '../sim/simulation';
import type { Message } from './useDeals';

/** How the last arrangement went. */
export const Result = ({ message }: { message: Message }) =>
  message && (
    <p className="cs-result" role="status" data-ok={message.ok}>
      {message.text}
    </p>
  );

export const Facts = ({ rows }: { rows: ReadonlyArray<readonly [string, ReactNode]> }) => (
  <dl>
    {rows.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

export const NotYet = ({ what }: { what: string }) => (
  <p className="cs-quiet">
    {what} In this save they begin at the latest moment you have lived, so earlier days keep the
    money they had.
  </p>
);

/** Receipts and payments with their numbers, as they were at the time. */
export function Transactions({
  sim,
  title,
  fits,
  empty,
}: {
  sim: Simulation;
  title: string;
  fits: (tx: Tx) => boolean;
  empty: string;
}) {
  const [size, setSize] = useState(4);
  const list = sim.ledger(fits, size + 1);
  return (
    <>
      <h3>{title}</h3>
      {!list.length && <p className="cs-quiet">{empty}</p>}
      <ul className="cs-receipts">
        {list.slice(0, size).map((tx) => (
          <li key={tx.id}>
            <span>
              <b>{rupees(tx.amount)}</b> {accountName(tx.from)} → {accountName(tx.to)}
            </span>
            <small>
              {tx.id} · {dayAndTime(tx.minute)}
              {tx.kind === 'sale' && ` · price ${rupees(tx.price!)}, cost ${rupees(tx.cost!)}`}
              {tx.kind === 'repayment' && ` · installment ${tx.part} of loan ${tx.loan}`}
              {tx.kind === 'home' &&
                ` · sale of ${flatName(flatById(sim.state, tx.flat as FlatId)!)}`}
              {tx.kind === 'tax' && ` · from ${rupees(tx.gross!)} gross pay`}
              {tx.kind === 'restock' && ` · ${tx.units} baskets at ${rupees(tx.cost!)}`}
            </small>
          </li>
        ))}
      </ul>
      {list.length > size && (
        <button type="button" className="cs-btn cs-btn--quiet" onClick={() => setSize(size + 12)}>
          Show earlier
        </button>
      )}
    </>
  );
}
