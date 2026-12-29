/** Part of the Build panel: a building of the visitor's own, and people who would like to move in. */
import { BookOpen, HousePlus, Stethoscope, UserPlus, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import type { NewcomerId } from '../../data/people';
import { clock, dayAndTime, shortDate } from '../sim/calendar';
import { BUILD_MINUTES } from '../sim/engine';
import {
  MODELS,
  MODEL_IDS,
  PLOTS,
  applicants,
  emptyFlats,
  growthOf,
  nameRefusal,
  placeName,
  plotName,
  tidyName,
  vacantPlots,
  type Model,
} from '../sim/growth';
import { flatName, type FlatId } from '../sim/homes';
import { rupees } from '../sim/money';
import type { PlaceId } from '../sim/places';
import type { Simulation } from '../sim/simulation';
import type { Pick } from '../city/scene';
import Face from './Face';
import { Facts, NotYet, Result } from './Money';
import { useDeals } from './useDeals';

const ICONS: Record<Model, LucideIcon> = {
  residence: HousePlus,
  library: BookOpen,
  clinic: Stethoscope,
};

type Props = { sim: Simulation; onShow: (p: Pick) => void };

function Construct({ sim, onShow }: Props) {
  const { state } = sim;
  const { deal, message, past } = useDeals(sim);
  const [model, setModel] = useState<Model>('library');
  const [typed, setTyped] = useState<string | null>(null);
  const [chosen, setChosen] = useState<PlaceId | null>(null);
  const plots = vacantPlots(state);
  const plot = chosen && plots.includes(chosen) ? chosen : plots[0];
  const name = typed ?? MODELS[model].suggestion;
  const wrong = nameRefusal(state, name);
  const own = Object.values(state.built ?? {});
  return (
    <section className="cs-books" aria-label="Your own building">
      <h3>Your own building</h3>
      {own.map((b) => {
        const Icon = ICONS[b.model];
        const progress = growthOf(state, b.plot);
        const opens = b.start + BUILD_MINUTES;
        return (
          <div key={b.plot} className="cs-offer">
            <p className="cs-offer__who">
              <Icon aria-hidden="true" /> <b>{b.name}</b>
            </p>
            <p className="cs-quiet">{MODELS[b.model].does}</p>
            {progress < 1 ? (
              <div className="cs-progress">
                <span style={{ width: `${progress * 100}%` }} />
                <small>
                  {Math.round(progress * 100)}% built, opens {shortDate(opens)} at {clock(opens)}
                </small>
              </div>
            ) : (
              <p className="cs-quiet">Open since {shortDate(opens)}</p>
            )}
            <button
              type="button"
              className="cs-btn"
              onClick={() => onShow({ kind: 'place', id: b.plot })}
            >
              Show in the city
            </button>
          </div>
        );
      })}
      {plot ? (
        <div className="cs-offer">
          <label>
            Building
            <select value={model} onChange={(e) => setModel(e.target.value as Model)}>
              {MODEL_IDS.map((id) => (
                <option key={id} value={id}>
                  {MODELS[id].title}
                </option>
              ))}
            </select>
          </label>
          <p className="cs-quiet">{MODELS[model].does}</p>
          <label>
            Name
            <input
              type="text"
              maxLength={28}
              value={name}
              aria-invalid={!!wrong}
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          {wrong && <p className="cs-quiet">{wrong}</p>}
          <label>
            Vacant plot
            <select value={plot} onChange={(e) => setChosen(e.target.value as PlaceId)}>
              {plots.map((id) => (
                <option key={id} value={id}>
                  {plotName(id)}
                </option>
              ))}
            </select>
          </label>
          <Facts
            rows={[
              ['Now', `Empty plot, ${plots.length} of ${PLOTS.length} free`],
              [
                'Proposed',
                <b key="to">{`${tidyName(name)}, ${MODELS[model].title.toLowerCase()}`}</b>,
              ],
              ['Takes effect', dayAndTime(state.minute)],
              ['Opens', dayAndTime(state.minute + BUILD_MINUTES)],
            ]}
          />
          <p className="cs-quiet">
            {placeName(state, plot)} could no longer be built there in this timeline.
          </p>
          {past && (
            <p className="cs-quiet">
              You are viewing the past: you will be offered a branch first.
            </p>
          )}
          <button
            type="button"
            className="cs-btn cs-btn--main"
            disabled={!!wrong}
            onClick={() => {
              const what = `${tidyName(name)} is under construction. It opens ${dayAndTime(state.minute + BUILD_MINUTES)}.`;
              deal({ type: 'construct', plot, model, name }, what, () => {
                setTyped(null);
                onShow({ kind: 'place', id: plot });
              });
            }}
          >
            Build it here
          </button>
        </div>
      ) : (
        <p className="cs-quiet">
          Every plot in the city is taken. Rewind and branch to use one differently.
        </p>
      )}
      <Result message={message} />
    </section>
  );
}

function Welcome({ sim, onShow }: Props) {
  const { state } = sim;
  const { deal, message, past } = useDeals(sim);
  const [who, setWho] = useState<NewcomerId | null>(null);
  const [home, setHome] = useState<FlatId | null>(null);
  const people = applicants(state);
  const flats = emptyFlats(state);
  if (!state.homes) return <NotYet what="Lantern Row does not keep rent accounts yet." />;
  const person = people.find((p) => p.id === who) ?? people[0];
  const flat = flats.find((f) => f.id === home) ?? flats[0];
  return (
    <section className="cs-books" aria-label="New residents">
      <h3>New residents</h3>
      <Facts
        rows={[
          ['Living here', state.agents.length],
          ['Flats', `${state.homes.flats.length}, ${flats.length} empty`],
        ]}
      />
      {!person ? (
        <p className="cs-quiet">Everyone who was looking for a home has moved in.</p>
      ) : !flat ? (
        <p className="cs-quiet">
          Every flat is lived in.{' '}
          {vacantPlots(state).length ? 'Build a residence to add three.' : ''}
        </p>
      ) : (
        <div className="cs-offer">
          <label>
            Who moves in
            <select value={person.id} onChange={(e) => setWho(e.target.value as NewcomerId)}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}, {p.occupation.toLowerCase()}
                </option>
              ))}
            </select>
          </label>
          <p className="cs-offer__who">
            <Face id={person.id} />
            <span>
              <b>{person.name}</b>, {person.age}. {person.about}
            </span>
          </p>
          <label>
            Flat
            <select value={flat.id} onChange={(e) => setHome(e.target.value as FlatId)}>
              {flats.map((f) => (
                <option key={f.id} value={f.id}>
                  {flatName(f)}, {rupees(f.rent)} a month
                </option>
              ))}
            </select>
          </label>
          <Facts
            rows={[
              ['Income', `${rupees(person.income)} a month from ${person.employer}`],
              ['Savings', rupees(person.savings)],
              ['First rent', `${rupees(flat.rent)}, paid on arrival`],
              ['Takes effect', dayAndTime(state.minute)],
            ]}
          />
          {past && (
            <p className="cs-quiet">
              You are viewing the past: you will be offered a branch first.
            </p>
          )}
          <button
            type="button"
            className="cs-btn cs-btn--main"
            onClick={() => {
              const text = `${person.name} stepped off the metro and is walking to ${flatName(flat)}.`;
              deal({ type: 'arrive', who: person.id, flat: flat.id }, text, () =>
                onShow({ kind: 'resident', id: person.id })
              );
            }}
          >
            <UserPlus aria-hidden="true" /> Welcome {person.name}
          </button>
        </div>
      )}
      <Result message={message} />
    </section>
  );
}

export const Grow = (props: Props) => (
  <>
    <Construct {...props} />
    <Welcome {...props} />
  </>
);
