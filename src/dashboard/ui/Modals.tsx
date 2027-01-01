/** The welcome choices, settings and confirmation, as glass over the living city. */
import {
  Compass,
  ArrowLeft,
  ArrowRight,
  House,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { features, VOICE_SOON } from '../features';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Dialog from '../../components/common/Dialog';
import ChronovilleLogo from '../../components/Logo/ChronovilleLogo';
import { DECISIONS, DECISION_IDS, type DecisionId } from '../../data/decisions';
import { loadDemo } from '../../utils/storage';
import { prepareDemo, takeDemo } from '../demo';
import { clock, dayOf, seedFrom } from '../sim/calendar';
import { createWorld, type World } from '../sim/simulation';
import { deleteWorld, listSaves, openSave, worldFromDemo, type SaveInfo } from '../sim/storage';
import { setAge, type Age } from '../ai/age';
import { MODE, NAMED } from '../ai/mode';
import { useAge } from '../ai/useAge';
import { PrivacyLink } from './Age';
import type { Settings } from '../settings';
import { note } from '../../utils/report';

/** Takes the focus as a dialog opens, so that no choice looks already made. */
const Title = ({ children }: { children: ReactNode }) => (
  <h2 tabIndex={-1} ref={(el) => el?.setAttribute('autofocus', '')}>
    {children}
  </h2>
);

/** Where the residents' answers come from, and what becomes of what a visitor writes. */
const WHO_DECIDES = {
  local: 'Residents use local AI when available, otherwise rules. Everything stays on this device.',
  public:
    'Daily life follows written rules. Public AI is for visitors 18 or older and is off until you say you are. With it on, when you chat, send a resident to someone, put a job offer to a resident or ask for plainer wording, what that needs, including what you typed, goes to a language model hosted on Cloudflare. Your saved cities stay on this device.',
  rules:
    'This public version runs on written rules, without a language model. Everything stays on this device.',
}[MODE];

const REBUILT =
  'This save was damaged, so it was rebuilt from its recorded decisions. The damaged copy is kept.';
const UNREADABLE = 'That save could not be opened. It is still there; nothing was changed.';

const when = (s: SaveInfo) => `Day ${dayOf(s.minute)}, ${clock(s.minute)}`;

type Opened = { world: World; rebuilt?: boolean } | null;

function NewCity({ onStart, onBack }: { onStart: (w: World) => void; onBack: () => void }) {
  const [city, setCity] = useState('Chronoville');
  const [seed, setSeed] = useState('');
  const [scenario, setScenario] = useState<DecisionId | 'none'>('none');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = city.trim();
    if (!name) return setError('Give your city a name to begin.');
    onStart(
      createWorld(
        name,
        seed.trim() ? seedFrom(seed.trim()) : undefined,
        scenario === 'none' ? null : { decision: scenario, day: 1, hour: 8 }
      )
    );
  };
  return (
    <form className="cs-form" onSubmit={submit} noValidate>
      <label>
        City name
        <input
          autoFocus
          value={city}
          maxLength={28}
          aria-invalid={!!error}
          aria-describedby="cs-city-error"
          onChange={(e) => {
            setCity(e.target.value);
            setError('');
          }}
        />
      </label>
      <p id="cs-city-error" role="alert">
        {error}
      </p>
      <label>
        Starting scenario
        <select
          value={scenario}
          onChange={(e) => setScenario(e.target.value as DecisionId | 'none')}
        >
          <option value="none">A quiet morning (nothing planned)</option>
          {DECISION_IDS.map((d) => (
            <option key={d} value={d}>
              {DECISIONS[d].title} on Day 1
            </option>
          ))}
        </select>
      </label>
      <label>
        Seed (optional)
        <input
          value={seed}
          maxLength={24}
          placeholder="Taken from the city name"
          onChange={(e) => setSeed(e.target.value)}
        />
      </label>
      <p className="cs-quiet">The same seed and choices always lead to the same story.</p>
      <div className="cs-row">
        <button type="button" className="cs-btn" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Back
        </button>
        <button type="submit" className="cs-btn cs-btn--main">
          Start simulation <ArrowRight aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}

export function StartDialog({
  onStart,
  onHome,
}: {
  onStart: (w: World, say?: string) => void;
  onHome: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const [save, setSave] = useState<SaveInfo | null | undefined>(undefined);
  const [error, setError] = useState('');
  /** Set from the first press until it has worked or failed, so that a second press does nothing. */
  const opening = useRef(false);
  const earlier = save === null ? loadDemo() : null;

  useEffect(() => {
    listSaves().then(
      (all) => setSave(all[0] ?? null),
      () => setSave(null)
    );
    void prepareDemo();
  }, []);

  /** Opens whatever `find` gives. If it cannot, the choices stay, say so, and can be used again. */
  const begin = async (choice: string, find: () => Opened | Promise<Opened>) => {
    if (opening.current) return;
    opening.current = true;
    note('chosen', choice);
    setError('');
    try {
      // Only a save has to be waited for: the others open within the press itself.
      const found = find();
      const got = found instanceof Promise ? await found : found;
      if (got) onStart(got.world, got.rebuilt ? REBUILT : undefined);
      else setError(`${UNREADABLE} Start a new simulation, or explore the demo.`);
    } catch (e) {
      note('could not start', e);
      console.error(e);
      setError('The city could not be started. Please try again, or reload the page.');
    }
    opening.current = false;
  };
  const resume = () =>
    begin('continue', () => {
      if (save) return openSave(save.id);
      const world = worldFromDemo();
      return world && { world };
    });

  return (
    <Dialog
      label="Enter Chronoville"
      className="cs-modal cs-start"
      onClose={creating ? () => setCreating(false) : onHome}
      // A stray click on the city behind should not leave it.
      onBackdrop={() => {}}
    >
      <div className="glass cs-sheet">
        <ChronovilleLogo className="cs-logo" />
        <Title>{creating ? 'New simulation' : 'Welcome to Chronoville'}</Title>
        {creating ? (
          <>
            <NewCity
              onStart={(world) => void begin('new', () => ({ world }))}
              onBack={() => setCreating(false)}
            />
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <>
            <p>Choose how your story begins.</p>
            <div className="cs-choices">
              <button type="button" onClick={() => setCreating(true)}>
                <Plus aria-hidden="true" />
                <span>
                  <b>New Simulation</b>
                  <small>Name a city and pick a starting scenario.</small>
                </span>
              </button>
              <button type="button" disabled={!save && !earlier} onClick={() => void resume()}>
                <RotateCcw aria-hidden="true" />
                <span>
                  <b>Continue Simulation</b>
                  <small>
                    {save
                      ? `${save.city}, ${when(save)}`
                      : earlier
                        ? `${earlier.city}, Day ${earlier.day}`
                        : 'Nothing saved on this device yet.'}
                  </small>
                </span>
              </button>
              <button
                type="button"
                onClick={() => void begin('demo', () => ({ world: takeDemo() }))}
              >
                <Play aria-hidden="true" />
                <span>
                  <b>Explore Demo</b>
                  <small>Join at Day 10, after a company has opened.</small>
                </span>
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            <p className="cs-quiet">{WHO_DECIDES}</p>
            <button type="button" className="cs-btn" onClick={onHome}>
              <House aria-hidden="true" /> Return to homepage
            </button>
          </>
        )}
      </div>
    </Dialog>
  );
}

const Choice = <T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<readonly [T, string]>;
  onChange: (v: T) => void;
}) => (
  <div className="cs-choice" role="group" aria-label={label}>
    <span>{label}</span>
    <div>
      {options.map(([id, text]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>
          {text}
        </button>
      ))}
    </div>
  </div>
);

type SettingsProps = {
  current: World;
  settings: Settings;
  onChange: (s: Settings) => void;
  onLoad: (w: World, say?: string) => void;
  onSave: () => Promise<void>;
  onNew: () => void;
  onReset: () => void;
  onHome: () => void;
  onClose: () => void;
  onTour: () => void;
};

export function SettingsDialog({
  current,
  settings,
  onChange,
  onLoad,
  onSave,
  onNew,
  onReset,
  onHome,
  onClose,
  onTour,
}: SettingsProps) {
  const [saves, setSaves] = useState<SaveInfo[]>([]);
  const [asking, setAsking] = useState(false);
  /** The save whose delete button has been pressed once. */
  const [doomed, setDoomed] = useState<string | null>(null);
  const [trouble, setTrouble] = useState('');
  const age = useAge();
  const load = async (id: string) => {
    setTrouble('');
    const got = await openSave(id).catch(() => null);
    if (got) onLoad(got.world, got.rebuilt ? REBUILT : undefined);
    else setTrouble(UNREADABLE);
  };
  const refresh = () =>
    listSaves().then(setSaves, () => {
      setSaves([]);
    });
  useEffect(() => void refresh(), []);
  const set = (change: Partial<Settings>) => onChange({ ...settings, ...change });

  return (
    <Dialog label="Settings" className="cs-modal" onClose={onClose}>
      <div className="glass cs-sheet cs-settings">
        <header>
          <Title>Settings</Title>
          <button type="button" className="cs-icon" onClick={onClose} aria-label="Close settings">
            <X aria-hidden="true" />
          </button>
        </header>
        {asking ? (
          <div className="cs-ask" role="alertdialog" aria-label="Reset this simulation?">
            <h3>Reset {current.city} to Day 1?</h3>
            <p>
              Every timeline, branch and snapshot of this city will be erased, including its saved
              copy the next time it saves. This cannot be undone.
            </p>
            <div className="cs-row">
              <button type="button" className="cs-btn" autoFocus onClick={() => setAsking(false)}>
                Keep this city
              </button>
              <button type="button" className="cs-btn cs-btn--danger" onClick={onReset}>
                Reset to Day 1
              </button>
            </div>
          </div>
        ) : (
          <>
            <Choice
              label="Graphics"
              value={settings.quality}
              options={[
                ['auto', 'Auto'],
                ['high', 'High'],
                ['balanced', 'Balanced'],
                ['low', 'Low'],
              ]}
              onChange={(quality) => set({ quality })}
            />
            <Choice
              label="Animation"
              value={settings.motion}
              options={[
                ['full', 'Full'],
                ['reduced', 'Reduced'],
              ]}
              onChange={(motion) => set({ motion })}
            />
            {MODE === 'rules' ? (
              <p className="cs-quiet">
                Residents decide by written rules here. A language model joins in when the project
                runs on your own computer.
              </p>
            ) : MODE === 'public' && age !== 'adult' ? (
              <p className="cs-quiet">Residents answer by written rules.</p>
            ) : (
              <Choice
                label={MODE === 'local' ? 'Residents decide with' : 'Residents answer you with'}
                value={settings.ai}
                options={[
                  ['local', NAMED],
                  ['rules', 'Rules only'],
                ]}
                onChange={(ai) => set({ ai })}
              />
            )}
            {MODE === 'public' && (
              <>
                <Choice
                  label="18 or older? (for public AI)"
                  value={(age ?? '') as Age}
                  options={[
                    ['adult', 'Yes'],
                    ['under', 'No'],
                  ]}
                  onChange={setAge}
                />
                <p className="cs-quiet">Your answer stays in this browser and is not checked.</p>
              </>
            )}
            <Choice
              label="Autosave"
              value={settings.autosave ? 'on' : 'off'}
              options={[
                ['on', 'On'],
                ['off', 'Off'],
              ]}
              onChange={(v) => set({ autosave: v === 'on' })}
            />
            {features.voiceCalling ? (
              <Choice
                label="Incoming calls"
                value={settings.calls ? 'on' : 'off'}
                options={[
                  ['on', 'Ring me'],
                  ['off', 'Missed calls only'],
                ]}
                onChange={(v) => set({ calls: v === 'on' })}
              />
            ) : (
              <p className="cs-quiet">{VOICE_SOON}</p>
            )}
            <h3>Help</h3>
            <div className="cs-row">
              <button type="button" className="cs-btn" onClick={onTour}>
                <Compass aria-hidden="true" /> Take the tour
              </button>
            </div>
            <h3>Saved simulations</h3>
            <ul className="cs-saves">
              {saves.map((s) => (
                <li key={s.id}>
                  <span>
                    <b>{s.city}</b>
                    <small>
                      {when(s)}
                      {s.id === current.id ? ' (open now)' : ''}
                    </small>
                  </span>
                  <button type="button" className="cs-btn" onClick={() => void load(s.id)}>
                    Load
                  </button>
                  {doomed === s.id ? (
                    <button
                      type="button"
                      className="cs-btn cs-btn--danger"
                      autoFocus
                      aria-label={`Delete save of ${s.city} for good`}
                      onBlur={() => setDoomed(null)}
                      onClick={() =>
                        void deleteWorld(s.id).then(refresh, () =>
                          setTrouble('That save could not be deleted. Please try again.')
                        )
                      }
                    >
                      Delete?
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cs-icon"
                      aria-label={`Delete save of ${s.city}, ${when(s)}`}
                      onClick={() => setDoomed(s.id)}
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
              {!saves.length && <li className="cs-quiet">Nothing saved yet.</li>}
            </ul>
            {trouble && <p role="alert">{trouble}</p>}
            <div className="cs-row cs-row--wrap">
              <button
                type="button"
                className="cs-btn cs-btn--main"
                onClick={() => void onSave().then(refresh)}
              >
                Save now
              </button>
              <button type="button" className="cs-btn" onClick={onNew}>
                New simulation
              </button>
              <button type="button" className="cs-btn" onClick={() => setAsking(true)}>
                Reset…
              </button>
              <button type="button" className="cs-btn" onClick={onHome}>
                <House aria-hidden="true" /> Homepage
              </button>
            </div>
            <PrivacyLink />
          </>
        )}
      </div>
    </Dialog>
  );
}
