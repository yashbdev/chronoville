import { FastForward, House, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { personById, type PersonId } from '../../data/people';
import { dayAndTime } from '../sim/calendar';
import { agentOf } from '../sim/engine';
import { RENT, flatName, type Flat } from '../sim/homes';
import type { PlaceId } from '../sim/places';
import { accountName, rupees } from '../sim/money';
import type { Simulation } from '../sim/simulation';
import Face from './Face';
import { Facts, NotYet, Result, Transactions } from './Money';
import { useDeals } from './useDeals';

function FlatCard({ sim, flat }: { sim: Simulation; flat: Flat }) {
  const { deal, message, past } = useDeals(sim);
  const [mover, setMover] = useState<PersonId>('aarav');
  const { occupant, owner } = flat;
  const who = occupant ?? mover;
  const { name } = personById(who);
  const buy = () =>
    deal(
      { type: 'buy', who, flat: flat.id },
      `${name} bought it for ${rupees(flat.price)}. No more rent to pay.`
    );
  return (
    <li className="cs-offer cs-flat-card">
      <h3>{flatName(flat)}</h3>
      {occupant ? (
        <p className="cs-offer__who">
          <Face id={occupant} />
          <b>{name}</b> {owner === occupant ? 'owns and lives here' : 'rents this flat'}
        </p>
      ) : (
        <p className="cs-offer__who">
          <b>Empty</b>
        </p>
      )}
      <Facts
        rows={[
          ['Owner', accountName(owner)],
          ['Rent', owner === occupant ? 'None, owner lives here' : `${rupees(flat.rent)} a month`],
          [
            'Next due',
            flat.due === null ? '—' : flat.late ? <b key="late">Overdue</b> : dayAndTime(flat.due),
          ],
          ['Sale price', rupees(flat.price)],
          ...(occupant
            ? ([[`${name} has`, rupees(agentOf(sim.state, occupant).savings)]] as const)
            : []),
        ]}
      />
      {!occupant && (
        <label>
          Who moves in
          <select value={mover} onChange={(e) => setMover(e.target.value as PersonId)}>
            {sim.state.agents.map(({ id, savings }) => (
              <option key={id} value={id}>
                {personById(id).name}, {rupees(savings)}
              </option>
            ))}
          </select>
        </label>
      )}
      {owner !== occupant && (
        <div className="cs-row">
          {!occupant && (
            <button
              type="button"
              aria-label={`Rent to ${name}: ${flatName(flat)}`}
              className="cs-btn"
              onClick={() =>
                deal(
                  { type: 'rent', who, flat: flat.id },
                  `${name} lives here now. The first month is settled.`
                )
              }
            >
              <KeyRound aria-hidden="true" /> Rent to {name}
            </button>
          )}
          <button
            type="button"
            className="cs-btn"
            aria-label={`Buy for ${name}: ${flatName(flat)}`}
            onClick={buy}
          >
            <House aria-hidden="true" /> Buy for {name}
          </button>
        </div>
      )}
      {past && owner !== occupant && (
        <p className="cs-quiet">You are viewing the past: you will be offered a branch first.</p>
      )}
      <Result message={message} />
    </li>
  );
}

/** Shown on each house of Lantern Row. */
export function HomeAccounts({ sim, place }: { sim: Simulation; place: PlaceId }) {
  const { homes } = sim.state;
  if (!homes) return <NotYet what="Lantern Row does not keep rent accounts yet." />;
  const flats = homes.flats.filter((f) => f.place === place);
  const ids = new Set<string | undefined>(flats.map((f) => f.id));
  const settled = (all: Flat[]) =>
    all.reduce((n, f) => n + (ids.has(f.id) ? (f.due ?? 0) + +f.late : 0), 0);
  const past = !sim.atPresent;
  return (
    <section className="cs-books" aria-label="Homes and rent">
      <ul className="cs-flats">
        {flats.map((flat) => (
          <FlatCard key={flat.id} sim={sim} flat={flat} />
        ))}
      </ul>
      {flats.some((f) => f.due !== null) && (
        <button
          type="button"
          className="cs-btn"
          disabled={past}
          onClick={() => {
            const before = settled(homes.flats);
            sim.skipUntil((s) => settled(s.homes!.flats) !== before);
          }}
        >
          <FastForward aria-hidden="true" />
          {past ? 'Return to the latest moment to skip' : 'Skip to the next rent day'}
        </button>
      )}
      <p className="cs-quiet">
        Rent covers {RENT.days} days and is paid ahead. Daily living costs no longer include it.
        Days already paid for are not refunded after moving or buying.
      </p>
      <Transactions
        sim={sim}
        title="Rent and sales here"
        fits={(tx) => ids.has(tx.flat)}
        empty="No rent has fallen due here yet."
      />
    </section>
  );
}
