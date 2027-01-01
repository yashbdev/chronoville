/** The Chronoville Daily: one day of this timeline, and the events its stories come from. */
import { ChevronLeft, ChevronRight, Newspaper, RotateCcw, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { MODEL_NAME, NAMED } from '../ai/mode';
import type { AiService } from '../ai/service';
import { DAY, clock, dayAndTime, dayOf, longDate } from '../sim/calendar';
import type { CityEvent } from '../sim/engine';
import { rupees } from '../sim/money';
import { wordingFor, type Story } from '../sim/paper';
import type { Simulation } from '../sim/simulation';
import { SourceTag } from './AiParts';
import Panel from './Panel';
import { useAi, useSim } from './useSim';

function Article({
  story,
  words,
  onLocate,
  onGo,
}: {
  story: Story;
  words?: string;
  onLocate: () => void;
  onGo: () => void;
}) {
  const [open, setOpen] = useState(false);
  const { source, event, headline } = story;
  const { tx } = source;
  return (
    <li className="cs-story">
      <h4>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {headline}
        </button>
      </h4>
      <p>
        {words ? (
          <>
            <SourceTag source="ai" /> {words}
          </>
        ) : (
          source.text
        )}
      </p>
      {open && (
        <div className="cs-source-event">
          <p>
            <b>Source: event {event + 1}</b> in the log of this timeline,{' '}
            {dayAndTime(source.minute)}
          </p>
          <blockquote>{source.text}</blockquote>
          {tx && (
            <p>
              Transaction {tx.id}: {rupees(tx.amount)}
            </p>
          )}
          <div className="cs-row">
            <button type="button" className="cs-btn" onClick={onGo}>
              <RotateCcw aria-hidden="true" /> Go to this moment
            </button>
            {(source.who || source.place) && (
              <button type="button" className="cs-btn" onClick={onLocate}>
                Show in the city
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

export function PaperPanel({
  sim,
  ai,
  onClose,
  onLocate,
  onSeek,
}: {
  sim: Simulation;
  ai: AiService;
  onClose: () => void;
  onLocate: (e: CityEvent) => void;
  onSeek: (minute: number) => void;
}) {
  useSim(sim);
  useAi(ai);
  const today = dayOf(sim.state.minute);
  /** The day being read. Without a choice, it is the latest finished one. */
  const [chosen, setChosen] = useState<number | null>(null);
  const day = Math.min(chosen ?? Math.max(1, today - 1), today);
  const edition = sim.edition(day);
  const words = sim.timeline.papers?.[day];
  const busy = ai.wording.has(day);
  const { worded } = ai;
  return (
    <Panel
      title="Chronoville Daily"
      note={`Timeline ${sim.world.active}, ${longDate((day - 1) * DAY)}`}
      onClose={onClose}
    >
      <nav className="cs-row cs-pages" aria-label="Editions">
        <button
          type="button"
          className="cs-btn"
          disabled={day <= 1}
          onClick={() => setChosen(day - 1)}
          aria-label="Earlier edition"
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <b>
          Day {day}
          {edition.draft && <small> so far, until {clock(sim.state.minute)}</small>}
        </b>
        <button
          type="button"
          className="cs-btn"
          disabled={day >= today}
          onClick={() => setChosen(day + 1)}
          aria-label="Later edition"
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </nav>
      {edition.stories.length ? (
        <ol className="cs-stories">
          {edition.stories.map((s) => (
            <Article
              key={`${sim.world.active}${s.event}`}
              story={s}
              words={wordingFor(words, s)}
              onLocate={() => onLocate(s.source)}
              onGo={() => onSeek(s.source.minute)}
            />
          ))}
        </ol>
      ) : (
        <p className="cs-quiet">A quiet day: nothing out of the ordinary was recorded.</p>
      )}
      {edition.figures.length > 0 && (
        <>
          <h3>The day in figures</h3>
          <dl className="cs-facts">
            {edition.figures.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {ai.mode !== 'rules' && !edition.draft && edition.stories.length > 0 && (
        <div className="cs-books">
          <button
            type="button"
            className="cs-btn"
            disabled={busy || !ai.online}
            onClick={() => void ai.word(day)}
          >
            <Sparkles aria-hidden="true" />
            {busy
              ? 'Writing…'
              : !ai.online
                ? ai.barred
                  ? 'Public AI is off: see Settings'
                  : `${NAMED} is offline`
                : words
                  ? `Word it again with ${MODEL_NAME}`
                  : `Word it with ${MODEL_NAME}`}
          </button>
          {worded?.day === day && (
            <p className="cs-result" role="status" data-ok={worded.kept > 0}>
              {worded.kept} of {worded.of} stories reworded.
              {worded.kept < worded.of &&
                ' The rest stay as recorded, because the model changed a fact or nothing at all.'}
            </p>
          )}
        </div>
      )}
      <p className="cs-quiet">
        {edition.draft
          ? 'Today’s paper is still being written. It is final at midnight.'
          : 'Taken from this day’s recorded events. Later changes and other branches do not alter it.'}
      </p>
    </Panel>
  );
}

export const PaperButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" className="cs-btn" onClick={onClick}>
    <Newspaper aria-hidden="true" /> Chronoville Daily
  </button>
);
