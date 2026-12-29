/**
 * Front doorways: the opening cut through each building's wall, the small hall behind it, and the
 * doors themselves. A doorway is described in its building's own terms: the wall faces +z, the door
 * stands at x = 0, and people go in towards -z.
 */
import * as THREE from 'three';
import { Kit } from '../../city3d/architecture';
import { material, type MaterialName } from '../../city3d/materials';
import { placeById, type PlaceId } from './map';
import { roomPlane, type Room } from './textures';

export type Doorway = {
  /** The face of the wall, the floor, and the size of the opening. */
  z: number;
  y: number;
  w: number;
  h: number;
  room: Room;
  /** A hinged door has a colour of its own; glass doors slide apart. */
  leaf?: MaterialName;
  /** Where the ground starts to rise towards the door, and where it has reached the floor. */
  rise: readonly [number, number];
  /** Centre of the round wall that sliding doors follow. */
  round?: number;
};

export const DOORWAYS: Partial<Record<PlaceId, Doorway>> = {
  home1: { z: 2.4, y: 0.22, w: 1.5, h: 3, room: 'home', leaf: 'roofBlue', rise: [4.15, 3.85] },
  home2: { z: 2.4, y: 0.24, w: 1.5, h: 2.96, room: 'home', leaf: 'roofBlue', rise: [2.95, 2.65] },
  home3: { z: 2.4, y: 0.22, w: 1.5, h: 3, room: 'home', leaf: 'door', rise: [4.15, 3.85] },
  home4: { z: 2.4, y: 0.22, w: 1.5, h: 3, room: 'home', leaf: 'roofViolet', rise: [4.15, 3.85] },
  cafe: { z: 2.4, y: 0.3, w: 1.6, h: 2.9, room: 'cafe', rise: [2.85, 2.55] },
  grocery: { z: 2.6, y: 0.3, w: 1.8, h: 2.9, room: 'shop', rise: [3, 2.7] },
  university: { z: 1.7, y: 1.08, w: 2, h: 3.07, room: 'class', rise: [4.4, 2.65] },
  hospital: { z: 3.3, y: 0.25, w: 2.5, h: 2.8, room: 'lobby', rise: [3.55, 3.25] },
  office: { z: 2.5, y: 0.25, w: 1.9, h: 2.9, room: 'lobby', rise: [4.3, 4], round: 0 },
  tower: { z: 4, y: 0.25, w: 2.4, h: 2.9, room: 'lobby', rise: [4.95, 4.65] },
  northstar: { z: 2.9, y: 0.25, w: 2.2, h: 2.9, room: 'lobby', rise: [3.55, 3.25] },
  skylight: { z: 2.9, y: 0.25, w: 2.2, h: 2.8, room: 'class', rise: [3.65, 3.35], round: -0.1 },
  lotus: { z: 2.8, y: 0.25, w: 2.2, h: 2.9, room: 'lobby', rise: [3.35, 3.05] },
};

/** The hall: a passage as wide as the door, opening to both sides further in. */
export const HALL = { narrow: 1.3, deep: 2.6, wide: 1.95 };

/* ------------------------------ The opening -------------------------------- */

type Corner = { p: THREE.Vector3; n: THREE.Vector3; u: number; v: number };

/** Cuts a box-shaped hole through every surface of a kit that passes through it. */
function carve(kit: Kit, box: THREE.Box3) {
  const { min, max } = box;
  // Each side of the box keeps what lies beyond it and hands the rest on to the next.
  const sides = (['x', 'y', 'z'] as const).flatMap((axis) => [
    (c: Corner) => min[axis] - c.p[axis],
    (c: Corner) => c.p[axis] - max[axis],
  ]);
  const between = (a: Corner, b: Corner, t: number): Corner => ({
    p: a.p.clone().lerp(b.p, t),
    n: a.n.clone().lerp(b.n, t),
    u: a.u + (b.u - a.u) * t,
    v: a.v + (b.v - a.v) * t,
  });
  const split = (shape: Corner[], beyond: (c: Corner) => number) => {
    const out: Corner[] = [];
    const rest: Corner[] = [];
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const [da, db] = [beyond(a), beyond(b)];
      (da > 0 ? out : rest).push(a);
      if (da > 0 !== db > 0) {
        const c = between(a, b, da / (da - db));
        out.push(c);
        rest.push(c);
      }
    });
    return [out, rest];
  };
  const reach = new THREE.Box3();
  const tri = new THREE.Triangle();
  const extent = new THREE.Box3();
  for (const list of kit.parts.values())
    list.forEach((g, index) => {
      g.computeBoundingBox();
      if (!reach.copy(g.boundingBox!).intersectsBox(box)) return;
      const { position, normal, uv } = g.attributes;
      const made: number[][] = [[], [], []];
      const put = (shape: Corner[]) => {
        for (let i = 2; i < shape.length; i++)
          for (const c of [shape[0], shape[i - 1], shape[i]]) {
            made[0].push(c.p.x, c.p.y, c.p.z);
            made[1].push(c.n.x, c.n.y, c.n.z);
            made[2].push(c.u, c.v);
          }
      };
      for (let i = 0; i < position.count; i += 3) {
        const shape = [i, i + 1, i + 2].map((v) => ({
          p: new THREE.Vector3().fromBufferAttribute(position, v),
          n: new THREE.Vector3().fromBufferAttribute(normal, v),
          u: uv.getX(v),
          v: uv.getY(v),
        }));
        tri.set(shape[0].p, shape[1].p, shape[2].p);
        extent.setFromPoints([tri.a, tri.b, tri.c]);
        if (!extent.intersectsBox(box)) {
          put(shape);
          continue;
        }
        let rest: Corner[] = shape;
        for (const side of sides) {
          if (rest.length < 3) break;
          const [out, inner] = split(rest, side);
          put(out);
          rest = inner;
        }
      }
      const cut = new THREE.BufferGeometry();
      [3, 3, 2].forEach((size, i) =>
        cut.setAttribute(
          ['position', 'normal', 'uv'][i],
          new THREE.Float32BufferAttribute(made[i], size)
        )
      );
      g.dispose();
      list[index] = cut;
    });
}

/** Opens a building's front wall and builds the frame and the hall that show through it. */
export function cutDoorway(kit: Kit, door: Doorway) {
  const { z, y, w, h, room } = door;
  const [start, a, b] = [z - (door.leaf ? 0.08 : 0.24), z - HALL.narrow, z - HALL.deep];
  const side = w / 2 + (door.leaf ? 0.12 : 0.05);
  const top = y + h + 0.05;
  // The opening itself, then room for the hall behind it.
  for (const [across, high, from, to] of [
    [w / 2, y + h, z + 0.32, start],
    [side, top, start, a],
    [HALL.wide, top, a, b],
  ])
    carve(
      kit,
      new THREE.Box3(new THREE.Vector3(-across, y, to), new THREE.Vector3(across, high, from))
    );
  const edge = door.leaf ? 0.18 : 0.12;
  for (const side of [-1, 1]) kit.box('trim', edge, h, 0.2, side * (w / 2 + edge / 2), y, z);
  kit.box('trim', w + edge * 2, edge, 0.2, 0, y + h, z);

  // Behind the frame. Sliding doors need a gap to pass through, just inside the wall.
  const wall = (
    name: MaterialName,
    long: number,
    tall: number,
    x: number,
    at: number,
    ry: number
  ) => kit.add(new THREE.PlaneGeometry(long, tall), name, x, y + tall / 2, at, ry);
  const slab = (
    name: MaterialName,
    wide: number,
    from: number,
    to: number,
    at: number,
    up: 1 | -1
  ) =>
    kit.add(
      new THREE.PlaneGeometry(wide, from - to).rotateX((-up * Math.PI) / 2),
      name,
      0,
      at,
      (from + to) / 2
    );
  for (const s of [-1, 1]) {
    wall('trim', start - a, top - y, s * side, (start + a) / 2, (-s * Math.PI) / 2);
    if (!door.leaf) {
      // The back of the pocket that a sliding door disappears into.
      const long = door.round === undefined ? w / 2 + 0.1 : 0.2;
      wall('trim', long, top - y, s * (side + long / 2), start, 0);
    }
    wall('trim', a - b, top - y, s * HALL.wide, (a + b) / 2, (-s * Math.PI) / 2);
  }
  const floor = door.leaf || room === 'cafe' ? 'teak' : 'stone';
  slab(floor, w, z + 0.3, a, y + 0.004, 1);
  slab(floor, HALL.wide * 2, a, b, y + 0.004, 1);
  slab('trim', side * 2, z, a, top, -1);
  slab('trim', HALL.wide * 2, a, b, top, -1);
  kit.add(roomPlane(room, HALL.wide * 2, top - y), 'interior', 0, (y + top) / 2, b + 0.01);
  return kit;
}

/* -------------------------------- The doors -------------------------------- */

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** How long a pair of sliding doors is, once parted, still in the opening. */
const LEFT = 0.05;

/** Turns a place on a building's own plan into a place in the block. */
export function placed(id: PlaceId) {
  const p = placeById(id);
  const turn = rad(p.angle) + Math.PI;
  const [cx, cz] = [Math.sin(rad(p.angle)) * p.radius, Math.cos(rad(p.angle)) * p.radius];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return {
    turn,
    at: (x: number, z: number): [number, number] => [cx + x * c + z * s, cz - x * s + z * c],
  };
}

/** Every front door in the block. Doors of one kind are drawn together. */
export function buildDoors() {
  const group = new THREE.Group();
  const all = (Object.entries(DOORWAYS) as Array<[PlaceId, Doorway]>).map(([id, door]) => {
    const { turn, at } = placed(id);
    const base = new THREE.Matrix4().makeRotationY(turn);
    const [x, z] = at(0, 0);
    base.setPosition(x, 0.1, z);
    return { id, door, base, shown: NaN, flat: false, slot: 0 };
  });
  const glazed = all.filter((d) => !d.door.leaf);
  const timber = all.filter((d) => d.door.leaf);
  glazed.forEach((d, i) => (d.slot = i * 2));
  timber.forEach((d, i) => (d.slot = i));

  const parts = (
    geometry: THREE.BufferGeometry,
    m: THREE.Material,
    count: number,
    cast: boolean
  ) => {
    const mesh = new THREE.InstancedMesh(geometry, m, count);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  const merged = (build: (k: Kit) => void) => {
    const k = new Kit();
    build(k);
    const all = [...k.parts.values()].flat();
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
    ] as const)
      g.setAttribute(
        name,
        new THREE.Float32BufferAttribute(
          all.flatMap((one) => Array.from(one.attributes[name].array)),
          size
        )
      );
    all.forEach((one) => one.dispose());
    return g;
  };
  /** Outlines are drawn one unit wide and high, then stretched to each door. */
  const outline = merged((k) => {
    for (const s of [-1, 1]) k.box('trim', 0.07, 1, 0.07, s * 0.465, 0, 0);
    k.box('trim', 1, 0.03, 0.07, 0, 0.97, 0).box('trim', 1, 0.05, 0.07, 0, 0, 0);
  });
  const glass = new THREE.MeshStandardMaterial({
    color: '#bfdff6',
    roughness: 0.06,
    metalness: 0.35,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  const sliding = [
    parts(outline, material('trim'), glazed.length * 2, false),
    parts(
      merged((k) => k.box('trim', 0.94, 1, 0.02, 0, 0, 0)),
      glass,
      glazed.length * 2,
      false
    ),
    parts(
      merged((k) => {
        for (const s of [-1, 1]) k.box('rail', 0.05, 1.16, 0.05, 0, 0, s * 0.075);
      }),
      material('rail'),
      glazed.length * 2,
      false
    ),
  ];
  const swinging = [
    parts(
      merged((k) => k.box('door', 1, 1, 0.1, 0, 0, 0)),
      paint,
      timber.length,
      true
    ),
    parts(
      merged((k) => k.box('door', 0.62, 0.3, 0.14, 0, 0.14, 0)),
      paint,
      timber.length,
      false
    ),
    parts(
      merged((k) => k.box('window', 0.5, 0.26, 0.14, 0, 0.62, 0)),
      material('window'),
      timber.length,
      false
    ),
    parts(
      merged((k) => {
        for (const s of [-1, 1]) k.sphere('cyan', 0.075, 0, 0, s * 0.11);
      }),
      material('cyan'),
      timber.length,
      false
    ),
  ];
  timber.forEach(({ door, slot }) => {
    swinging[0].setColorAt(slot, material(door.leaf!).color);
    swinging[1].setColorAt(slot, material(door.leaf === 'door' ? 'roofBlue' : 'door').color);
  });

  const local = new THREE.Object3D();
  const matrix = new THREE.Matrix4();
  const put = (mesh: THREE.InstancedMesh, i: number, base: THREE.Matrix4) => {
    local.updateMatrix();
    mesh.setMatrixAt(i, matrix.multiplyMatrices(base, local.matrix));
    mesh.instanceMatrix.needsUpdate = true;
  };
  const slide = ({ door, base, slot, flat }: (typeof all)[number], open: number) => {
    const { w, h, y, z } = door;
    const round = flat ? undefined : door.round;
    const inset = z - 0.16;
    for (const side of [-1, 1]) {
      const i = slot + (side > 0 ? 1 : 0);
      const place = (across: number, up: number) => {
        const x = side * (w / 4 + across + open * (w / 2 - LEFT));
        if (round === undefined) local.position.set(x, up, inset);
        else {
          // Along the curve of the wall.
          const r = Math.hypot(w / 4, inset - round);
          const turn = x / r;
          local.position.set(Math.sin(turn) * r, up, round + Math.cos(turn) * r);
          local.rotation.y = turn;
        }
      };
      local.rotation.set(0, 0, 0);
      place(0, y + 0.01);
      local.scale.set(w / 2, h - 0.02, 1);
      put(sliding[0], i, base);
      put(sliding[1], i, base);
      local.scale.setScalar(1);
      place(0.13 - w / 4, y + h * 0.3);
      put(sliding[2], i, base);
    }
  };
  const swing = ({ door, base, slot }: (typeof all)[number], open: number) => {
    const { w, h, y, z } = door;
    // Hinged on the left as you come in from the street, and swinging inwards.
    const turn = open * 1.6;
    const place = (along: number, up: number) => {
      local.position.set(
        -w / 2 + 0.03 + Math.cos(turn) * along,
        up,
        z - 0.02 - Math.sin(turn) * along
      );
      local.rotation.set(0, turn, 0);
    };
    place(w / 2 - 0.02, y + 0.01);
    local.scale.set(w - 0.04, h - 0.02, 1);
    for (const mesh of swinging.slice(0, 3)) put(mesh, slot, base);
    local.scale.setScalar(1);
    place(w * 0.84, y + h * 0.46);
    put(swinging[3], slot, base);
  };
  const nowhere = new THREE.Matrix4().makeScale(0, 0, 0);
  const show = (d: (typeof all)[number], open: number, flat = false) => {
    // Below zero there is no building yet for the door to stand in.
    if (open === d.shown && flat === d.flat) return;
    [d.shown, d.flat] = [open, flat];
    const base = d.base;
    if (open < 0) d.base = nowhere;
    (d.door.leaf ? swing : slide)(d, Math.max(0, open));
    d.base = base;
  };
  all.forEach((d) => show(d, 0));

  return {
    group,
    /**
     * Sets each door to how far it is open, from 0 to 1, or to -1 where nothing stands yet. A
     * visitor's own building has a flat front, even where the plot's planned one is round.
     */
    update(openness: (id: PlaceId) => number, own: (id: PlaceId) => boolean) {
      for (const d of all) show(d, openness(d.id), own(d.id));
    },
    dispose() {
      glass.dispose();
      paint.dispose();
    },
  };
}
