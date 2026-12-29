/** Naming, telling apart and creating timelines. */
import { Check, GitBranch, Pencil, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Dialog from '../../components/common/Dialog';
import { NAME_LIMIT, TIMELINE_IDS, isMidMinute, titleOf } from '../sim/branches';
import { clock, dayAndTime, longDate } from '../sim/calendar';
import type { Simulation, Timeline } from '../sim/simulation';
import type { BranchOffer } from './useBranching';
import { useBranching } from './useBranching';
import Glass from './Glass';
import { colourOf, useSim } from './useSim';

/** The letter in its colour, so that a colour never has to be recognised by itself. */
export const Letter = ({ id }: { id: string }) => (
  <i className="cs-letter" style={{ borderColor: colourOf(id) }}>
    {id}
  </i>
);
export const BranchTitle = ({ t }: { t: Timeline }) => (
  <b className="cs-branch-name">{t.name ?? `Timeline ${t.id}`}</b>
);

export function RenameForm({
  sim,
  t,
  onDone,
}: {
  sim: Simulation;
  t: Timeline;
  onDone: () => void;
}) {
  const [name, setName] = useState(t.name ?? '');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.select(), []);
  return (
    <form
      className="cs-rename"
      onSubmit={(e) => {
        e.preventDefault();
        sim.rename(t.id, name);
        onDone();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        // Only the field closes, not the panel or dialog around it.
        e.preventDefault();
        e.stopPropagation();
        onDone();
      }}
    >
      <Letter id={t.id} />
      <input
        ref={field}
        value={name}
        maxLength={NAME_LIMIT}
        placeholder={`Timeline ${t.id}`}
        aria-label={`Name of timeline ${t.id}`}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="cs-icon" aria-label="Keep this name">
        <Check aria-hidden="true" />
      </button>
      <button type="button" className="cs-icon" onClick={onDone} aria-label="Cancel renaming">
        <X aria-hidden="true" />
      </button>
    </form>
  );
}
export const RenameButton = ({ t, onClick }: { t: Timeline; onClick: () => void }) => (
  <button
    type="button"
    className="cs-icon"
    onClick={onClick}
    aria-label={`Rename timeline ${t.id}`}
    title="Rename"
  >
    <Pencil aria-hidden="true" />
  </button>
);

export function BranchDialog({
  sim,
  offer,
  onClose,
  onCreated,
}: {
  sim: Simulation;
  offer: Required<Pick<BranchOffer, 'from' | 'minute'>> & BranchOffer;
  onClose: () => void;
  onCreated: (id: string, from: Timeline) => void;
}) {
  const [name, setName] = useState('');
  const { minute, snapshot, then } = offer;
  const from = sim.timelineById(offer.from)!;
  const next = TIMELINE_IDS[sim.world.timelines.length];
  const later = minute < from.head;
  return (
    <Dialog label="Create branch here" className="cs-modal" onClose={onClose}>
      <form
        className="glass cs-sheet cs-form"
        onSubmit={(e) => {
          e.preventDefault();
          const id = sim.branch({ name, from: offer.from, minute, snapshot });
          if (!id) return;
          onClose();
          onCreated(id, from);
          then?.();
        }}
      >
        <h2>Create branch here</h2>
        <p>
          {then ? 'This moment is in the past, and what happened stays as it was. ' : ''}
          The new timeline begins on <b>{dayAndTime(minute)}</b> ({longDate(minute)}) with
          everything that had happened in <b>{titleOf(from)}</b> by then.
          {later && ` ${titleOf(from)} keeps its own future, up to ${dayAndTime(from.head)}.`}
          {then && ' Your change is made in the new timeline.'}
        </p>
        {snapshot && isMidMinute(from, snapshot) && (
          <p className="cs-quiet">
            This snapshot was taken just before another change at {clock(minute)}. The branch begins
            without that change.
          </p>
        )}
        {next ? (
          <label>
            Name (optional)
            <input
              autoFocus
              value={name}
              maxLength={NAME_LIMIT}
              placeholder={`Timeline ${next}`}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        ) : (
          <p role="alert">All {TIMELINE_IDS.length} timelines are in use.</p>
        )}
        <div className="cs-row">
          <button type="button" className="cs-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="cs-btn cs-btn--main" disabled={!next}>
            <GitBranch aria-hidden="true" /> Create branch
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Says which past is on show, for as long as it is, with the way out and the way on. */
export function PastBanner({ sim, onReturn }: { sim: Simulation; onReturn: () => void }) {
  useSim(sim);
  const branch = useBranching();
  if (sim.atPresent) return null;
  return (
    <Glass className="cs-past" role="group" aria-label="Viewing the past">
      <p>
        <span>Viewing the past</span>
        <b>{dayAndTime(sim.state.minute)}</b>
        <span className="cs-past__line">
          <Letter id={sim.timeline.id} />
          <BranchTitle t={sim.timeline} />
        </span>
      </p>
      <div>
        <button type="button" className="cs-btn" onClick={() => branch()}>
          <GitBranch aria-hidden="true" /> Create branch here
        </button>
        <button type="button" className="cs-btn" onClick={onReturn}>
          Return to latest
        </button>
      </div>
    </Glass>
  );
}
