import { ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { useState } from 'react';
import { DECISIONS } from '../../data/decisions';
import { RESIDENTS, residentById, rupees, type ResidentId } from '../../data/residents';
import { residentState } from '../../sim/engine';
import { useSim } from '../../sim/store';
import Dialog from '../common/Dialog';
import LiveResident from '../showcase/LiveResident';

type Props = { id: ResidentId; onSelect: (id: ResidentId) => void; onClose: () => void };

export default function ProfilePanel({ id, onSelect, onClose }: Props) {
  const { applied } = useSim();
  const [showRoutine, setShowRoutine] = useState(false);
  const r = residentState(id, applied);
  const index = RESIDENTS.findIndex((x) => x.id === id);
  const step = (d: number) =>
    onSelect(RESIDENTS[(index + d + RESIDENTS.length) % RESIDENTS.length].id);

  return (
    <Dialog label={`${r.name}, resident profile`} className="profile" onClose={onClose}>
      <div className="profile__sheet">
        <div className="profile__bar">
          <button
            type="button"
            className="icon-btn"
            onClick={() => step(-1)}
            aria-label="Previous resident"
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <span aria-live="polite">
            Resident {index + 1} of {RESIDENTS.length}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => step(1)}
            aria-label="Next resident"
          >
            <ChevronRight aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn profile__close"
            onClick={onClose}
            aria-label="Close profile"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div key={id} className="profile__body">
          <LiveResident id={id} />
          <div className="profile__head">
            <div>
              <h3>
                {r.name}, {r.age}
              </h3>
              <p>{r.occupation}</p>
              <p className="profile__state">
                {applied
                  ? `After: ${DECISIONS[applied].title} (Day 30)`
                  : 'Present day, no decision applied'}
              </p>
            </div>
          </div>

          <dl className="facts">
            <div>
              <dt>Personality</dt>
              <dd>{r.personality}</dd>
            </div>
            <div>
              <dt>Current activity</dt>
              <dd>{r.activity}</dd>
            </div>
            <div>
              <dt>Mood</dt>
              <dd>{r.mood}</dd>
            </div>
            <div>
              <dt>Monthly income</dt>
              <dd>{rupees(r.income)}</dd>
            </div>
            <div>
              <dt>Savings</dt>
              <dd>{rupees(r.savings)}</dd>
            </div>
            <div>
              <dt>Work status</dt>
              <dd>
                {r.employed ? 'Employed' : id === 'anaya' ? 'Studying' : 'Seeking steady work'}
              </dd>
            </div>
          </dl>

          {(
            [
              ['Happiness', r.happiness],
              ['Energy', r.energy],
            ] as const
          ).map(([label, v]) => (
            <div key={label} className="bar-row">
              <span>{label}</span>
              <span className="meter meter--violet" aria-hidden="true">
                <span style={{ transform: `scaleX(${v / 100})` }} />
              </span>
              <b>{v}/100</b>
            </div>
          ))}

          <h4>Relationships</h4>
          <ul className="chips">
            {r.relationships.map(([other, kind]) => (
              <li key={other}>
                <button type="button" className="chip" onClick={() => onSelect(other)}>
                  {residentById(other).name} <small>{kind}</small>
                </button>
              </li>
            ))}
          </ul>
          <h4>Personal goal</h4>
          <p>{r.goal}</p>
          <h4>Recent memory</h4>
          <p>{r.memory}</p>

          <button
            type="button"
            className="pill pill--dark"
            aria-expanded={showRoutine}
            aria-controls="daily-routine"
            onClick={() => setShowRoutine((v) => !v)}
          >
            <Clock aria-hidden="true" /> {showRoutine ? 'Hide Daily Routine' : 'View Daily Routine'}
          </button>
          <ol id="daily-routine" className="routine" hidden={!showRoutine}>
            {r.routine.map(([time, what], i) => (
              <li key={time} style={{ animationDelay: `${i * 60}ms` }}>
                <time>{time}</time>
                <span>{what}</span>
              </li>
            ))}
          </ol>
          <p className="fine">Fictional sample data.</p>
        </div>
      </div>
    </Dialog>
  );
}
