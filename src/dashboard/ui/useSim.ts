import { useSyncExternalStore } from 'react';
import type { PersonId } from '../../data/people';
import type { AiService } from '../ai/service';
import type { Simulation, TimelineId } from '../sim/simulation';

/** Re-renders a component a few times a second while the simulation is running. */
export const useSim = (sim: Simulation) => useSyncExternalStore(sim.subscribe, sim.getVersion);

/** Who lives in the city at the time being shown. Re-renders only when that changes. */
export const usePeople = (sim: Simulation) => {
  const names = useSyncExternalStore(sim.subscribe, () =>
    sim.state.agents.map((a) => a.id).join(' ')
  );
  return (id: PersonId) => names.split(' ').includes(id);
};

/** Re-renders when the local model's state changes. */
export const useAi = (ai: AiService) => useSyncExternalStore(ai.subscribe, ai.getVersion);

const COLOURS = [
  '#00c4de',
  '#8650f7',
  '#f0569f',
  '#e8892b',
  '#2fa84f',
  '#3269ed',
  '#c9a100',
  '#d8432f',
];
/** Each timeline's own colour. After eight they come round again, so its letter always stands with it. */
export const colourOf = (id: TimelineId) => COLOURS[(id.charCodeAt(0) - 65) % COLOURS.length];
export const rupeesShort = (n: number) =>
  Math.abs(n) >= 100_000
    ? `₹${(n / 100_000).toFixed(2)} lakh`
    : `₹${Math.round(n).toLocaleString('en-IN')}`;
