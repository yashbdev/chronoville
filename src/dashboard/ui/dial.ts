import { personById, type PersonId } from '../../data/people';
import { liveCall } from '../sim/calls';
import type { Simulation } from '../sim/simulation';
import { features, VOICE_SOON } from '../features';

/** Rings a resident, and says so if they do not answer. */
export function dial(sim: Simulation, to: PersonId) {
  if (!features.voiceCalling) return VOICE_SOON;
  if (!sim.atPresent) return 'Return to the latest moment to make a call.';
  if (liveCall(sim.state, 'you')) return 'You are already on a call.';
  sim.phone({ do: 'dial', to });
  const call = sim.state.calls?.filter((c) => c.from === 'you' && c.to === to).at(-1);
  const name = personById(to).name;
  if (call?.outcome === 'missed') return `${name} did not pick up: asleep.`;
  if (call?.outcome === 'busy') return `${name}’s line is busy.`;
  return '';
}
