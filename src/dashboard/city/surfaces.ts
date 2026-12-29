/** Lays photographed stone over geometry built in code, at its true size. */
import * as THREE from 'three';
import type { Kit } from '../../city3d/architecture';
import { material, type MaterialName } from '../../city3d/materials';
import type { Assets, StoneName } from './assets';

type Finish = {
  stone: StoneName;
  /** Side of one repeat, in the block's units. */
  size: number;
  tint: string;
  relief: number;
  /** Brightens a photograph taken in flatter light. */
  gain?: number;
};

/** Which stone each surface wears. Walls keep their own colour over the coursing. */
const FINISH: Partial<Record<MaterialName, Finish>> = {
  flagstone: { stone: 'paving', size: 8.4, tint: '#e0ddd8', relief: 1.4 },
  setts: { stone: 'setts', size: 5.2, tint: '#e6e6ea', relief: 0.9 },
  ashlar: { stone: 'ashlar', size: 4.4, tint: '#f3f6ff', relief: 0.9, gain: 1.1 },
  crag: { stone: 'cliff', size: 17, tint: '#ffffff', relief: 1.6 },
  stone: { stone: 'ashlar', size: 4.4, tint: '#efe6d8', relief: 0.9 },
  wall: { stone: 'ashlar', size: 5.2, tint: '#f4f7ff', relief: 0.6, gain: 1.2 },
  villa: { stone: 'ashlar', size: 5.2, tint: '#f4f6fd', relief: 0, gain: 1.22 },
  plasterPeach: { stone: 'ashlar', size: 5.2, tint: '#fff1e2', relief: 0.5, gain: 1.14 },
  plasterSky: { stone: 'ashlar', size: 5.2, tint: '#fbf8f4', relief: 0.5, gain: 1.14 },
  plasterLilac: { stone: 'ashlar', size: 5.2, tint: '#fcf4f4', relief: 0.5, gain: 1.14 },
};

export function dressStone({ stone }: Assets) {
  for (const [name, { stone: which, tint, relief, gain = 1 }] of Object.entries(FINISH) as Array<
    [MaterialName, Finish]
  >) {
    const s = stone[which];
    const m = material(name);
    m.color.set(tint);
    if (!s) continue;
    m.map = s.map;
    m.color.multiplyScalar(gain);
    if (relief) {
      m.normalMap = s.normal;
      m.normalScale.setScalar(relief);
    }
  }
}

/** Wraps every stone part of a kit as if cut from a block: each face takes the plane it lies closest to. */
export function boxed(kit: Kit) {
  const n = new THREE.Vector3();
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const [name, list] of kit.parts) {
    const size = name === 'hedge' ? 1.6 : FINISH[name]?.size;
    if (!size) continue;
    for (const g of list) {
      const p = g.attributes.position;
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i);
        b.fromBufferAttribute(p, i + 1);
        c.fromBufferAttribute(p, i + 2);
        n.copy(b).sub(a).cross(c.clone().sub(a));
        const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
        [a, b, c].forEach((v, k) => {
          const u = y > x && y > z ? v.x : x > z ? v.z : v.x;
          const w = y > x && y > z ? v.z : v.y;
          uv[(i + k) * 2] = u / size;
          uv[(i + k) * 2 + 1] = w / size;
        });
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
  }
  return kit;
}

/** Courses that follow the rings round the fountain, like the paving of a round square. */
export function ringed(g: THREE.BufferGeometry, size: number, middle: number) {
  const round = Math.max(1, Math.round((Math.PI * 2 * middle) / size));
  const flat = g.index ? g.toNonIndexed() : g;
  const q = flat.attributes.position;
  const uv = new Float32Array(q.count * 2);
  for (let i = 0; i < q.count; i += 3) {
    const angles = [0, 1, 2].map((k) => Math.atan2(q.getX(i + k), q.getZ(i + k)) / (Math.PI * 2));
    // A triangle that spans the seam is unrolled to one side of it.
    if (Math.max(...angles) - Math.min(...angles) > 0.5)
      angles.forEach((v, k) => v < 0 && (angles[k] += 1));
    angles.forEach((v, k) => {
      uv[(i + k) * 2] = v * round;
      uv[(i + k) * 2 + 1] = Math.hypot(q.getX(i + k), q.getZ(i + k)) / size;
    });
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return flat;
}
