/** The large view of time: the tree, two futures side by side, and files to take away. */
import { Download, X } from 'lucide-react';
import { useState } from 'react';
import Dialog from '../../components/common/Dialog';
import type { AiService } from '../ai/service';
import { titleOf } from '../sim/branches';
import { dayAndTime, longDate } from '../sim/calendar';
import { EXPORT_VERSION, fileName, historyOf, scopeOf } from '../sim/export';
import type { Simulation, TimelineId } from '../sim/simulation';
import { BranchTitle, Letter } from './Branching';
import Compare from './Compare';
import { download } from './download';
import type { View } from './Panels';
import Tree, { BranchList } from './Tree';
import { useSim } from './useSim';

const TABS: [View, string][] = [
  ['tree', 'Tree'],
  ['compare', 'Compare'],
  ['export', 'Export'],
];

function Export({ sim }: { sim: Simulation }) {
  useSim(sim);
  const { world } = sim;
  const [what, setWhat] = useState<'tree' | TimelineId>('tree');
  const [done, setDone] = useState('');
  const only = what === 'tree' ? undefined : what;
  const scope = scopeOf(world, only);
  return (
    <div className="cs-books cs-export">
      <label>
        What to export
        <select
          value={what}
          onChange={(e) => {
            setWhat(e.target.value);
            setDone('');
          }}
        >
          <option value="tree">The full tree, {world.timelines.length} timelines</option>
          {world.timelines.map((t) => (
            <option key={t.id} value={t.id}>
              {titleOf(t)}
            </option>
          ))}
        </select>
      </label>
      <h3>In this file</h3>
      <ul className="cs-scope">
        {scope.map(({ t, until }) => (
          <li key={t.id}>
            <Letter id={t.id} />
            <span>
              <BranchTitle t={t} />
              <small>
                From {dayAndTime(t.from)} to {dayAndTime(until)}, {longDate(until)}
                {only && t.id !== only && ' (its past, up to the fork)'}
              </small>
            </span>
          </li>
        ))}
      </ul>
      <p className="cs-quiet">
        JSON, schema version {EXPORT_VERSION}: ancestry, fork points, snapshots, decisions,
        transactions and every recorded event, each listed once. It is made in this browser and
        saved on this device. To read a comparison instead, open Compare and download it there.
      </p>
      <button
        type="button"
        className="cs-btn cs-btn--main"
        onClick={() => {
          const text = JSON.stringify(historyOf(world, only), null, 1);
          const name = fileName(world, only ? `timeline ${only}` : 'timeline tree', 'json');
          download(name, text, 'application/json');
          setDone(`${name}, ${(text.length / 1e6).toFixed(1)} MB, was handed to your browser.`);
        }}
      >
        <Download aria-hidden="true" /> Download JSON
      </button>
      {done && (
        <p className="cs-result" data-ok="true" role="status">
          {done}
        </p>
      )}
    </div>
  );
}

export default function Timelines({
  sim,
  ai,
  small,
  view,
  onView,
  onSwitch,
  onVisit,
  onClose,
}: {
  sim: Simulation;
  ai: AiService;
  small: boolean;
  view: View;
  onView: (view: View) => void;
  onSwitch: (id: TimelineId) => void;
  onVisit: (id: TimelineId, minute: number) => void;
  onClose: () => void;
}) {
  useSim(sim);
  const { timelines, active } = sim.world;
  // The one on show and the one it came from, or its newest branch.
  const [pair, setPair] = useState<[TimelineId, TimelineId]>(() => {
    const other = sim.timeline.parent ?? timelines.at(-1)!.id;
    return other < active ? [other, active] : [active, other];
  });
  const past = !sim.atPresent;
  return (
    <Dialog label="Timelines" className="cs-modal cs-wide" onClose={onClose}>
      <div className="glass cs-sheet">
        <header>
          <div>
            <h2>Timelines</h2>
            <p>
              On show: <Letter id={active} /> <BranchTitle t={sim.timeline} />,{' '}
              <time>{dayAndTime(sim.state.minute)}</time>
              {past && <em> in the past</em>}
            </p>
          </div>
          <button type="button" className="cs-icon" onClick={onClose} aria-label="Close timelines">
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="cs-tabs" role="tablist" aria-label="Timelines">
          {TABS.map(([id, label], i) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`cs-tab-${id}`}
              aria-controls="cs-view"
              aria-selected={view === id}
              tabIndex={view === id ? 0 : -1}
              onClick={() => onView(id)}
              onKeyDown={(e) => {
                const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
                if (!step) return;
                const next = TABS[(i + step + TABS.length) % TABS.length][0];
                onView(next);
                document.getElementById(`cs-tab-${next}`)?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          className="cs-scroll"
          id="cs-view"
          role="tabpanel"
          aria-labelledby={`cs-tab-${view}`}
          tabIndex={-1}
        >
          {view === 'tree' &&
            (small ? (
              <BranchList sim={sim} onSwitch={onSwitch} onVisit={onVisit} />
            ) : (
              <Tree sim={sim} onSwitch={onSwitch} onVisit={onVisit} />
            ))}
          {view === 'compare' &&
            (timelines.length > 1 ? (
              <Compare
                key={pair.join()}
                sim={sim}
                ai={ai}
                pair={pair}
                onPair={setPair}
                onVisit={onVisit}
              />
            ) : (
              <p className="cs-quiet">
                There is one timeline so far. Create a branch, change something in it, and the two
                futures can be compared here.
              </p>
            ))}
          {view === 'export' && <Export sim={sim} />}
        </div>
      </div>
    </Dialog>
  );
}
