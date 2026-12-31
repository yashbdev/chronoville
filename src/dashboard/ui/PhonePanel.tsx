/** The visitor's telephone: who rang, whom they rang, what was written, and whom to ring. */
import { MessageCircle, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing } from 'lucide-react';
import { useState } from 'react';
import { personById, type PersonId } from '../../data/people';
import { clock, dayOf } from '../sim/calendar';
import type { Call } from '../sim/calls';
import { agentOf } from '../sim/engine';
import type { Simulation } from '../sim/simulation';
import { dial } from './dial';
import SoonCall from './SoonCall';
import { features } from '../features';
import Face from './Face';
import Panel from './Panel';
import { useSim } from './useSim';

const TABS = [
  ['all', 'All'],
  ['in', 'Incoming'],
  ['out', 'Outgoing'],
  ['missed', 'Missed'],
  ['messages', 'Messages'],
  ['people', 'Contacts'],
  ['town', 'Around town'],
] as const;
type Tab = (typeof TABS)[number][0];

const when = (minute: number) => `Day ${dayOf(minute)}, ${clock(minute)}`;

function outcomeText(c: Call) {
  if (c.outcome === undefined) return c.answered === undefined ? 'Ringing' : 'On now';
  if (c.outcome !== 'answered')
    return { declined: 'Declined', missed: 'Missed', busy: 'Line busy' }[c.outcome];
  const minutes = (c.ended ?? 0) - (c.answered ?? 0);
  return c.by === 'text' ? 'Replied' : minutes < 1 ? 'Under a minute' : `${minutes} min`;
}

export function PhonePanel({
  sim,
  onClose,
  onChat,
}: {
  sim: Simulation;
  onClose: () => void;
  onChat: (id: PersonId) => void;
}) {
  useSim(sim);
  const [tab, setTab] = useState<Tab>('all');
  const [said, setSaid] = useState('');
  const present = sim.atPresent;
  const ring = (id: PersonId) => setSaid(dial(sim, id));
  const calls = [...(sim.state.calls ?? [])].reverse();
  const mine = calls.filter((c) => c.from === 'you' || c.to === 'you');
  const shown = {
    all: mine,
    in: mine.filter((c) => c.to === 'you'),
    out: mine.filter((c) => c.from === 'you'),
    missed: mine.filter((c) => c.to === 'you' && c.outcome === 'missed'),
    town: calls.filter((c) => c.from !== 'you' && c.to !== 'you'),
    messages: [],
    people: [],
  }[tab] as Call[];
  const threads = sim.state.agents
    .map(({ id }) => ({ id, chats: sim.chatsWith(id) }))
    .filter((t) => t.chats.length)
    .sort((a, b) => b.chats.at(-1)!.minute - a.chats.at(-1)!.minute);

  // Rung while calls are not offered: what they had to say is in the chat.
  const asMessage = (c: Call) =>
    c.to === 'you' && sim.chatsWith(c.from as PersonId).some((m) => m.call === c.id && !c.answered);

  const callButton = (id: PersonId, label: string) =>
    !features.voiceCalling ? (
      <SoonCall name={personById(id).name} />
    ) : (
      <button
        type="button"
        className="cs-icon"
        disabled={!present}
        aria-label={`${label} ${personById(id).name}`}
        title={label}
        onClick={() => ring(id)}
      >
        <Phone aria-hidden="true" />
      </button>
    );

  return (
    <Panel title="Phone" note="Calls and messages in the town" onClose={onClose}>
      <div className="cs-row" role="group" aria-label="Show">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`cs-btn cs-chip${tab === id ? ' is-on' : ''}`}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="cs-quiet" role="status" hidden={!said}>
        {said}
      </p>
      {tab === 'people' ? (
        <ul className="cs-calls">
          {sim.state.agents.map((a) => (
            <li key={a.id}>
              <Face id={a.id} />
              <p>
                <b>{personById(a.id).name}</b>
                <span>{agentOf(sim.state, a.id).activity}</span>
              </p>
              <button
                type="button"
                className="cs-icon"
                aria-label={`Message ${personById(a.id).name}`}
                title="Message"
                onClick={() => onChat(a.id)}
              >
                <MessageCircle aria-hidden="true" />
              </button>
              {callButton(a.id, 'Call')}
            </li>
          ))}
        </ul>
      ) : tab === 'messages' ? (
        <ul className="cs-calls">
          {threads.map(({ id, chats }) => (
            <li key={id}>
              <Face id={id} />
              <p>
                <b>{personById(id).name}</b>
                <span>
                  {chats.at(-1)!.from === 'you' ? 'You: ' : ''}
                  {chats.at(-1)!.text}
                </span>
                <time>
                  {when(chats.at(-1)!.minute)} · {chats.length} messages
                </time>
              </p>
              <button
                type="button"
                className="cs-icon"
                aria-label={`Open messages with ${personById(id).name}`}
                title="Open"
                onClick={() => onChat(id)}
              >
                <MessageCircle aria-hidden="true" />
              </button>
            </li>
          ))}
          {!threads.length && <li className="cs-quiet">No messages yet.</li>}
        </ul>
      ) : (
        <ul className="cs-calls">
          {shown.map((c) => {
            const other = (c.from === 'you' ? c.to : c.from) as PersonId;
            const Way = asMessage(c)
              ? MessageCircle
              : c.outcome === 'missed'
                ? PhoneMissed
                : c.from === 'you'
                  ? PhoneOutgoing
                  : PhoneIncoming;
            const town = tab === 'town';
            return (
              <li key={c.id} data-outcome={c.outcome}>
                <Face id={other} />
                <p>
                  <b>
                    <Way aria-hidden="true" /> {personById(other).name}
                    {town && ` → ${personById(c.to as PersonId).name}`}
                  </b>
                  <span>{c.gist}</span>
                  <time>
                    {when(c.minute)} · {asMessage(c) ? 'Sent as a message' : outcomeText(c)}
                    {c.by === 'text' && ' · message'}
                  </time>
                </p>
                {!town && c.ended !== undefined && callButton(other, 'Call back')}
              </li>
            );
          })}
          {!shown.length && <li className="cs-quiet">Nothing here yet.</li>}
        </ul>
      )}
    </Panel>
  );
}
