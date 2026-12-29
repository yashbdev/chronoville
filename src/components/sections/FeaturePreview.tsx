import { useState } from 'react';
import { DECISIONS, DECISION_IDS, type DecisionId } from '../../data/decisions';
import { RESIDENTS, residentById, rupees, type ResidentId } from '../../data/residents';
import { cityEvents, cityStats, residentState } from '../../sim/engine';
import { otherThan, useSim } from '../../sim/store';
import CityWorld, { type Light } from '../art/CityWorld';
import Portrait from '../art/Portrait';
import { StatList } from '../common/Metrics';

function Pick<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="picks" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          className="chip"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

const people = RESIDENTS.map((r) => [r.id, r.name] as const);
const decisionOptions = DECISION_IDS.map((d) => [d, DECISIONS[d].title] as const);

const CHAT: ReadonlyArray<readonly [string, string, string]> = [
  [
    'day',
    'How was your day?',
    'Long, but good. The bread from Dev’s experiment actually rose this time.',
  ],
  [
    'goal',
    'What are you working toward?',
    'A gallery with big windows, where anyone from the street can walk in.',
  ],
  [
    'city',
    'What would you change in the city?',
    'More walls to paint, and a bench beside every mural.',
  ],
];

export default function FeaturePreview({ id }: { id: string }) {
  const sim = useSim();
  const [person, setPerson] = useState<ResidentId>('aarav');
  const [decision, setDecision] = useState<DecisionId>(sim.applied ?? 'company');
  const [light, setLight] = useState<Light>('day');
  const [day, setDay] = useState(10);
  const [branch, setBranch] = useState<'A' | 'B'>('A');
  const [filter, setFilter] = useState<'all' | ResidentId>('all');
  const [asked, setAsked] = useState<string[]>([]);
  const r = residentById(person);

  switch (id) {
    case 'residents':
      return (
        <>
          <Pick label="Resident" value={person} options={people} onChange={setPerson} />
          <div className="mini-head">
            <Portrait look={r.look} />
            <p>
              <b>{r.name}</b>
              {r.occupation}
            </p>
          </div>
          <ol className="feed">
            {r.routine.map(([t, what]) => (
              <li key={t}>
                <span>{t}</span>
                {what}
              </li>
            ))}
          </ol>
        </>
      );
    case 'relationships': {
      const linked = new Set(r.relationships.map(([o]) => o));
      const pos = (i: number) => ({
        left: `${50 + 42 * Math.sin((i / 10) * 2 * Math.PI)}%`,
        top: `${50 - 41 * Math.cos((i / 10) * 2 * Math.PI)}%`,
      });
      const xy = (i: number) => [
        50 + 42 * Math.sin((i / 10) * 2 * Math.PI),
        50 - 41 * Math.cos((i / 10) * 2 * Math.PI),
      ];
      const me = xy(RESIDENTS.indexOf(r));
      return (
        <>
          <div className="graph">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {r.relationships.map(([o]) => {
                const [x, y] = xy(RESIDENTS.findIndex((p) => p.id === o));
                return <path key={person + o} d={`M${me[0]} ${me[1]}L${x} ${y}`} pathLength="1" />;
              })}
            </svg>
            {RESIDENTS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                style={pos(i)}
                aria-pressed={p.id === person}
                data-linked={linked.has(p.id)}
                onClick={() => setPerson(p.id)}
                aria-label={`Show ${p.name}'s relationships`}
              >
                <Portrait look={p.look} />
                <span>{p.name}</span>
              </button>
            ))}
          </div>
          <p aria-live="polite">
            {r.name}:{' '}
            {r.relationships
              .map(([o, kind]) => `${residentById(o).name} (${kind.toLowerCase()})`)
              .join(', ')}
            .
          </p>
        </>
      );
    }
    case 'economy':
      return (
        <>
          <Pick
            label="Decision"
            value={decision}
            options={decisionOptions}
            onChange={setDecision}
          />
          <ul className="bars">
            {RESIDENTS.map((p) => {
              const income = residentState(p.id, decision).income;
              return (
                <li key={p.id}>
                  <span>{p.name}</span>
                  <span className="meter meter--cyan" aria-hidden="true">
                    <span style={{ transform: `scaleX(${income / 140000})` }} />
                  </span>
                  <b>{rupees(income)}</b>
                </li>
              );
            })}
          </ul>
        </>
      );
    case 'controls':
      return (
        <>
          <Pick
            label="Development"
            value={decision}
            options={decisionOptions}
            onChange={setDecision}
          />
          <Pick
            label="Time of day"
            value={light}
            options={[
              ['day', 'Morning'],
              ['afternoon', 'Afternoon'],
              ['dusk', 'Dusk'],
              ['night', 'Night'],
            ]}
            onChange={setLight}
          />
          <div className="stage mini-stage">
            <CityWorld variant="lot" decision={decision} light={light} />
          </div>
        </>
      );
    case 'memory':
      return (
        <>
          <Pick label="Resident" value={person} options={people} onChange={setPerson} />
          <div className="mini-head">
            <Portrait look={r.look} />
            <p>
              <b>{r.name}</b>
              {r.personality}
            </p>
          </div>
          <dl className="facts">
            <div>
              <dt>Remembers</dt>
              <dd>{r.memory}</dd>
            </div>
            <div>
              <dt>Wants</dt>
              <dd>{r.goal}</dd>
            </div>
          </dl>
        </>
      );
    case 'time':
      return (
        <>
          <div className="stage mini-stage">
            <CityWorld
              variant="lot"
              decision={day >= 10 ? decision : null}
              ghost={day >= 5 && day < 10 ? decision : null}
              light={day < 10 ? 'day' : day < 25 ? 'dusk' : 'night'}
            />
          </div>
          <label className="range-label">
            Day {day}
            <input
              type="range"
              min={1}
              max={30}
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
            />
          </label>
          <p>{cityEvents(decision, day).at(-1)?.text}</p>
        </>
      );
    case 'parallel': {
      const d = branch === 'A' ? sim.timelineA : (sim.timelineB ?? otherThan(sim.timelineA));
      return (
        <>
          <Pick
            label="Timeline"
            value={branch}
            options={[
              ['A', 'Timeline A'],
              ['B', 'Timeline B'],
            ]}
            onChange={setBranch}
          />
          <div className="stage mini-stage">
            <CityWorld variant="lot" decision={d} light={branch === 'A' ? 'dusk' : 'night'} />
          </div>
          <p>
            <b>{DECISIONS[d].title}.</b> {DECISIONS[d].summary}
          </p>
        </>
      );
    }
    case 'events':
      return (
        <>
          <label className="select-label">
            Show events for
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as 'all' | ResidentId)}
            >
              <option value="all">Everyone</option>
              {people.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <ol className="feed" tabIndex={0} aria-label="Events">
            {cityEvents(sim.applied ?? 'company')
              .filter((e) => filter === 'all' || e.who === filter)
              .map((e) => (
                <li key={e.id}>
                  <span>Day {e.day}</span>
                  {e.text}
                </li>
              ))}
          </ol>
        </>
      );
    case 'stats':
      return (
        <>
          <Pick
            label="Decision"
            value={decision}
            options={decisionOptions}
            onChange={setDecision}
          />
          <StatList stats={cityStats(decision)} base={cityStats(null)} />
        </>
      );
    default:
      return (
        <div className="chat">
          <p className="badge">Example conversation, written in advance</p>
          <div className="mini-head">
            <Portrait look={residentById('riya').look} />
            <p>
              <b>Riya</b>Artist
            </p>
          </div>
          <div className="chat__log" role="log" tabIndex={0} aria-label="Conversation">
            <p className="chat__them">Hi! I was just washing my brushes.</p>
            {asked.map((key) => {
              const [, q, a] = CHAT.find((c) => c[0] === key)!;
              return (
                <div key={key}>
                  <p className="chat__you">{q}</p>
                  <p className="chat__them">{a}</p>
                </div>
              );
            })}
          </div>
          <div className="picks">
            {CHAT.filter(([k]) => !asked.includes(k)).map(([k, q]) => (
              <button
                key={k}
                type="button"
                className="chip"
                onClick={() => setAsked([...asked, k])}
              >
                {q}
              </button>
            ))}
            {asked.length > 0 && (
              <button type="button" className="chip" onClick={() => setAsked([])}>
                Restart conversation
              </button>
            )}
          </div>
        </div>
      );
  }
}
