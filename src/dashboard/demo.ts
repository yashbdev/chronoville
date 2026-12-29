/** The ready-made demo, lived through in advance and a little at a time, so that choosing it is instant. */
import { START } from './sim/calendar';
import { SNAPSHOT_EVERY, Simulation, type World } from './sim/simulation';
import { demoWorld } from './sim/storage';
import { inSteps, type Steps } from './steps';
import { note } from '../utils/report';

let ready: World | null = null;
let working: Promise<void> | null = null;

/** Lived in parts, the ten days come out exactly as they do in one go. */
function* live(): Steps<World> {
  const world = demoWorld();
  const end = world.minute;
  world.minute = START;
  const sim = new Simulation(world);
  for (let minute = START; minute < end; minute += SNAPSHOT_EVERY) {
    sim.seek(minute);
    yield;
  }
  sim.seek(end);
  return world;
}

/** Gets a demo ready behind the scenes, unless there is one already. Without it, choosing takes longer. */
export function prepareDemo() {
  if (ready) return Promise.resolve();
  working ??= inSteps(live())
    .then(
      (world) => {
        ready = world;
        note('demo prepared');
      },
      (error: unknown) => note('demo not prepared', error)
    )
    .finally(() => {
      working = null;
    });
  return working;
}

/** Another copy, for looking at. */
export const peekDemo = () => (ready ? structuredClone(ready) : demoWorld());

/** A demo of the visitor's own. */
export function takeDemo(): World {
  const world = ready;
  ready = null;
  return world ? { ...world, id: demoWorld().id } : demoWorld();
}
