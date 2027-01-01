/** Any two futures at one moment: what differs, the records behind it and why. */
import { ChevronDown, FileText, Lightbulb, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { personById, type PersonId } from '../../data/people';
import { MODEL_NAME, NAMED } from '../ai/mode';
import type { AiService } from '../ai/service';
import { sourceOf } from '../ai/explain';
import { commonOf, titleOf } from '../sim/branches';
import { dayAndTime, longDate } from '../sim/calendar';
import {
  compareAt,
  steps,
  uniqueTo,
  type Comparison,
  type Diff,
  type Own,
  type Payslip,
  type Rec,
  type Side,
} from '../sim/compare';
import { KINDS, explain, explainEvent, keyOf, type Statement } from '../sim/explain';
import { GROUP_IDS, fileName, groupName, summaryOf } from '../sim/export';
import { rupees } from '../sim/money';
import type { Simulation, TimelineId } from '../sim/simulation';
import { SourceTag } from './AiParts';
import { BranchTitle, Letter } from './Branching';
import { download } from './download';
import { useAi, useSim } from './useSim';

type Go = (id: TimelineId, minute: number) => void;

/* ------------------------------- Explanations ------------------------------ */

function Explanation({
  sim,
  ai,
  id,
  c,
  said,
}: {
  sim: Simulation;
  ai: AiService;
  id: string;
  c: Comparison;
  said: Statement[];
}) {
  useSim(sim);
  useAi(ai);
  const key = keyOf(c, id, said);
  const words = sim.world.explained?.find((e) => e.key === key)?.words;
  const done = ai.explaining.get(key);
  const busy = done !== undefined;
  const names = c.sides.flatMap((s) => Object.values(s.state.built ?? {}).map((b) => b.name));
  const reworded = (s: Statement, i: number) =>
    words?.find((w) => w.ref === `${i + 1}:${sourceOf(s, i)}` && w.of === s.text)?.text;
  return (
    <div className="cs-why" role="region" aria-label="Explanation">
      <ul>
        {said.map((s, i) => {
          const text = reworded(s, i);
          return (
            <li key={i} data-kind={s.kind}>
              <b>{KINDS[s.kind]}</b>
              <span>
                {text && <SourceTag source="ai" />} {text ?? s.text}{' '}
                {s.refs.length > 0 && (
                  <code>
                    {s.refs.slice(0, 3).join(', ')}
                    {s.refs.length > 3 && ` and ${s.refs.length - 3} more`}
                  </code>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {ai.mode !== 'rules' && (
        <div className="cs-row">
          <button
            type="button"
            className="cs-btn"
            disabled={busy || !ai.online}
            onClick={() => void ai.explain(key, said, names)}
          >
            <Sparkles aria-hidden="true" />
            {busy
              ? `Writing… ${done} of ${said.length} checked`
              : !ai.online
                ? ai.barred
                  ? 'Public AI is off (see Settings): this is the factual version'
                  : `${NAMED} is offline: this is the factual version`
                : words
                  ? `Say it again with ${MODEL_NAME}`
                  : `Say it more plainly with ${MODEL_NAME}`}
          </button>
        </div>
      )}
      {ai.explained?.key === key && (
        <p className="cs-result" role="status" data-ok={ai.explained.kept > 0}>
          {ai.explained.kept} of {ai.explained.of} sentences reworded.
          {ai.explained.kept < ai.explained.of &&
            ' The others stay factual, because the model’s version did not pass the check of names, amounts, dates and sources.'}
        </p>
      )}
    </div>
  );
}

/* ---------------------------------- Records -------------------------------- */

const Slip = ({ s, side }: { s: Payslip | null; side: Side }) => (
  <div className="cs-slip">
    <h5>
      <Letter id={side.id} /> Payslip{s && <small>{dayAndTime(s.minute)}</small>}
    </h5>
    {s ? (
      <dl>
        {(
          [
            ['Monthly pay', rupees(s.salary)],
            ['Carried in', s.exact ? `${s.carried}/30 of a rupee` : 'Not carried yet then'],
            ['Gross pay', rupees(s.gross)],
            [`Income tax${s.rate ? `, ${s.rate}%` : ''}`, s.rate ? `− ${rupees(s.tax)}` : 'None'],
            ['Take-home pay', rupees(s.net)],
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    ) : (
      <p className="cs-quiet">No payday yet.</p>
    )}
  </div>
);

const same = (a: Rec, b: Rec) => a.minute === b.minute && a.text === b.text;

function RecordList({
  title,
  list,
  onGo,
}: {
  title: string;
  list: Rec[];
  onGo?: (minute: number) => void;
}) {
  const [size, setSize] = useState(6);
  if (!list.length) return null;
  return (
    <div>
      <h5>{title}</h5>
      <ul className="cs-records">
        {list.slice(0, size).map((r, i) => (
          <li key={i}>
            <small>
              {r.minute !== undefined && dayAndTime(r.minute)}
              {r.ref && ` · ${r.ref}`}
              {r.tx && ` · transaction ${r.tx}`}
            </small>
            {r.text}
            {onGo && r.minute !== undefined && (
              <button type="button" className="cs-link" onClick={() => onGo(r.minute!)}>
                Visit this moment
              </button>
            )}
          </li>
        ))}
      </ul>
      {list.length > size && (
        <button type="button" className="cs-btn cs-btn--quiet" onClick={() => setSize(size + 20)}>
          Show {Math.min(20, list.length - size)} more of {list.length}
        </button>
      )}
    </div>
  );
}

function Records({ d, c, onVisit }: { d: Diff; c: Comparison; onVisit: Go }) {
  const [p, q] = d.records;
  const both = p.filter((r) => q.some((o) => same(r, o)));
  const own = [p, q].map((list) => list.filter((r) => !both.some((o) => same(r, o))));
  return (
    <div className="cs-evidence">
      {d.payslips && (
        <div className="cs-slips">
          {d.payslips.map((s, i) => (
            <Slip key={i} s={s} side={c.sides[i]} />
          ))}
        </div>
      )}
      {own.map((list, i) => (
        <RecordList
          key={i}
          title={`Only in ${titleOf(c.sides[i].t)}`}
          list={list}
          onGo={(minute) => onVisit(c.sides[i].id, minute)}
        />
      ))}
      <RecordList title="The same in both since they parted" list={both} />
      {!d.payslips && !p.length && !q.length && (
        <p className="cs-quiet">
          A total worked out from all residents. It has no single event behind it.
        </p>
      )}
    </div>
  );
}

/* -------------------------------- Differences ------------------------------ */

function Difference({
  sim,
  ai,
  c,
  d,
  onVisit,
}: {
  sim: Simulation;
  ai: AiService;
  c: Comparison;
  d: Diff;
  onVisit: Go;
}) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState(false);
  return (
    <li className="cs-diff" data-open={open}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="cs-diff__what">{d.label}</span>
        <span>
          <Letter id={c.sides[0].id} /> {d.a}
        </span>
        <span>
          <Letter id={c.sides[1].id} /> {d.b}
        </span>
        <span className="cs-diff__gap">{d.gap}</span>
        <ChevronDown aria-hidden="true" className={open ? 'is-up' : ''} />
      </button>
      {open && (
        <div className="cs-diff__more">
          <Records d={d} c={c} onVisit={onVisit} />
          <button type="button" className="cs-btn" aria-expanded={why} onClick={() => setWhy(!why)}>
            <Lightbulb aria-hidden="true" /> Explain this difference
          </button>
          {why && <Explanation sim={sim} ai={ai} id={d.id} c={c} said={explain(sim.world, c, d)} />}
        </div>
      )}
    </li>
  );
}

function Unique({
  sim,
  ai,
  c,
  side,
  onVisit,
}: {
  sim: Simulation;
  ai: AiService;
  c: Comparison;
  side: Side;
  onVisit: Go;
}) {
  const [size, setSize] = useState(8);
  const [open, setOpen] = useState<number | null>(null);
  const { notable, others } = uniqueTo(side);
  const list = [...notable].reverse();
  const row = (o: Own) => (
    <li key={o.n} className="cs-diff" data-open={open === o.n}>
      <button
        type="button"
        aria-expanded={open === o.n}
        onClick={() => setOpen(open === o.n ? null : o.n)}
      >
        <span className="cs-diff__event">
          <small>
            {dayAndTime(o.event.minute)} · {o.ref}
          </small>
          {o.event.text}
        </span>
        <ChevronDown aria-hidden="true" className={open === o.n ? 'is-up' : ''} />
      </button>
      {open === o.n && (
        <div className="cs-diff__more">
          <button type="button" className="cs-btn" onClick={() => onVisit(side.id, o.event.minute)}>
            Visit this moment in {side.id}
          </button>
          <Explanation
            sim={sim}
            ai={ai}
            id={`event:${o.ref}`}
            c={c}
            said={explainEvent(c, side, o)}
          />
        </div>
      )}
    </li>
  );
  return (
    <section className="cs-unique" aria-label={`Events only in ${titleOf(side.t)}`}>
      <h4>
        <Letter id={side.id} /> Only in <BranchTitle t={side.t} />
      </h4>
      {list.length ? (
        <ul>{list.slice(0, size).map(row)}</ul>
      ) : (
        <p className="cs-quiet">No notable events of its own up to this moment.</p>
      )}
      {list.length > size && (
        <button type="button" className="cs-btn cs-btn--quiet" onClick={() => setSize(size + 20)}>
          Show earlier events
        </button>
      )}
      {others > 0 && (
        <p className="cs-quiet">
          {others} smaller {others === 1 ? 'event' : 'events'}, such as walks and tax payments,{' '}
          {others === 1 ? 'is' : 'are'} in the export.
        </p>
      )}
    </section>
  );
}

/** Differences of people come together under their names, those the visitor's changes hit first. */
function byPerson(diffs: Diff[]) {
  const people = new Map<PersonId, Diff[]>();
  for (const d of diffs) people.set(d.who!, [...(people.get(d.who!) ?? []), d]);
  const pay = (list: Diff[]) => Number(list.some((d) => !/^(tax|net|savings):/.test(d.id)));
  return [...people].sort((a, b) => pay(b[1]) - pay(a[1]));
}

export default function Compare({
  sim,
  ai,
  pair,
  onPair,
  onVisit,
}: {
  sim: Simulation;
  ai: AiService;
  pair: [TimelineId, TimelineId];
  onPair: (pair: [TimelineId, TimelineId]) => void;
  onVisit: Go;
}) {
  useSim(sim);
  const [a, b] = pair;
  const { world } = sim;
  const [left, right] = pair.map((id) => sim.timelineById(id)!);
  /** The moment asked for. It stays put while the city runs on. */
  const [wanted, setWanted] = useState(sim.state.minute);
  const [all, setAll] = useState(false);
  const latest = Math.min(left.head, right.head);
  const key = [left, right]
    .map((t) => `${t.id}${t.log.length}.${t.commands.length}.${Math.min(t.head, wanted)}`)
    .join();
  const c = useMemo(
    () => compareAt(world, a, b, wanted),
    // The comparison is read from the two timelines, which change only as `key` does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [world, a, b, wanted, key]
  );
  const behind = [left, right].filter((t) => t.head < wanted);
  const common = commonOf(world, a, b);
  const parent = sim.timelineById(common.id)!;
  const apart = c.minute >= common.minute;
  const now = sim.state.minute;

  const pick = (side: 0 | 1) => (
    <label>
      {side ? 'Second future' : 'First future'}
      <select
        value={pair[side]}
        onChange={(e) => onPair(side ? [a, e.target.value] : [e.target.value, b])}
      >
        {world.timelines.map((t) => (
          <option key={t.id} value={t.id} disabled={t.id === pair[side ? 0 : 1]}>
            {t.name ? `${t.id}: ${t.name}` : `Timeline ${t.id}`}
          </option>
        ))}
      </select>
    </label>
  );
  const people = byPerson(c.diffs.filter((d) => d.group === 'work'));
  const row = (d: Diff) => (
    <Difference
      key={`${a}${b}${c.minute}${d.id}`}
      sim={sim}
      ai={ai}
      c={c}
      d={d}
      onVisit={onVisit}
    />
  );
  return (
    <div className="cs-futures">
      <div className="cs-books cs-futures__pick">
        <div className="cs-row">
          {pick(0)}
          {pick(1)}
        </div>
      </div>

      <section className="cs-moment" aria-label="Moment of comparison">
        <p>
          Both at <b>{dayAndTime(c.minute)}</b>, {longDate(c.minute)}
        </p>
        {behind.length > 0 && (
          <p className="cs-result" data-ok="false" role="status">
            {behind.map(titleOf).join(' and ')} {behind.length > 1 ? 'have' : 'has'} not reached{' '}
            {dayAndTime(wanted)}, so this is the latest moment both have lived.
          </p>
        )}
        <div className="cs-row">
          {behind.map((t) => (
            <button
              key={t.id}
              type="button"
              className="cs-btn"
              onClick={() => sim.liveOn(t.id, wanted)}
            >
              Live {t.id} on to {dayAndTime(wanted)}
            </button>
          ))}
          <button
            type="button"
            className="cs-btn"
            disabled={wanted === latest}
            onClick={() => setWanted(latest)}
          >
            Latest shared: {dayAndTime(latest)}
          </button>
          <button
            type="button"
            className="cs-btn"
            disabled={wanted === now}
            onClick={() => setWanted(now)}
          >
            Moment on show: {dayAndTime(now)}
          </button>
        </div>
      </section>

      <section className="cs-moment" aria-label="Shared history">
        <h3>Shared history, counted once</h3>
        <p>
          Common ancestor: <Letter id={parent.id} /> <BranchTitle t={parent} />.{' '}
          {common.events.toLocaleString('en-IN')} events up to <b>{dayAndTime(common.minute)}</b>{' '}
          are the same in both and left out below.
        </p>
        <ul>
          {common.forks.map(
            (t) =>
              t && (
                <li key={t.id}>
                  <Letter id={t.id} /> <BranchTitle t={t} /> left {t.parent} on{' '}
                  <b>{dayAndTime(t.from)}</b>
                  {!pair.includes(t.id) &&
                    `, and ${titleOf(sim.timelineById(t === common.forks[0] ? a : b)!)} comes from it`}
                </li>
              )
          )}
        </ul>
        {!apart && (
          <p>At {dayAndTime(c.minute)} the two had not parted yet, so nothing can differ.</p>
        )}
        {c.sides.some((s) => steps(s).length > 0) && (
          <>
            <h4>What set them apart</h4>
            <ul>
              {c.sides.flatMap((s) =>
                steps(s).map((o) => (
                  <li key={s.id + o.n}>
                    <Letter id={s.id} /> {o.event.text.split(': ')[0].split('. ')[0]}{' '}
                    <small>
                      {dayAndTime(o.event.minute)} · {o.ref}
                    </small>
                  </li>
                ))
              )}
            </ul>
          </>
        )}
      </section>

      {GROUP_IDS.map((group) => {
        const list = c.diffs.filter((d) => d.group === group);
        if (!list.length) return null;
        return (
          <section key={group} className="cs-diffs" aria-label={groupName(group)}>
            <h3>{groupName(group)}</h3>
            {group === 'work' ? (
              <>
                {people.slice(0, all ? undefined : 5).map(([who, own]) => (
                  <div key={who}>
                    <h4>{personById(who).name}</h4>
                    <ul>{own.map(row)}</ul>
                  </div>
                ))}
                {people.length > 5 && (
                  <button
                    type="button"
                    className="cs-btn cs-btn--quiet"
                    aria-expanded={all}
                    onClick={() => setAll(!all)}
                  >
                    {all ? 'Show fewer residents' : `Show all ${people.length} residents`}
                  </button>
                )}
              </>
            ) : (
              <ul>{list.map(row)}</ul>
            )}
          </section>
        );
      })}

      {apart && c.same.length > 0 && (
        <section className="cs-moment" aria-label="The same in both">
          <h3>The same in both</h3>
          <ul>
            {c.same.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}

      <div className="cs-uniques">
        {c.sides.map((side) => (
          <Unique
            key={`${side.id}${c.minute}`}
            sim={sim}
            ai={ai}
            c={c}
            side={side}
            onVisit={onVisit}
          />
        ))}
      </div>

      <button
        type="button"
        className="cs-btn"
        onClick={() =>
          download(
            fileName(world, `${a} and ${b} compared`, 'html'),
            summaryOf(world, c),
            'text/html'
          )
        }
      >
        <FileText aria-hidden="true" /> Download this comparison to read
      </button>
    </div>
  );
}
