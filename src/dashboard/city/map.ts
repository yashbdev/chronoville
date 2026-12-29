/**
 * The town as it is drawn: the simulation's own map seen in a mirror, left for
 * right, so the café stands on the left of the opening view and the front of
 * the square stays open. Only the drawing is turned round. Walks, seats, saves
 * and the engine keep using the coordinates in sim/places.ts, untouched.
 */
import type { DecisionId } from '../../data/decisions';
import * as sim from '../sim/places';

export {
  CROSSINGS,
  INNER_WALK,
  OUTER_WALK,
  SITES,
  TABLES,
  polar,
  type Place,
  type PlaceId,
} from '../sim/places';

const mirrored = (degrees: number) => (360 - degrees) % 360;

/** How tall each model stands, where that differs from the simulation's note of it. */
const HEIGHTS: Partial<Record<sim.PlaceId, number>> = { cafe: 6.4, tower: 24 };

export const PLACES: ReadonlyArray<sim.Place> = sim.PLACES.map((p) => ({
  ...p,
  angle: mirrored(p.angle),
  height: HEIGHTS[p.id] ?? p.height,
}));
const byId = new Map(PLACES.map((p) => [p.id, p]));
export const placeById = (id: sim.PlaceId) => byId.get(id)!;

export const BENCHES = sim.BENCHES.map((b) => ({ ...b, angle: -b.angle }));
export const SEAT_FACING: ReadonlyMap<number, number> = new Map(
  [...sim.SEAT_FACING].map(([node, facing]) => [node, -facing])
);

/** The city decision that builds on each development plot. */
export const DEVELOPMENT_AT: ReadonlyMap<sim.PlaceId, DecisionId> = new Map(
  Object.entries(sim.SITES).map(([decision, place]) => [place, decision as DecisionId])
);
