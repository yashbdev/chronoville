/**
 * Line of sight over the block: can the camera actually see a point, or does a
 * building, the fountain or a tree stand in the way? Plain arithmetic on the
 * footprints and crowns, so it is cheap enough to ask many times a frame.
 */
import type * as THREE from 'three';
import { PLACES, SITES, placeById, polar, type PlaceId } from './map';

type V = { x: number; y: number; z: number };
/** The thick part of a tree, or anything else round enough to stand in the way. */
export type Crown = { x: number; y: number; z: number; r: number };

const sites = new Set<PlaceId>(Object.values(SITES));
const BOXES = PLACES.filter((p) => p.radius > 1 && p.id !== 'garden').map((p) => {
  const [x, z] = polar(p.angle, p.radius);
  const a = (p.angle * Math.PI) / 180;
  return { id: p.id, x, z, cos: Math.cos(a), sin: Math.sin(a), half: p.half, height: p.height };
});
const FOUNTAIN = { radius: 2.2, height: placeById('plaza').height - 2 };

/** Whether the segment passes through a sphere. */
export function hitsBall(a: V, b: V, x: number, y: number, z: number, r: number) {
  const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const length = dx * dx + dy * dy + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / length));
  return (a.x + dx * t - x) ** 2 + (a.y + dy * t - y) ** 2 + (a.z + dz * t - z) ** 2 < r * r;
}

/** Whether the segment passes through a box standing on the ground (slab test). */
function hitsBox(from: number[], to: number[], min: number[], max: number[]) {
  let near = 0;
  let far = 1;
  for (let i = 0; i < 3; i++) {
    const d = to[i] - from[i];
    if (Math.abs(d) < 1e-9) {
      if (from[i] < min[i] || from[i] > max[i]) return false;
      continue;
    }
    let t0 = (min[i] - from[i]) / d;
    let t1 = (max[i] - from[i]) / d;
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (near > far) return false;
  }
  return true;
}

export function createSight(crowns: ReadonlyArray<Crown>) {
  return {
    /** `standing` gives the height of whatever a development plot has on it, or 0. */
    blocked(eye: V | THREE.Vector3, target: V | THREE.Vector3, standing: (id: PlaceId) => number) {
      for (const { x, y, z, r } of crowns) {
        // Skip whatever is nowhere near the line, seen from above.
        if (
          x < Math.min(eye.x, target.x) - r ||
          x > Math.max(eye.x, target.x) + r ||
          z < Math.min(eye.z, target.z) - r ||
          z > Math.max(eye.z, target.z) + r
        )
          continue;
        if (hitsBall(eye, target, x, y, z, r * 0.86)) return true;
      }
      for (const b of BOXES) {
        const height = sites.has(b.id) ? standing(b.id) : b.height;
        if (!height) continue;
        const local = (p: V) => [
          (p.x - b.x) * b.cos - (p.z - b.z) * b.sin,
          p.y,
          (p.x - b.x) * b.sin + (p.z - b.z) * b.cos,
        ];
        const [hw, hd] = [b.half[0] + 0.3, b.half[1] + 0.3];
        if (hitsBox(local(eye), local(target), [-hw, 0, -hd], [hw, height, hd])) return true;
      }
      return hitsBox(
        [eye.x, eye.y, eye.z],
        [target.x, target.y, target.z],
        [-FOUNTAIN.radius, 0, -FOUNTAIN.radius],
        [FOUNTAIN.radius, FOUNTAIN.height, FOUNTAIN.radius]
      );
    },
  };
}
export type Sight = ReturnType<typeof createSight>;
