/** The panels opened from the left toolbar. */
import {
  Banknote,
  BriefcaseBusiness,
  Camera,
  Check,
  Download,
  GitBranch,
  GitFork,
  GraduationCap,
  HeartPulse,
  MapPin,
  PiggyBank,
  RotateCcw,
  Scale,
  Search,
  Smile,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import Face from './Face';
import { DECISIONS, DECISION_IDS, type DecisionId } from '../../data/decisions';
import { personById } from '../../data/people';
import type { Pick } from '../city/scene';
import {
  BUILD_MINUTES,
  createState,
  kindOf,
  progressOf,
  statsOf,
  statusOf,
  type CityStats,
  occupationOf,
} from '../sim/engine';
import { NAME_LIMIT } from '../sim/branches';
import { clock, dayAndTime, dayOf, shortDate } from '../sim/calendar';
import { builtAt, placeName } from '../sim/growth';
import { PLACES, SITES, type PlaceId } from '../sim/places';
import type { Simulation, TimelineId } from '../sim/simulation';
import { EconomyLinks } from './Economy';
import { ControlsButton } from './Controls';
import { Grow } from './Grow';
import { PaperButton } from './Paper';
import Panel from './Panel';
import { BranchList } from './Tree';
import { useBranching } from './useBranching';
import { rupeesShort, useSim } from './useSim';

type Base = { sim: Simulation; onClose: () => void };

export function AgentsPanel({
  sim,
  picked,
  onPick,
  onClose,
}: Base & { picked: Pick; onPick: (p: Pick) => void }) {
  useSim(sim);
  const [tab, setTab] = useState<'residents' | 'places'>('residents');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const found = sim.state.agents.filter((a) =>
    `${personById(a.id).name} ${occupationOf(a)}`.toLowerCase().includes(q)
  );
  return (
    <Panel title="Agents" note="Who lives here, and where they are" onClose={onClose}>
      <div className="cs-tabs" role="group" aria-label="Directory">
        <button
          type="button"
          aria-pressed={tab === 'residents'}
          onClick={() => setTab('residents')}
        >
          Residents
        </button>
        <button type="button" aria-pressed={tab === 'places'} onClick={() => setTab('places')}>
          Places
        </button>
      </div>
      {tab === 'places' ? (
        <ul className="cs-places">
          {PLACES.map((p) => {
            const here = sim.state.agents.filter((a) => a.place === p.id && !a.path).length;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={picked?.id === p.id}
                  onClick={() => onPick({ kind: 'place', id: p.id })}
                >
                  <MapPin aria-hidden="true" />
                  <span>
                    <b>{placeName(sim.state, p.id)}</b>
                    <small>{kindOf(sim.state, p.id)}</small>
                  </span>
                  {here > 0 && (
                    <span className="cs-mini">
                      <Users aria-hidden="true" /> {here}
                      <span className="sr-only"> here now</span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <label className="cs-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              placeholder="Name or occupation"
              aria-label="Search residents"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <ul className="cs-people">
            {found.map((a) => {
              const r = personById(a.id);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-pressed={picked?.id === r.id}
                    onClick={() => onPick({ kind: 'resident', id: r.id })}
                  >
                    <Face id={r.id} />
                    <span>
                      <b>{r.name}</b>
                      <small>{occupationOf(a)}</small>
                      <small className="cs-status">{statusOf(sim.state, a)}</small>
                    </span>
                    <span className="cs-mini" title={`Happiness ${Math.round(a.happiness)}`}>
                      <Smile aria-hidden="true" />
                      <span className="sr-only">Happiness</span>
                      {Math.round(a.happiness)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!found.length && <p className="cs-empty">No resident matches “{query}”.</p>}
        </>
      )}
    </Panel>
  );
}

const BUILD_ICONS: Record<DecisionId, LucideIcon> = {
  company: BriefcaseBusiness,
  university: GraduationCap,
  hospital: HeartPulse,
};
const EFFECT: Record<DecisionId, string> = {
  company: 'Raises employment and incomes',
  university: 'Raises education access and careers',
  hospital: 'Brings healthcare to every resident',
};

export function BuildPanel({
  sim,
  onBuild,
  onClose,
  onOffers,
  onShow,
}: Base & {
  onBuild: (id: DecisionId) => void;
  onOffers: () => void;
  onShow: (p: Pick) => void;
}) {
  useSim(sim);
  return (
    <Panel title="Build" note="Decisions that change the city" onClose={onClose}>
      <ul className="cs-builds">
        {DECISION_IDS.map((id) => {
          const d = DECISIONS[id];
          const Icon = BUILD_ICONS[id];
          const project = sim.state.projects[id];
          const progress = progressOf(sim.state, id);
          const opens = project ? project.start + BUILD_MINUTES : 0;
          const taken = builtAt(sim.state, SITES[id]);
          return (
            <li key={id}>
              <Icon aria-hidden="true" />
              <h3>{d.building}</h3>
              <p>{EFFECT[id]}. Takes one day to build.</p>
              <p className="cs-quiet">{d.jobs}</p>
              {project && progress < 1 && (
                <div className="cs-progress">
                  <span style={{ width: `${progress * 100}%` }} />
                  <small>
                    {Math.round(progress * 100)}% built, opens {shortDate(opens)} at {clock(opens)}
                  </small>
                </div>
              )}
              {progress >= 1 ? (
                <>
                  <p className="cs-done">
                    <Check aria-hidden="true" /> Open since {shortDate(opens)}
                  </p>
                  {id === 'company' && (
                    <button type="button" className="cs-btn" data-tour="offers" onClick={onOffers}>
                      <BriefcaseBusiness aria-hidden="true" /> View job offers
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  className="cs-btn cs-btn--main"
                  disabled={!!project || !!taken}
                  onClick={() => onBuild(id)}
                >
                  {project ? 'Under construction' : taken ? `Plot taken by ${taken.name}` : d.title}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Grow sim={sim} onShow={onShow} />
    </Panel>
  );
}

type Row = {
  key: keyof CityStats;
  label: string;
  icon: LucideIcon;
  percent?: boolean;
  money?: boolean;
};
const STATS: Row[] = [
  { key: 'population', label: 'Population', icon: Users },
  { key: 'employment', label: 'Employment', icon: BriefcaseBusiness, percent: true },
  { key: 'income', label: 'Average income', icon: Banknote, money: true },
  { key: 'happiness', label: 'Happiness', icon: Smile, percent: true },
  { key: 'energy', label: 'Energy', icon: Zap, percent: true },
  { key: 'savings', label: 'Total savings', icon: PiggyBank, money: true },
  { key: 'education', label: 'Education access', icon: GraduationCap, percent: true },
  { key: 'healthcare', label: 'Healthcare access', icon: HeartPulse, percent: true },
];
const show = (row: Row, n: number) =>
  row.money ? rupeesShort(n) : row.percent ? `${Math.round(n)}%` : String(n);

const change = (row: Row, now: number, then: number) => {
  const d = row.money ? Math.round(now - then) : Math.round(now) - Math.round(then);
  if (!d) return 'No change since Day\u00a01';
  const size = row.money
    ? rupeesShort(Math.abs(d))
    : `${Math.abs(d)} ${Math.abs(d) === 1 ? 'pt' : 'pts'}`;
  return `${d > 0 ? 'Up' : 'Down'} ${size} since Day\u00a01`;
};

export function StatsPanel({
  sim,
  onClose,
  onOpen,
  onControls,
  onPaper,
}: Base & { onOpen: (id: PlaceId) => void; onControls: () => void; onPaper: () => void }) {
  useSim(sim);
  const stats = statsOf(sim.state);
  const first = statsOf(createState(sim.state.seed));
  return (
    <Panel
      title="Stats"
      note={`Worked out from all ${stats.population} residents, live`}
      onClose={onClose}
    >
      <div className="cs-row cs-ways">
        <ControlsButton onClick={onControls} />
        <PaperButton onClick={onPaper} />
      </div>
      <dl className="cs-stats">
        {STATS.map((row) => {
          const Icon = row.icon;
          const value = stats[row.key];
          return (
            <div key={row.key} data-stat={row.key}>
              <dt>
                <Icon aria-hidden="true" /> {row.label}
              </dt>
              <dd>
                <b>{show(row, value)}</b>
                {row.percent && (
                  <span className="cs-bar">
                    <span style={{ width: `${value}%` }} />
                  </span>
                )}
                {row.key !== 'population' && <small>{change(row, value, first[row.key])}</small>}
              </dd>
            </div>
          );
        })}
      </dl>
      <EconomyLinks sim={sim} onOpen={onOpen} />
    </Panel>
  );
}

export type View = 'tree' | 'compare' | 'export';

export function TimePanel({
  sim,
  onSwitch,
  onSnapshot,
  onVisit,
  onOpen,
  onClose,
}: Base & {
  onSwitch: (id: TimelineId) => void;
  onSnapshot: (name: string) => void;
  /** Shows a moment and holds the clock there. */
  onVisit: (id: TimelineId, minute: number) => void;
  onOpen: (view: View) => void;
}) {
  useSim(sim);
  const branch = useBranching();
  const [name, setName] = useState('');
  const { timelines, active } = sim.world;
  const snapshots = [...sim.timeline.snapshots].reverse();
  const { minute } = sim.state;
  return (
    <Panel title="Time" note="Timelines and saved moments" onClose={onClose}>
      <div className="cs-row cs-views">
        <button
          type="button"
          className="cs-btn"
          onClick={() => onOpen('tree')}
          aria-label="Timeline tree"
        >
          <GitFork aria-hidden="true" /> Tree
        </button>
        <button
          type="button"
          className="cs-btn"
          onClick={() => onOpen('compare')}
          disabled={timelines.length < 2}
          aria-label="Compare futures"
          title={
            timelines.length < 2 ? 'Create a branch to have two futures to compare' : undefined
          }
        >
          <Scale aria-hidden="true" /> Compare
        </button>
        <button
          type="button"
          className="cs-btn"
          onClick={() => onOpen('export')}
          aria-label="Export history"
        >
          <Download aria-hidden="true" /> Export
        </button>
      </div>
      <BranchList sim={sim} onSwitch={onSwitch} />
      <button type="button" className="cs-btn" onClick={() => branch()} disabled={!sim.canBranch}>
        <GitBranch aria-hidden="true" /> Create branch
      </button>
      <form
        className="cs-books cs-keep"
        onSubmit={(e) => {
          e.preventDefault();
          onSnapshot(name);
          setName('');
        }}
      >
        <label>
          Snapshot name (optional)
          <input
            value={name}
            maxLength={NAME_LIMIT}
            placeholder={`Saved at ${clock(minute)}`}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="submit" className="cs-btn">
          <Camera aria-hidden="true" /> Save snapshot
        </button>
      </form>
      <h3>Snapshots in Timeline {active}</h3>
      <ul className="cs-snaps">
        {snapshots.map((s) => (
          <li key={`${s.minute} ${s.state.applied}`}>
            <button
              type="button"
              onClick={() => onVisit(active, s.minute)}
              aria-current={s.minute === minute || undefined}
            >
              <RotateCcw aria-hidden="true" />
              <span>
                <b>
                  Day {dayOf(s.minute)}, {clock(s.minute)}
                </b>
                <small>{s.label ?? 'Automatic'}</small>
              </span>
            </button>
            <button
              type="button"
              className="cs-icon"
              onClick={() => branch({ from: active, snapshot: s })}
              aria-label={`Create a branch from ${dayAndTime(s.minute)}${s.label ? `, ${s.label}` : ''}`}
              title="Create a branch from this snapshot"
            >
              <GitBranch aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
