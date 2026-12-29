/**
 * The passage into the simulation. A sky with the city's mark covers the page the moment Enter World
 * is pressed, steps back as soon as there is a choice to make, and clears once the city can be seen.
 */
import { prepareSimulation } from '../dashboard/prepare';
import { loadSettings } from '../dashboard/settings';
import { note } from './report';

export const SIMULATION_HASH = '#/simulation';
/** The sky never stays longer than this, whatever happens behind it. */
const SLOWEST = 15_000;
/** How long it takes to clear, as in gate.css. */
const CLEARING = 550;

/** busy: loading, and saying so. quiet: only the sky, behind the welcome choices. */
export type GateState = 'off' | 'busy' | 'quiet' | 'clearing';
type Gate = { state: GateState; still: boolean };

let gate: Gate = { state: 'off', still: false };
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export const watchGate = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const readGate = () => gate;

function turn(state: GateState) {
  if (gate.state === state) return;
  // Someone who asked for less movement, or paused the page, gets a still sky throughout.
  const still =
    gate.state === 'off'
      ? matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.motion === 'paused' ||
        loadSettings().motion === 'reduced'
      : gate.still;
  gate = { state, still };
  note('sky', state);
  clearTimeout(timer);
  if (state === 'busy' || state === 'quiet') timer = setTimeout(dropGate, SLOWEST);
  else if (state === 'clearing') timer = setTimeout(dropGate, still ? 0 : CLEARING);
  listeners.forEach((l) => l());
}

/** Puts up the sky and says that the city is on its way. */
export const raiseGate = () => turn('busy');

/** The welcome choices are ready: only the sky stays behind them. */
export function quietGate() {
  if (gate.state === 'busy') turn('quiet');
}

/** The city is in view. */
export function clearGate() {
  if (gate.state !== 'off') turn('clearing');
}

/** Takes the sky away at once, for example when the visitor turns back. */
export const dropGate = () => turn('off');

/** Runs once the browser has put the current state of the page on the screen. */
const afterPaint = (run: () => void) =>
  requestAnimationFrame(() => requestAnimationFrame(() => run()));

export function enterSimulation() {
  if (gate.state !== 'off') return;
  raiseGate();
  // The sky comes first. Then the pages change places behind it.
  afterPaint(() => {
    prepareSimulation();
    // The visitor may have turned back already.
    if (gate.state === 'busy') location.hash = SIMULATION_HASH;
  });
}

/** For a button that leads to the simulation: loading starts as soon as someone reaches for it. */
export const entrance = {
  onClick: enterSimulation,
  onPointerEnter: prepareSimulation,
  onFocus: prepareSimulation,
};
