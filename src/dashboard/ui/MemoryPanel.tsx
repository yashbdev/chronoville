import { Trash2 } from 'lucide-react';
import { personById, type PersonId } from '../../data/people';
import type { Fact } from '../sim/facts';
import type { Simulation } from '../sim/simulation';

const LABEL = {
  name: 'Your name',
  like: 'You like',
  dislike: 'You do not like',
  job: 'Your work',
  city: 'You live in',
  birthday: 'Your birthday',
  note: 'To remember',
  mood: 'How you felt',
} as const;

/** What a resident has been told about the visitor: read it, correct it, or have it forgotten. */
export function MemoryPanel({ sim, id }: { sim: Simulation; id: PersonId }) {
  const facts = sim.factsFor(id);
  const present = sim.atPresent;
  const name = personById(id).name;
  const change = (f: Fact, next: string) => {
    const value = next.trim();
    if (!value || value === f.value) return;
    sim.forget(id, f.key, f.value);
    sim.learn(id, [{ key: f.key, value }]);
  };
  return (
    <div className="cs-scroll cs-talk cs-facts">
      <p className="cs-quiet">
        What {name} remembers about you. It is kept only in this town’s save on this device.
      </p>
      {!facts.length && <p>Nothing yet.</p>}
      {facts.map((f) => (
        <div key={`${f.key}:${f.value}`} className="cs-fact">
          <label>
            <span>{LABEL[f.key]}</span>
            <input
              defaultValue={f.value}
              maxLength={120}
              disabled={!present}
              onBlur={(e) => change(f, e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
          <button
            type="button"
            className="cs-icon"
            disabled={!present}
            aria-label={`Forget: ${LABEL[f.key]} ${f.value}`}
            onClick={() => sim.forget(id, f.key, f.value)}
          >
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      ))}
      {!!facts.length && (
        <button
          type="button"
          className="cs-btn"
          disabled={!present}
          onClick={() => sim.forget(id, 'all')}
        >
          Forget everything about me
        </button>
      )}
    </div>
  );
}
