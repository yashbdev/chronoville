/** Job offers at Northstar Labs, and each resident's working life. */
import { Briefcase, FastForward } from 'lucide-react';
import { personById, type PersonId } from '../../data/people';
import type { AiService } from '../ai/service';
import { clock, dayOf } from '../sim/calendar';
import { careerOf, promotionProgress } from '../sim/engine';
import { JOBS, PROMOTION, SHIFT_MINUTES, jobById, type Job, type OfferRecord } from '../sim/jobs';
import type { Simulation } from '../sim/simulation';
import { SourceTag } from './AiParts';
import { useBranching } from './useBranching';
import Face from './Face';
import { rupeesShort, useAi } from './useSim';

const Result = ({ record }: { record: OfferRecord }) => (
  <div className="cs-decision">
    <p>
      <SourceTag source={record.source} /> <b>{record.accept ? 'Accepted' : 'Declined'}</b>
    </p>
    <p>“{record.reason}”</p>
    <time>
      Day {dayOf(record.minute)}, {clock(record.minute)}
    </time>
  </div>
);

function Offer({ sim, ai, job }: { sim: Simulation; ai: AiService; job: Job }) {
  const record = sim.state.offers?.[job.id];
  const now = careerOf(sim.state, job.who);
  const busy = ai.considering.has(job.id);
  const past = !sim.atPresent;
  const branch = useBranching();
  return (
    <li className="cs-offer">
      <p className="cs-offer__who">
        <Face id={job.who} />
        <b>{personById(job.who).name}</b>
      </p>
      <dl>
        {!record?.accept && (
          <>
            <dt>Current</dt>
            <dd>
              {now.title} · {now.employer} · {rupeesShort(now.pay)}/mo
            </dd>
          </>
        )}
        <dt>Offered</dt>
        <dd>
          <b>{job.title}</b> · {job.employer} · {rupeesShort(job.pay)}/mo
        </dd>
        <dt>Hours</dt>
        <dd>{job.hours}</dd>
      </dl>
      {record ? (
        <Result record={record} />
      ) : (
        <>
          <button
            type="button"
            className="cs-btn"
            disabled={busy}
            onClick={() => {
              const make = () => void ai.offer(job.id);
              // In the past, what happened is kept: a branch is offered first.
              if (past) branch({ then: make });
              else make();
            }}
          >
            <Briefcase aria-hidden="true" />
            {busy ? 'Thinking it over…' : past ? 'Branch here and make offer' : 'Make offer'}
          </button>
        </>
      )}
    </li>
  );
}

/** Shown on Northstar Labs once it has opened. */
export function Hiring({ sim, ai }: { sim: Simulation; ai: AiService }) {
  useAi(ai);
  if (!sim.state.projects.company?.opened)
    return <p className="cs-quiet">Job offers begin once Northstar Labs has opened.</p>;
  return (
    <section className="cs-hiring">
      <h3>Job offers</h3>
      <ul>
        {JOBS.filter((job) => !job.requires).map((job) => (
          <Offer key={job.id} sim={sim} ai={ai} job={job} />
        ))}
      </ul>
    </section>
  );
}

/** The criteria, the progress towards them and, once earned, the offer itself. */
function Promotion({ sim, ai }: { sim: Simulation; ai: AiService }) {
  useAi(ai);
  const job = jobById(PROMOTION);
  const record = sim.state.offers?.[job.id];
  const p = promotionProgress(sim.state, job);
  const busy = ai.considering.has(job.id);
  const past = !sim.atPresent;
  const branch = useBranching();
  const from = jobById(job.requires!.job);
  return (
    <div className="cs-offer cs-promotion">
      <h3>Promotion</h3>
      <dl>
        <dt>Role</dt>
        <dd>
          <b>{job.title}</b> · {job.employer}
        </dd>
        <dt>Salary</dt>
        <dd>
          {rupeesShort(job.pay)}/mo
          {!record?.accept && ` (now ${rupeesShort(careerOf(sim.state, job.who).pay)})`}
        </dd>
        <dt>Hours</dt>
        <dd>{job.hours}</dd>
        <dt>Needs</dt>
        <dd>
          {job.requires!.shifts} completed shifts as {from.title} ({SHIFT_MINUTES / 60} hours at
          work counts as one)
        </dd>
      </dl>
      {record ? (
        <Result record={record} />
      ) : (
        <>
          <p className="cs-progress-line">
            <span className="cs-bar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, (p.shifts / p.needed) * 100)}%` }} />
            </span>
            {Math.min(p.shifts, p.needed)} of {p.needed} shifts
          </p>
          {p.eligible ? (
            <button
              type="button"
              className="cs-btn"
              disabled={busy}
              onClick={() => {
                const make = () => void ai.offer(job.id);
                if (past) branch({ then: make });
                else make();
              }}
            >
              <Briefcase aria-hidden="true" />
              {busy ? 'Thinking it over…' : past ? 'Branch here and offer it' : 'Offer promotion'}
            </button>
          ) : (
            <button
              type="button"
              className="cs-btn"
              disabled={past}
              onClick={() => sim.skipUntil((s) => promotionProgress(s, job).eligible)}
            >
              <FastForward aria-hidden="true" />
              {past ? 'Return to the latest moment to skip' : 'Skip ahead until eligible'}
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** A resident's role, employer, pay and hours, and what they said to any offer. */
export function Career({
  sim,
  ai,
  id,
  onEmployer,
}: {
  sim: Simulation;
  ai: AiService;
  id: PersonId;
  onEmployer: () => void;
}) {
  const now = careerOf(sim.state, id);
  const job = JOBS.find((j) => j.who === id);
  const record = job && sim.state.offers?.[job.id];
  const held = sim.state.agents.find((a) => a.id === id)!.job;
  const next = jobById(PROMOTION);
  const onPath = next.who === id && (held?.id === next.requires!.job || held?.id === next.id);
  return (
    <section className="cs-career" aria-label="Work">
      <p>
        <b>{now.title}</b> · {now.employer} · {rupeesShort(now.pay)}/mo
      </p>
      <p className="cs-quiet">{now.hours}</p>
      {held?.paydays ? (
        <p className="cs-quiet">
          Paid at this salary: {rupeesShort(held.paid ?? 0)} over {held.paydays}{' '}
          {held.paydays === 1 ? 'payday' : 'paydays'}
        </p>
      ) : null}
      {onPath && <Promotion sim={sim} ai={ai} />}
      {record && job ? (
        <>
          <p className="cs-quiet">Offer: {job.title}</p>
          <Result record={record} />
        </>
      ) : (
        job &&
        sim.state.projects.company?.opened && (
          <button type="button" className="cs-btn" onClick={onEmployer}>
            <Briefcase aria-hidden="true" /> View job offer
          </button>
        )
      )}
    </section>
  );
}
