/** Conversations and relationships: the panel, the profile tab and the network. */
import { MessagesSquare, Network, X } from 'lucide-react';
import { useState } from 'react';
import Dialog from '../../components/common/Dialog';
import { personById, type PersonId } from '../../data/people';
import { clock, dayOf } from '../sim/calendar';
import { agentOf } from '../sim/engine';
import { TOPIC_LABEL, changeFor, mood, stageOf, tieOf, type Tie } from '../sim/social';
import type { Simulation } from '../sim/simulation';
import { SourceTag } from './AiParts';
import Face from './Face';
import { useSim } from './useSim';

export type Pair = [PersonId, PersonId];
export type Opened = { pair: Pair; talk?: string };

const name = (id: PersonId) => personById(id).name;
const when = (minute: number) => `Day ${dayOf(minute)}, ${clock(minute)}`;
const COLOUR = {
  strong: '#12a866',
  positive: '#00b8d4',
  neutral: '#8a98a5',
  tension: '#e8892b',
  rivalry: '#d93a3a',
} as const;
const MOOD_LABEL = {
  strong: 'Strong friendship',
  positive: 'Positive',
  neutral: 'Neutral',
  tension: 'Tension',
  rivalry: 'Rivalry',
} as const;

function Scores({ tie }: { tie: Tie }) {
  return (
    <dl className="cs-scores">
      {(
        [
          ['Friendship', tie.friendship, '#12a866'],
          ['Trust', tie.trust, '#00b8d4'],
          ['Familiarity', tie.familiarity, '#8650f7'],
          ['Conflict', tie.conflict, '#e8892b'],
        ] as const
      ).map(([label, value, colour]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            <span className="cs-bar" aria-hidden="true">
              <span style={{ width: `${value}%`, background: colour }} />
            </span>
            {Math.round(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function ConversationDialog({
  sim,
  opened,
  onClose,
}: {
  sim: Simulation;
  opened: Opened;
  onClose: () => void;
}) {
  useSim(sim);
  const [chosen, setChosen] = useState(opened.talk);
  const [a, b] = opened.pair;
  const history = sim.conversations().filter((t) => t.with.includes(a) && t.with.includes(b));
  const talk = history.find((t) => t.id === chosen) ?? history[0];
  const tie = tieOf(sim.state, a, b);
  const change = talk && changeFor(talk.tone, talk.topic);
  return (
    <Dialog label={`${name(a)} and ${name(b)}`} className="cs-modal" onClose={onClose}>
      <div className="glass cs-sheet cs-convo">
        <header>
          <span className="cs-pairfaces">
            <Face id={a} />
            <Face id={b} />
          </span>
          <div>
            <h2>
              {name(a)} &amp; {name(b)}
            </h2>
            <p className="cs-quiet">
              {stageOf(tie)} · {MOOD_LABEL[mood(tie)]}
            </p>
          </div>
          <button type="button" className="cs-icon" onClick={onClose} aria-label="Close">
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="cs-scroll">
          {talk ? (
            <>
              <p>
                <SourceTag source={talk.source} /> <b>{TOPIC_LABEL[talk.topic]}</b>{' '}
                <span className="cs-quiet">{when(talk.minute)}</span>
              </p>
              <ol className="cs-lines">
                {talk.lines.map((l, i) => (
                  <li key={i} data-side={l.who === a ? 'left' : 'right'}>
                    <b>{name(l.who)}</b> {l.text}
                  </li>
                ))}
              </ol>
              {change && (
                <p className="cs-change">
                  Friendship {signed(change.friendship)} · Trust {signed(change.trust)} ·
                  Familiarity {signed(change.familiarity)} · Conflict {signed(change.conflict)}
                </p>
              )}
            </>
          ) : (
            <p className="cs-quiet">They have not had a conversation yet.</p>
          )}
          <Scores tie={tie} />
          {tie.shared.length > 0 && (
            <>
              <h3>Shared experiences</h3>
              <ol className="cs-list">
                {tie.shared.map((s, i) => (
                  <li key={i}>
                    <time>{when(s.minute)}</time> {s.text}
                  </li>
                ))}
              </ol>
            </>
          )}
          {history.length > 1 && (
            <>
              <h3>Conversation history</h3>
              <ul className="cs-history">
                {history.map((t) => (
                  <li key={t.id}>
                    <button type="button" aria-current={t === talk} onClick={() => setChosen(t.id)}>
                      {when(t.minute)} · {TOPIC_LABEL[t.topic]}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}

/** Everyone this resident has something with, closest first. */
export function RelationshipsTab({
  sim,
  id,
  onOpen,
  onNetwork,
}: {
  sim: Simulation;
  id: PersonId;
  onOpen: (o: Opened) => void;
  onNetwork: () => void;
}) {
  const talks = sim.conversations().filter((t) => t.with.includes(id));
  const others = sim.state.agents
    .filter((r) => r.id !== id)
    .map((r) => ({ id: r.id, tie: tieOf(sim.state, id, r.id) }))
    .filter((o) => o.tie.familiarity > 0)
    .sort((p, q) => q.tie.friendship - p.tie.friendship);
  const conflicts = others.filter((o) => o.tie.conflict >= 25);
  const memories = agentOf(sim.state, id)
    .memories.filter((m) => m.related.length)
    .slice(0, 5);
  return (
    <div className="cs-rel">
      <button type="button" className="cs-btn" onClick={onNetwork}>
        <Network aria-hidden="true" /> Social network
      </button>
      <h3>Closest first</h3>
      <ul className="cs-ties">
        {others.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => onOpen({ pair: [id, o.id] })}>
              <Face id={o.id} />
              <span>
                <b>{name(o.id)}</b>
                <small>
                  <i style={{ background: COLOUR[mood(o.tie)] }} aria-hidden="true" />
                  {stageOf(o.tie)} · trust {Math.round(o.tie.trust)}
                </small>
                <span className="cs-bar" aria-hidden="true">
                  <span
                    style={{ width: `${o.tie.friendship}%`, background: COLOUR[mood(o.tie)] }}
                  />
                </span>
              </span>
              <span className="cs-mini">
                <span className="sr-only">Friendship </span>
                {Math.round(o.tie.friendship)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <h3>Conflicts</h3>
      <p className="cs-quiet">
        {conflicts.length ? conflicts.map((o) => name(o.id)).join(', ') : 'None.'}
      </p>
      <h3>Recent conversations</h3>
      {talks.length ? (
        <ul className="cs-history">
          {talks.slice(0, 5).map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => onOpen({ pair: t.with, talk: t.id })}>
                {when(t.minute)} · {name(t.with[0] === id ? t.with[1] : t.with[0])} ·{' '}
                {TOPIC_LABEL[t.topic]}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cs-quiet">No conversations yet.</p>
      )}
      <h3>Shared memories</h3>
      <ol className="cs-list">
        {memories.map((m) => (
          <li key={m.id}>
            <time>Day {dayOf(m.minute)}</time> {m.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Everyone's portrait in a ring, joined by how things stand between them. */
export function NetworkDialog({
  sim,
  onOpen,
  onClose,
}: {
  sim: Simulation;
  onOpen: (o: Opened) => void;
  onClose: () => void;
}) {
  useSim(sim);
  const people = sim.state.agents;
  const at = people.map((_, i) => {
    const angle = (i / people.length) * Math.PI * 2 - Math.PI / 2;
    return { x: 50 + Math.cos(angle) * 40, y: 50 + Math.sin(angle) * 40 };
  });
  const edges = people
    .flatMap((a, i) =>
      people.slice(i + 1).map((b, k) => ({
        a: a.id,
        b: b.id,
        p: at[i],
        q: at[i + 1 + k],
        tie: tieOf(sim.state, a.id, b.id),
      }))
    )
    .filter((e) => e.tie.familiarity > 0);
  return (
    <Dialog label="Social network" className="cs-modal" onClose={onClose}>
      <div className="glass cs-sheet cs-network">
        <header>
          <h2>Social network</h2>
          <button type="button" className="cs-icon" onClick={onClose} aria-label="Close">
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="cs-graph">
          <svg viewBox="0 0 100 100">
            {edges.map((e) => {
              const open = () => onOpen({ pair: [e.a, e.b] });
              const line = { x1: e.p.x, y1: e.p.y, x2: e.q.x, y2: e.q.y };
              return (
                <g
                  key={`${e.a}${e.b}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${name(e.a)} and ${name(e.b)}: ${MOOD_LABEL[mood(e.tie)]}`}
                  onClick={open}
                  onKeyDown={(k) => {
                    if (k.key !== 'Enter' && k.key !== ' ') return;
                    k.preventDefault();
                    open();
                  }}
                >
                  <line {...line} className="cs-hit" />
                  <line
                    {...line}
                    stroke={COLOUR[mood(e.tie)]}
                    strokeWidth={0.35 + e.tie.familiarity / 110}
                  />
                </g>
              );
            })}
          </svg>
          {people.map((r, i) => (
            <span
              key={r.id}
              className="cs-node"
              style={{ left: `${at[i].x}%`, top: `${at[i].y}%` }}
            >
              <Face id={r.id} />
              <small>{name(r.id)}</small>
            </span>
          ))}
        </div>
        <ul className="cs-key">
          {(Object.keys(COLOUR) as (keyof typeof COLOUR)[]).map((k) => (
            <li key={k}>
              <i style={{ background: COLOUR[k] }} aria-hidden="true" />
              {MOOD_LABEL[k]}
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}

/** Who is talking right now; each opens the conversation. */
export function Talking({ sim, onOpen }: { sim: Simulation; onOpen: (id: string) => void }) {
  useSim(sim);
  const running = sim.state.agents.filter((a) => a.talk && a.id < a.talk.with);
  if (!running.length) return null;
  return (
    <div className="cs-talking">
      {running.map((a) => (
        <button key={a.id} type="button" className="glass" onClick={() => onOpen(a.talk!.id)}>
          <MessagesSquare aria-hidden="true" /> {name(a.id)} &amp; {name(a.talk!.with)} are talking
        </button>
      ))}
    </div>
  );
}
