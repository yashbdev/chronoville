/** Right-hand glass: the selected resident, and the live feed of what is happening. */
import { ChevronDown, Crosshair, Footprints, MapPin, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { RESIDENTS, numberOf, personById, type PersonId } from '../../data/people';
import { clock, dayOf, time12 } from '../sim/calendar';
import {
  agentOf,
  homeOf,
  kindOf,
  occupationOf,
  statusOf,
  type Agent,
  type CityEvent,
} from '../sim/engine';
import { placeById } from '../sim/places';
import type { Simulation } from '../sim/simulation';
import type { Pick } from '../city/scene';
import type { AiService } from '../ai/service';
import { Mind, SourceTag } from './AiParts';
import { RelationshipsTab, type Opened } from './Social';
import { tieOf } from '../sim/social';
import Face from './Face';
import { debtOf } from '../sim/bank';
import { rupees } from '../sim/money';
import { MODELS, builtAt, hasFlats, placeName } from '../sim/growth';
import { flatName, flatOf } from '../sim/homes';
import { paySlip, untaxedPay } from '../sim/policies';
import { BankCounter } from './Bank';
import { HomeAccounts } from './Homes';
import { ShopBooks } from './Shop';
import { Career, Hiring } from './Jobs';
import Glass from './Glass';
import { rupeesShort, useSim } from './useSim';

/** Such as Lantern Row 1, Flat 1, rented. */
const homeText = (sim: Simulation, id: PersonId) => {
  const flat = flatOf(sim.state, id);
  if (!flat) return placeName(sim.state, homeOf(sim.state, id));
  return `${flatName(flat)}, ${flat.owner === id ? 'owned' : `${rupees(flat.rent)} rent`}`;
};

/** Gross pay, tax and what was left of it, on the latest payday. */
const payText = (sim: Simulation, a: Agent) => {
  const { slip } = a;
  if (slip)
    return `${rupees(slip.gross)} gross, ${rupees(slip.tax)} tax, ${rupees(slip.gross - slip.tax)} take-home`;
  const pay = untaxedPay(sim.state, a, sim.events);
  return pay ? `${rupees(pay)}, no tax` : 'None yet at this pay';
};
const nextText = (sim: Simulation, id: PersonId) => {
  const { gross, tax, net } = paySlip(sim.state, agentOf(sim.state, id)).next;
  return `${rupees(gross)} gross, ${rupees(tax)} tax, ${rupees(net)} take-home`;
};

type ProfileProps = {
  sim: Simulation;
  picked: Pick;
  following: boolean;
  onFollow: (on: boolean) => void;
  onPick: (p: Pick) => void;
  ai: AiService;
  onChat: (id: PersonId) => void;
  onConversation: (o: Opened) => void;
  onNetwork: () => void;
};

const Meter = ({ label, value, tone }: { label: string; value: number; tone: string }) => (
  <div className="cs-meter">
    <span>
      {label} <b>{Math.round(value)}</b>
    </span>
    <span className="cs-bar">
      <span style={{ width: `${value}%`, background: tone }} />
    </span>
  </div>
);

function Resident({
  sim,
  id,
  selected,
  following,
  onFollow,
  onPick,
  ai,
  onChat,
  onConversation,
  onNetwork,
}: ProfileProps & { id: PersonId; selected: boolean }) {
  const [more, setMore] = useState(false);
  const [tab, setTab] = useState<'about' | 'relationships'>('about');
  const r = personById(id);
  const a = agentOf(sim.state, id);
  const number = String(numberOf(id) + 1).padStart(3, '0');
  return (
    <>
      <div className="cs-card">
        <Face id={id} large />
        <div className="cs-card__text">
          <h2>{r.name}</h2>
          <p className="cs-job">{occupationOf(a)}</p>
          <p className="cs-status">
            <i aria-hidden="true" />
            {statusOf(sim.state, a)}
          </p>
          <button
            type="button"
            className={`cs-btn cs-follow${following ? ' is-on' : ''}`}
            aria-pressed={following}
            onClick={() => {
              if (!selected) onPick({ kind: 'resident', id });
              onFollow(!following);
            }}
          >
            <Footprints aria-hidden="true" /> {following ? 'Stop following' : 'Follow'}
          </button>
        </div>
        {selected && (
          <button
            type="button"
            className="cs-icon cs-card__close"
            onClick={() => onPick(null)}
            aria-label="Clear selection"
          >
            <X aria-hidden="true" />
          </button>
        )}
      </div>
      {selected && (
        <>
          <p className="cs-doing">{a.path ? `On the way: ${a.activity}` : a.activity}</p>
          <div className="cs-meters">
            <Meter label="Happiness" value={a.happiness} tone="#f0569f" />
            <Meter label="Energy" value={a.energy} tone="#00b8d4" />
          </div>
          <Career
            sim={sim}
            ai={ai}
            id={id}
            onEmployer={() => onPick({ kind: 'place', id: 'northstar' })}
          />
          <Mind sim={sim} ai={ai} id={id} more={more} onChat={onChat} />
        </>
      )}
      <button
        type="button"
        className="cs-btn cs-btn--quiet"
        aria-expanded={selected && more}
        onClick={() => {
          if (!selected) onPick({ kind: 'resident', id });
          setMore((v) => !selected || !v);
        }}
      >
        {!selected ? 'Show in city' : more ? 'Fewer details' : 'Expand details'}
        {selected && <ChevronDown aria-hidden="true" className={more ? 'is-up' : ''} />}
      </button>
      {selected && more && (
        <div className="cs-more">
          <div className="cs-tabs" role="tablist" aria-label={`${r.name} details`}>
            {(['about', 'relationships'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
              >
                {t === 'about' ? 'About' : 'Relationships'}
              </button>
            ))}
          </div>
          {tab === 'relationships' && (
            <RelationshipsTab sim={sim} id={id} onOpen={onConversation} onNetwork={onNetwork} />
          )}
          <div hidden={tab !== 'about'}>
            <dl className="cs-facts">
              {(
                [
                  ['Resident ID', `CV-${number}`],
                  ['Age', r.age],
                  ['Personality', r.personality],
                  ['Goal', r.goal],
                  ['Location', placeName(sim.state, a.place)],
                  ['Monthly income', rupeesShort(a.income)],
                  ['Last payday', payText(sim, a)],
                  ['Next payday', nextText(sim, id)],
                  ['Savings', rupeesShort(a.savings)],
                  ['Owes the bank', rupees(debtOf(sim.state, id))],
                  ['Home', homeText(sim, id)],
                  ['Employed', a.employed ? 'Yes' : 'No'],
                  ['Education access', a.education ? 'Yes' : 'No'],
                  ['Healthcare access', a.healthcare ? 'Yes' : 'No'],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <h3>Relationships</h3>
            <ul className="cs-bonds">
              {r.relationships.map(([other, kind]) => (
                <li key={other}>
                  <button type="button" onClick={() => onPick({ kind: 'resident', id: other })}>
                    <Face id={other} />
                    <span>
                      <b>{personById(other).name}</b>
                      <small>{kind}</small>
                    </span>
                    <span className="cs-mini">
                      <span className="sr-only">Closeness </span>
                      {Math.round(tieOf(sim.state, id, other).friendship)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <h3>Daily routine</h3>
            <ol className="cs-list">
              {r.routine.map(([time, what], slot) => (
                <li key={time}>
                  <time>{time12(time)}</time> {a.changes[slot]?.text ?? what}
                </li>
              ))}
            </ol>
            <h3>Memories</h3>
            <ol className="cs-list">
              {a.memories.map((m) => (
                <li key={m.id}>
                  <time>
                    Day {dayOf(m.minute)}, {clock(m.minute)}
                  </time>{' '}
                  <span className="cs-kind">
                    {m.category}
                    {m.importance >= 4 && ' ★'} · {m.emotion}
                  </span>{' '}
                  {m.text}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </>
  );
}

export function ProfilePanel({
  open,
  onToggle,
  ...props
}: ProfileProps & { open: boolean; onToggle: () => void }) {
  const { sim, picked, onPick } = props;
  useSim(sim);
  // With nothing selected, the card keeps showing whoever was looked at last.
  const [last, setLast] = useState<PersonId>(RESIDENTS[0].id);
  if (picked?.kind === 'resident' && picked.id !== last) setLast(picked.id);
  const place = picked?.kind === 'place' ? placeById(picked.id) : null;
  const own = place && builtAt(sim.state, place.id);
  const here = place ? sim.state.agents.filter((a) => a.place === place.id && !a.path) : [];
  // They may not have moved in yet, at the time being shown.
  const known = sim.state.agents.some((a) => a.id === last) ? last : RESIDENTS[0].id;
  const shown = picked?.kind === 'resident' ? picked.id : known;
  return (
    <Glass as="aside" className="cs-side cs-profile" aria-label="Profile" data-open={open}>
      <button
        type="button"
        className="cs-side__top"
        aria-expanded={open}
        aria-label={`${open ? 'Collapse' : 'Expand'} profile`}
        onClick={onToggle}
      >
        {!open && <span>{place ? placeName(sim.state, place.id) : personById(shown).name}</span>}
        <ChevronDown aria-hidden="true" className={open ? 'is-up' : ''} />
      </button>
      {open && (
        <div className="cs-scroll">
          {!place && (
            <Resident key={shown} {...props} id={shown} selected={picked?.kind === 'resident'} />
          )}
          {place && (
            <>
              <div className="cs-who">
                <span className="cs-pin">
                  <MapPin aria-hidden="true" />
                </span>
                <div>
                  <h2>{placeName(sim.state, place.id)}</h2>
                  <p>{kindOf(sim.state, place.id)}</p>
                </div>
                <button
                  type="button"
                  className="cs-icon"
                  onClick={() => onPick(null)}
                  aria-label="Clear selection"
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <p className="cs-doing">
                {sim.state.homes && hasFlats(sim.state, place.id)
                  ? 'Three flats, rented or owned.'
                  : own
                    ? MODELS[own.model].about
                    : place.about}
              </p>
              {place.id === 'northstar' && !own && <Hiring sim={sim} ai={props.ai} />}
              {place.id === 'grocery' && <ShopBooks sim={sim} />}
              {place.id === 'office' && <BankCounter sim={sim} />}
              {hasFlats(sim.state, place.id) && (
                <HomeAccounts key={place.id} sim={sim} place={place.id} />
              )}
              <p className="cs-quiet">{here.length ? 'Here now' : 'Nobody is here right now.'}</p>
              <ul className="cs-faces">
                {here.map(({ id }) => (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onPick({ kind: 'resident', id })}
                      aria-label={`Select ${personById(id).name}`}
                    >
                      <Face id={id} />
                      <span>{personById(id).name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </Glass>
  );
}

const PAGE = 60;

export function EventFeed({
  sim,
  onLocate,
  open,
  onToggle,
}: {
  sim: Simulation;
  onLocate: (e: CityEvent) => void;
  open: boolean;
  onToggle: () => void;
}) {
  useSim(sim);
  const [size, setSize] = useState(PAGE);
  const [seen, setSeen] = useState(sim.state.told);
  const list = useRef<HTMLOListElement>(null);
  const total = sim.state.told;
  // Rewinding lowers the total; anything after that moment is unread again.
  const unread = open ? 0 : Math.max(0, total - Math.min(seen, total));
  // A tax is told once a day, for everyone; each person's part of it is in the treasury's ledger.
  const events = sim.timeline.log
    .slice(Math.max(0, total - size), total)
    .filter((e) => e.tx?.kind !== 'tax')
    .reverse();

  // Stay at the newest event unless the reader has scrolled down into the past.
  useEffect(() => {
    const el = list.current;
    if (el && el.scrollTop < 60) el.scrollTop = 0;
  }, [total]);

  return (
    <Glass as="section" className="cs-side cs-feed" aria-label="Live events" data-open={open}>
      <button
        type="button"
        className="cs-side__top"
        aria-expanded={open}
        onClick={() => {
          setSeen(total);
          onToggle();
        }}
      >
        <span>
          <i className="cs-live" aria-hidden="true" />
          Live Feed
          {unread > 0 && (
            <em className="cs-unread">
              {unread > 99 ? '99+' : unread}
              <span className="sr-only"> unread</span>
            </em>
          )}
        </span>
        <ChevronDown aria-hidden="true" className={open ? 'is-up' : ''} />
      </button>
      {open && (
        <ol className="cs-scroll cs-events" ref={list}>
          {events.map((e, i) => (
            <li key={total - i} data-kind={e.kind}>
              <button type="button" onClick={() => onLocate(e)} disabled={!e.who && !e.place}>
                {e.who ? (
                  <Face id={e.who} />
                ) : (
                  <span className="cs-pin">
                    <Crosshair aria-hidden="true" />
                  </span>
                )}
                <span>
                  <time>
                    {dayOf(e.minute) === dayOf(sim.state.minute)
                      ? clock(e.minute)
                      : `Day ${dayOf(e.minute)}, ${clock(e.minute)}`}
                  </time>
                  {' — '}
                  {e.source && <SourceTag source={e.source} />} {e.text}
                </span>
              </button>
            </li>
          ))}
          {!events.length && <li className="cs-empty">The day is just beginning. Press play.</li>}
          {total > size && (
            <li>
              <button type="button" className="cs-older" onClick={() => setSize((n) => n + PAGE)}>
                Show earlier events
              </button>
            </li>
          )}
        </ol>
      )}
    </Glass>
  );
}
