/**
 * What a resident's telephone is doing at this moment, read from the city's state. It only decides
 * what is drawn; nothing here changes the simulation.
 */
import { agentOf, type Agent } from '../sim/engine';
import type { Simulation } from '../sim/simulation';
import type { PhoneUse } from './phone';

/** Seconds each side of a call speaks before the other takes over. */
const TURN = 3.2;
/** What the lips shape while someone speaks on a call whose words are not shown. */
const SPOKEN = [
  'So how have you been keeping these days?',
  'Yes, I think that would work for me.',
  'Tell me what happened after that.',
  'All right, let us do that then.',
];

export type Shown = { use: PhoneUse; line?: string; listening?: boolean };

export function onThePhone(sim: Simulation, a: Agent, t: number): Shown | null {
  if (!a.phone) {
    // Writing to the visitor, who has their chat open.
    if (sim.chatting?.who !== a.id || a.talk) return null;
    return { use: sim.chatting.typing ? 'type' : 'read' };
  }
  const { mode, ringing, with: other, since, task } = a.phone;
  if (mode === 'text') return { use: ringing ? 'read' : 'type' };
  if (ringing) return { use: 'ring' };
  if (other !== 'you') {
    // Still ringing at the other end: the number first, then the wait with it at the ear.
    const them = agentOf(sim.state, other)?.phone;
    if (them?.task === task && them.ringing)
      return { use: sim.state.minute - since < 1 ? 'type' : 'ear' };
    const turn = Math.floor(t / TURN) + (a.id < other ? 0 : 1);
    return turn % 2
      ? { use: 'ear', listening: true }
      : { use: 'ear', line: SPOKEN[Math.floor(t / TURN / 2) % SPOKEN.length] };
  }
  const call = sim.state.calls?.find((c) => c.id === task);
  if (call?.answered === undefined) return { use: 'ear' };
  // Read aloud, the mouth keeps time with the voice rather than with the words arriving.
  const voice = sim.voiced?.who === a.id ? sim.voiced : null;
  if (voice) return voice.text ? { use: 'ear', line: voice.text } : { use: 'ear', listening: true };
  const last = sim.chatsWith(a.id).at(-1);
  return last?.call === task && last.from === 'them'
    ? { use: 'ear', line: last.text }
    : { use: 'ear', listening: true };
}
