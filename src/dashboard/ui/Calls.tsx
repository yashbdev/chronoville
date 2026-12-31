/** The visitor's side of the telephone: a call coming in, and the one they are on. */
import { Phone, PhoneOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { personById, type PersonId } from '../../data/people';
import { openingLine } from '../ai/callLines';
import { langOf, saysNoLanguage } from '../ai/command';
import type { AiService } from '../ai/service';
import { features } from '../features';
import { liveCall, type Call } from '../sim/calls';
import { agentOf } from '../sim/engine';
import type { Simulation } from '../sim/simulation';
import { ChatDialog } from './AiParts';
import Face from './Face';
import Dialog from '../../components/common/Dialog';
import { useSim } from './useSim';

/** Real time a call rings on screen before it counts as missed, and between two that do. */
const RINGS = 30_000;
const APART = 60_000;
/** Real time “Calling…” is shown, so that a call visibly connects. */
const DIALING = 1600;

const langFor = (sim: Simulation, who: PersonId) => {
  const last = sim
    .chatsWith(who)
    .filter((c) => c.from === 'you' && !saysNoLanguage(c.text))
    .at(-1);
  return last ? langOf(last.text) : 'en';
};

/** When the telephone last rang on screen. */
let lastShown = -Infinity;

function Incoming({
  sim,
  call,
  allowed,
  onAnswer,
}: {
  sim: Simulation;
  call: Call;
  allowed: boolean;
  onAnswer: () => void;
}) {
  const who = call.from as PersonId;
  const r = personById(who);
  // Turned off, or too soon after the last one: it goes straight to the missed calls.
  // One that was asked for always rings.
  const [shown] = useState(
    () => call.reason === 'promised' || (allowed && performance.now() - lastShown >= APART)
  );
  useEffect(() => {
    if (!shown) {
      sim.phone({ do: 'miss', id: call.id });
      return;
    }
    lastShown = performance.now();
    const timer = setTimeout(() => sim.phone({ do: 'miss', id: call.id }), RINGS);
    return () => clearTimeout(timer);
  }, [sim, call.id, shown]);
  if (!shown) return null;
  const decline = () => sim.phone({ do: 'decline', id: call.id });
  return (
    <Dialog
      label={`${r.name} is calling`}
      className="cs-modal cs-ringing"
      onClose={decline}
      onBackdrop={() => {}}
    >
      <div className="cs-incoming glass">
        <Face id={who} large />
        <h2>{r.name}</h2>
        <p>Incoming call</p>
        <p className="cs-quiet">{call.gist}</p>
        <div>
          <button type="button" className="cs-call cs-call--no" onClick={decline}>
            <PhoneOff aria-hidden="true" /> Decline
          </button>
          <button
            type="button"
            className="cs-call cs-call--yes"
            onClick={() => {
              onAnswer();
              sim.phone({ do: 'answer', id: call.id });
            }}
          >
            <Phone aria-hidden="true" /> Answer
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function OnCall({
  sim,
  ai,
  call,
  onFollow,
}: {
  sim: Simulation;
  ai: AiService;
  call: Call;
  onFollow: (id: PersonId) => void;
}) {
  const who = (call.from === 'you' ? call.to : call.from) as PersonId;
  const [dialing, setDialing] = useState(
    call.from === 'you' && !sim.chatsWith(who).some((c) => c.call === call.id)
  );
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const greet = () => {
      setDialing(false);
      if (sim.atPresent && !sim.chatsWith(who).some((c) => c.call === call.id))
        sim.say({
          who,
          from: 'them',
          source: 'rules',
          text: openingLine(call, who, langFor(sim, who)),
        });
    };
    const timer = setTimeout(greet, call.from === 'you' ? DIALING : 0);
    return () => clearTimeout(timer);
  }, [sim, who, call]);
  useEffect(() => {
    if (dialing) return;
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(tick);
  }, [dialing]);
  const end = () => {
    const about = sim
      .chatsWith(who)
      .filter((c) => c.call === call.id && c.from === 'you')
      .at(-1)?.text;
    sim.phone({ do: 'end', id: call.id, ...(about && { about }) });
  };
  const elapsed = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <ChatDialog
      sim={sim}
      ai={ai}
      id={who}
      call={{
        status: dialing ? 'Calling…' : `On call · ${elapsed}`,
        mood: agentOf(sim.state, who).activity,
        end,
      }}
      onClose={end}
      onFollow={(id) => {
        end();
        onFollow(id);
      }}
    />
  );
}

/** Calls not being offered, whoever rings writes instead, and a call left open in a save ends. */
function InWriting({
  sim,
  call,
  onNotice,
}: {
  sim: Simulation;
  call: Call;
  onNotice: (text: string) => void;
}) {
  useEffect(() => {
    if (call.answered !== undefined) return void sim.phone({ do: 'end', id: call.id });
    if (call.to !== 'you') return;
    const who = call.from as PersonId;
    // Once, however often this is run for the same ring.
    if (!sim.chatsWith(who).some((c) => c.call === call.id)) {
      const text = openingLine(call, who, langFor(sim, who));
      sim.say({ who, from: 'them', source: 'rules', text, call: call.id });
      onNotice(`${personById(who).name} sent you a message.`);
    }
    sim.phone({ do: 'miss', id: call.id });
  }, [sim, call, onNotice]);
  return null;
}

/** A written chat. A call takes its place: there is one conversation at a time. */
export function SideChat(props: Parameters<typeof ChatDialog>[0]) {
  useSim(props.sim);
  const call = liveCall(props.sim.state, 'you');
  const busy = features.voiceCalling && call?.answered !== undefined && props.sim.atPresent;
  const { onClose } = props;
  useEffect(() => {
    if (busy) onClose();
  }, [busy, onClose]);
  return busy ? null : <ChatDialog {...props} />;
}

export function Calls({
  sim,
  ai,
  allowed,
  onFollow,
  onTake,
  onNotice,
}: {
  sim: Simulation;
  ai: AiService;
  allowed: boolean;
  onFollow: (id: PersonId) => void;
  /** A call is taking the screen: whatever else is open over the town gives way. */
  onTake: () => void;
  onNotice: (text: string) => void;
}) {
  useSim(sim);
  const call = liveCall(sim.state, 'you');
  // A moment looked back on is only looked at.
  const on = features.voiceCalling && !!call && call.answered !== undefined && sim.atPresent;
  useEffect(() => {
    if (on) onTake();
  }, [on, onTake]);
  if (!call || !sim.atPresent) return null;
  if (!features.voiceCalling)
    return <InWriting key={call.id} sim={sim} call={call} onNotice={onNotice} />;
  if (call.answered === undefined)
    return call.to === 'you' ? (
      <Incoming key={call.id} sim={sim} call={call} allowed={allowed} onAnswer={onTake} />
    ) : null;
  return <OnCall key={call.id} sim={sim} ai={ai} call={call} onFollow={onFollow} />;
}
