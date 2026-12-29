/** The square itself: paving, fountain, raised beds, terraces and street furniture. */
import * as THREE from 'three';
import { Kit, buildStatic } from '../../city3d/architecture';
import { instanced, random, rock, type Spot } from '../../city3d/landscape';
import { ISLAND_RADIUS } from '../../city3d/layout';
import { material } from '../../city3d/materials';
import { MODELS, cafeGarden } from './buildings';
import { CROWNS, type Foliage, type Plant, type Species } from './foliage';
import { BENCHES, CROSSINGS, INNER_WALK, OUTER_WALK, PLACES, placeById, polar } from './map';
import { metroGap } from './metro';
import type { Crown } from './sight';
import { boxed, ringed } from './surfaces';
import type { Steps } from '../steps';
import { raise } from './raise';
import { planar, softPatch } from './textures';

export const FALLS = [30, 72, 144, 240, 306];
/** Raised ground behind the buildings, held by a stone wall. */
const TERRACE = { from: 52, to: 308, inner: 39.4, outer: 45.2, height: 1.5 };
const EDGE = 45.2;
const rad = (deg: number) => (deg * Math.PI) / 180;
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/* ---------------------------------- Shapes -------------------------------- */

/** A flat piece of a ring, between two bearings. */
function sector(inner: number, outer: number, from: number, to: number, y: number) {
  const steps = Math.max(2, Math.ceil((to - from) / 3));
  const points: number[] = [];
  const at = (a: number, r: number) => {
    const [x, z] = polar(a, r);
    return [x, y, z];
  };
  for (let i = 0; i < steps; i++) {
    const a = from + ((to - from) * i) / steps;
    const b = from + ((to - from) * (i + 1)) / steps;
    const [p, q, r, s] = [at(a, inner), at(a, outer), at(b, outer), at(b, inner)];
    points.push(...p, ...q, ...r, ...p, ...r, ...s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute((points.length / 3) * 2, 2));
  g.computeVertexNormals();
  return g;
}

/** A wall that follows a bearing round the square; courses run along it. */
function curb(
  r: number,
  thick: number,
  from: number,
  to: number,
  y: number,
  h: number,
  size = 4.4
) {
  const steps = Math.max(1, Math.ceil(((to - from) * r) / 57.3 / 1.6));
  const points: number[] = [];
  const uvs: number[] = [];
  const [r0, r1] = [r - thick / 2, r + thick / 2];
  const at = (a: number, d: number, up: number) => {
    const [x, z] = polar(a, d);
    return [x, up, z] as const;
  };
  const quad = (
    corners: ReadonlyArray<readonly [number, number, number]>,
    flat: ReadonlyArray<readonly [number, number]>
  ) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      points.push(...corners[i]);
      uvs.push(flat[i][0] / size, flat[i][1] / size);
    }
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
    const [s, t] = [rad(a) * r, rad(b) * r];
    const top = y + h;
    quad(
      [at(a, r1, y), at(b, r1, y), at(b, r1, top), at(a, r1, top)],
      [
        [s, y],
        [t, y],
        [t, top],
        [s, top],
      ]
    );
    quad(
      [at(b, r0, y), at(a, r0, y), at(a, r0, top), at(b, r0, top)],
      [
        [t, y],
        [s, y],
        [s, top],
        [t, top],
      ]
    );
    quad(
      [at(a, r1, top), at(b, r1, top), at(b, r0, top), at(a, r0, top)],
      [
        [s, 0],
        [t, 0],
        [t, thick],
        [s, thick],
      ]
    );
  }
  for (const [a, turn] of [
    [from, false],
    [to, true],
  ] as const) {
    const c = [at(a, r0, y), at(a, r1, y), at(a, r1, y + h), at(a, r0, y + h)];
    quad(turn ? [c[1], c[0], c[3], c[2]] : c, [
      [0, y],
      [thick, y],
      [thick, y + h],
      [0, y + h],
    ]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/* ----------------------------------- Beds --------------------------------- */

type Bed = { from: number; to: number; inner: number; outer: number; y: number; h: number };
const bed = (middle: number, half: number, inner: number, outer: number, h: number): Bed => ({
  from: middle - half,
  to: middle + half,
  inner,
  outer,
  y: 0.1,
  h,
});
/** Planted beds between the paths: one row behind the benches, one along the promenade. */
const BEDS: Bed[] = [
  ...[30, 90, 150, 210, 270, 330].map((a) => bed(a, 20.5, 13.9, 17.7, 0.62)),
  ...[30, 90, 150, 210, 270, 330].flatMap((a) => [
    bed(a - 9.6, 6.6, 20.9, 22.9, 0.46),
    bed(a + 9.6, 6.6, 20.9, 22.9, 0.46),
  ]),
  // The front garden, looking out over the falls.
  bed(-19, 8.5, 32.6, 36.4, 0.5),
  bed(17, 7, 33.6, 37, 0.5),
];

function beds(k: Kit) {
  for (const { from, to, inner, outer, y, h } of BEDS) {
    const t = 0.36;
    const end = (t / 2 / inner) * 57.3;
    k.add(curb(inner, t, from, to, y, h), 'ashlar').add(curb(outer, t, from, to, y, h), 'ashlar');
    k.add(curb(inner, t + 0.14, from - 0.2, to + 0.2, y + h, 0.1), 'trim');
    k.add(curb(outer, t + 0.14, from - 0.2, to + 0.2, y + h, 0.1), 'trim');
    for (const a of [from + end, to - end]) {
      const [x, z] = polar(a, (inner + outer) / 2);
      const wide = outer - inner - 0.3;
      const cap = new Kit();
      cap
        .box('ashlar', t, h, wide, x, y, z, rad(a))
        .box('trim', t + 0.14, 0.1, wide, x, y + h, z, rad(a));
      k.place(boxed(cap), 0, 0, 0);
    }
    k.add(sector(inner, outer, from + 0.6, to - 0.6, y + h - 0.12), 'soil');
  }
}

/* ---------------------------------- Ground -------------------------------- */

function ground(k: Kit) {
  const top = new THREE.CylinderGeometry(ISLAND_RADIUS, ISLAND_RADIUS - 0.6, 1.4, 96);
  k.add(planar(top, 9), 'lawn', 0, -0.7, 0);
  const base = new Kit();
  base.add(rock(), 'crag');
  k.place(boxed(base), 0, 0, 0);

  // Slabs laid in rings round the fountain, with narrow bands of setts between them.
  const band = (name: 'flagstone' | 'setts', a: number, b: number) =>
    k.add(ringed(sector(a, b, 0, 360, 0.12), name === 'setts' ? 5.2 : 8.4, (a + b) / 2), name);
  band('flagstone', 4.6, 8.2);
  band('setts', 8.2, 8.9);
  band('flagstone', 8.9, 13.2);
  band('setts', 13.2, 13.8);
  band('flagstone', 13.8, 18.1);
  band('setts', 18.1, 18.5);
  band('flagstone', 18.5, 20.2);
  band('setts', 20.2, 23.6);
  band('flagstone', 23.6, 27.7);
  // The front garden is a paved terrace as far as the parapet.
  k.add(ringed(sector(27.4, EDGE, -55, 46, 0.112), 8.4, 36), 'flagstone');

  // Forecourts.
  for (const p of PLACES) {
    if (p.radius < 1 || p.id === 'garden') continue;
    const [x, z] = polar(p.angle, p.radius - 1);
    const court = new THREE.BoxGeometry(p.half[0] * 2 + 1.6, 0.11, p.half[1] * 2 + 4);
    k.add(planar(court, 8.4), 'flagstone', x, 0.055, z, rad(p.angle));
  }

  // The terrace behind the houses, and a parapet at the edge of the town.
  const { from, to, inner, outer, height } = TERRACE;
  k.add(curb(inner, 0.5, from, to, 0, height), 'ashlar');
  k.add(curb(inner - 0.03, 0.72, from, to, height, 0.16), 'trim');
  k.add(planar(sector(inner, outer + 0.3, from, to, height - 0.02), 9), 'lawn');
  k.add(curb(outer + 0.2, 0.3, from, to, -0.4, height + 0.4), 'ashlar');
  const gaps = FALLS.map((a) => (a > 180 ? a - 360 : a));
  const runs: Array<[number, number, number]> = [
    [-50, 50, 0.1],
    [from, to, height],
  ];
  for (const [a, b, y] of runs) {
    let start = a;
    const stops = gaps.map((g) => (b > 180 && g < 0 ? g + 360 : g)).filter((g) => g > a && g < b);
    for (const stop of [...stops.sort((p, q) => p - q), b]) {
      const end = stop === b ? b : stop - 2.6;
      k.add(curb(outer, 0.34, start, end, y, 0.72), 'ashlar');
      k.add(curb(outer, 0.5, start, end, y + 0.72, 0.12), 'trim');
      for (
        let t = start;
        t <= end + 0.1;
        t += Math.max(4, (end - start) / Math.round((end - start) / 7))
      ) {
        const [x, z] = polar(t, outer);
        k.box('trim', 0.6, 1.02, 0.6, x, y, z, rad(t));
      }
      start = stop + 2.6;
    }
  }

  // Pools and channels that feed the falls.
  for (const a of FALLS) {
    const front = apart(a, 0) < 50;
    const y = front ? 0.1 : height;
    const size = front ? 1.7 : 1.3;
    const r = front ? 41 : 42.4;
    const [px, pz] = polar(a, r);
    k.cyl('water', size, size, 0.1, px, y + 0.12, pz, 36);
    const rim = new THREE.TorusGeometry(size + 0.12, 0.2, 8, 36).rotateX(Math.PI / 2);
    k.add(rim, 'trim', px, y + 0.14, pz);
    const length = ISLAND_RADIUS - r - size + 0.9;
    const [x, z] = polar(a, ISLAND_RADIUS - length / 2 + 0.3);
    k.box('water', 2.4, 0.1, length, x, y + 0.1, z, rad(a));
    for (const side of [-1.35, 1.35])
      k.box(
        'trim',
        0.34,
        0.34,
        length,
        x + Math.cos(rad(a)) * side,
        y,
        z - Math.sin(rad(a)) * side,
        rad(a)
      );
  }
}

/** One wide bowl on a carved foot, standing in a round pool. */
function fountain(k: Kit) {
  const turned = (profile: Array<[number, number]>, name: 'trim' | 'ashlar', seg = 72) =>
    k.add(
      new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        seg
      ),
      name
    );
  turned(
    [
      [5.3, 0.1],
      [5.3, 0.3],
      [4.95, 0.34],
      [4.7, 0.34],
    ],
    'trim'
  );
  turned(
    [
      [4.78, 0.3],
      [4.68, 0.42],
      [4.62, 0.86],
      [4.86, 0.98],
      [4.9, 1.1],
      [4.8, 1.16],
      [4.24, 1.16],
      [4.16, 1.08],
      [4.16, 0.5],
    ],
    'trim'
  );
  k.cyl('water', 4.2, 4.2, 0.1, 0, 0.8, 0, 64);
  turned(
    [
      [1.25, 0.5],
      [1.25, 1.1],
      [1.02, 1.22],
      [0.72, 1.4],
      [0.5, 1.9],
      [0.44, 2.4],
      [0.62, 2.72],
      [0.98, 2.86],
      [1.7, 3.08],
      [2.3, 3.44],
      [2.52, 3.76],
      [2.52, 3.88],
      [2.38, 3.9],
      [2.26, 3.74],
      [1.6, 3.48],
      [0, 3.4],
    ],
    'trim',
    56
  );
  k.cyl('water', 2.3, 2.3, 0.06, 0, 3.72, 0, 48);
  k.cyl('trim', 0.12, 0.3, 0.5, 0, 3.6, 0, 20);
}

/* -------------------------------- Furniture ------------------------------- */

function furniture(k: Kit) {
  const spin = (part: Kit, angle: number, r: number, turn = 0) => {
    const [x, z] = polar(angle, r);
    k.place(part, x, 0.12, z, rad(angle) + turn);
  };
  for (const { angle, radius, out } of BENCHES) {
    const bench = new Kit();
    // A teak seat between two stone ends.
    for (const z of [-0.24, -0.08, 0.08, 0.24]) bench.rounded('teak', 2.1, 0.08, 0.14, 0, 0.5, z);
    for (const y of [0.7, 0.86, 1.02]) bench.rounded('teak', 2.1, 0.11, 0.07, 0, y, 0.36);
    for (const x of [-1.16, 1.16])
      bench
        .rounded('trim', 0.26, 0.82, 0.84, x, 0, 0.06)
        .box('trim', 0.34, 0.08, 0.92, x, 0.8, 0.06);
    bench.box('trim', 2.1, 0.12, 0.5, 0, 0.38, 0.02);
    spin(bench, angle, radius, out ? Math.PI : 0);
  }
  for (let a = 30; a < 360; a += 60) {
    const urn = new Kit();
    const bowl = new THREE.LatheGeometry(
      [
        [0.42, 0],
        [0.42, 0.12],
        [0.2, 0.2],
        [0.2, 0.36],
        [0.62, 0.62],
        [0.78, 0.96],
        [0.84, 1],
        [0.7, 1],
        [0.62, 0.86],
        [0, 0.86],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      28
    );
    urn.add(bowl, 'trim');
    spin(urn, a, 11.8);
  }
  // Low bollards where the paths meet the promenade.
  for (const a of CROSSINGS)
    for (const side of [-5, 5]) {
      const post = new Kit();
      post
        .cyl('ashlar', 0.17, 0.2, 0.66, 0, 0, 0, 16)
        .cyl('trim', 0.14, 0.21, 0.12, 0, 0.66, 0, 16);
      spin(post, a + side, INNER_WALK + 1.15);
    }
  for (const a of [309, 123]) {
    const totem = new Kit();
    totem.rounded('trim', 0.95, 2.3, 0.24, 0, 0, 0).box('pennant', 0.75, 1.5, 0.28, 0, 0.55, 0);
    totem.box('gilt', 0.75, 0.05, 0.3, 0, 2.05, 0);
    spin(totem, a, OUTER_WALK + 2, Math.PI);
  }
}

/** Soft shade around the foot of each building, which the sun's shadows are too crisp to give. */
export function buildShade(half: readonly [number, number]) {
  const g = new THREE.PlaneGeometry(half[0] * 2 + 4.4, half[1] * 2 + 4.4);
  g.rotateX(-Math.PI / 2);
  shade ??= new THREE.MeshBasicMaterial({
    color: '#3b3242',
    map: softPatch(),
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });
  return new THREE.Mesh(g, shade);
}
let shade: THREE.MeshBasicMaterial | null = null;

export function* buildBlock(): Steps<THREE.Group> {
  const k = new Kit();
  ground(k);
  yield;
  fountain(k);
  beds(k);
  yield;
  furniture(k);
  yield;
  const shades = new THREE.Group();
  for (const p of PLACES) {
    const make = MODELS[p.id];
    if (!make) continue;
    const [x, z] = polar(p.angle, p.radius);
    k.place(boxed(make()), x, 0.1, z, rad(p.angle) + Math.PI);
    const patch = buildShade(p.half);
    patch.position.set(x, 0.165, z);
    patch.rotation.y = rad(p.angle);
    shades.add(patch);
    yield;
  }
  // The same soft darkening round the fountain.
  const foot = buildShade([4.6, 4.6]);
  foot.position.y = 0.135;
  shades.add(foot);
  const group = yield* raise(k);
  const flat = (['flagstone', 'setts', 'lawn', 'sign', 'interior', 'soil'] as const).map(material);
  group.children.forEach((o) => {
    if (flat.includes((o as THREE.Mesh).material as never)) o.castShadow = false;
  });
  group.add(shades);
  return group;
}

/* ---------------------------------- Plants -------------------------------- */

const VIOLETS = ['#ffffff', '#f3e9ff', '#ffe9fb', '#e9e4ff'];
const LEAVES = ['#ffffff', '#e4f2d2', '#f6f3cf', '#d3ead6'];

export function* buildPlants(
  foliage: Foliage,
  small: boolean
): Steps<{
  group: THREE.Group;
  lamp: THREE.MeshStandardMaterial;
  pool: THREE.MeshBasicMaterial;
  crowns: Crown[];
}> {
  const rnd = random(2042);
  const plants = new Map<Species, Plant[]>();
  const crowns: Crown[] = [];
  const add = (
    species: Species,
    x: number,
    z: number,
    y: number,
    s: number,
    more: Partial<Plant> = {}
  ) => {
    const tints = species === 'jacaranda' || species === 'flowering' ? VIOLETS : LEAVES;
    const spot = {
      x,
      y,
      z,
      s,
      turn: rnd() * 6.28,
      tint: tints[Math.floor(rnd() * tints.length)],
      ...more,
    };
    plants.set(species, [...(plants.get(species) ?? []), spot]);
    const crown = CROWNS[species];
    if (crown) crowns.push({ x, z, y: y + crown[0] * s * (more.tall ?? 1), r: crown[1] * s });
  };
  const spot = (
    species: Species,
    a: number,
    r: number,
    y: number,
    s: number,
    more?: Partial<Plant>
  ) => add(species, ...polar(a, r), y, s, more);

  /** Whether something of this size would stand in a building or its front court. */
  const blocked = (a: number, r: number, gap: number) => {
    const [x, z] = polar(a, r);
    return PLACES.some((p) => {
      if (p.radius < 1 || p.id === 'garden') return false;
      const [cx, cz] = polar(p.angle, p.radius);
      const t = rad(p.angle);
      const lx = (x - cx) * Math.cos(t) - (z - cz) * Math.sin(t);
      const lz = (x - cx) * Math.sin(t) + (z - cz) * Math.cos(t);
      // Local z points away from the square, so the front court is at -z.
      return Math.abs(lx) < p.half[0] + gap + 0.3 && lz < p.half[1] + gap + 0.2;
    });
  };
  const nearFalls = (a: number, r: number, gap: number) =>
    FALLS.some((f) => {
      const [x, z] = polar(a, r);
      const [px, pz] = polar(f, Math.max(r, 41));
      return Math.hypot(x - px, z - pz) < gap;
    });

  // The tree beside the café, given room of its own.
  const cafe = cafeGarden();
  add('showpiece', cafe.tree.x, cafe.tree.z, 0.1, 0.86, { turn: cafe.tree.turn, tint: '#ffffff' });
  for (const p of cafe.plants) add(p.species, p.x, p.z, p.y, p.s, { turn: p.turn, tall: p.tall });

  // Trees round the fountain: a different set in every bed, and only low planting at the front.
  const RING: Array<[Species, number, number, number]> = [
    ['green', 76, 16, 0.8],
    ['jacaranda', 101, 15.9, 0.62],
    ['jacaranda', 136, 15.8, 0.66],
    ['crape', 150, 16.2, 0.9],
    ['green', 165, 15.8, 0.86],
    ['green', 196, 15.9, 0.8],
    ['jacaranda', 217, 15.9, 0.7],
    ['crape', 229, 16.1, 0.86],
    ['jacaranda', 256, 15.8, 0.6],
    ['green', 271, 16, 0.84],
    ['crape', 285, 15.9, 0.95],
    ['crape', 313, 16.2, 0.7],
  ];
  for (const [species, a, r, s] of RING) spot(species, a, r, 0.5, s);

  // Shrubs and flowers fill each bed, taller towards the middle.
  for (const { from, to, inner, outer, y, h } of BEDS) {
    const wide = outer - inner;
    const area = ((rad(to - from) * (outer * outer - inner * inner)) / 2) * (small ? 0.6 : 1);
    const middle = (inner + outer) / 2;
    for (let i = 0; i < area * 1.05; i++) {
      const a = from + 1.6 + rnd() * (to - from - 3.2);
      const v = (rnd() + rnd()) / 2;
      const r = inner + 0.5 + v * (wide - 1);
      const mid = 1 - Math.abs(r - middle) / (wide / 2);
      const kind = rnd();
      const drift = Math.sin(a * 0.31 + r) * 0.22;
      const species: Species =
        kind + drift > 0.62
          ? 'flowering'
          : kind + drift > 0.44
            ? 'bougainvillea'
            : kind > 0.1
              ? 'shrub'
              : 'cycad';
      const size =
        species === 'cycad'
          ? 0.62 + mid * 0.3
          : (wide > 3 ? 0.68 : 0.56) + mid * 0.42 + rnd() * 0.16;
      spot(species, a, r, y + h - 0.2, size, { tall: 0.8 + rnd() * 0.25 });
    }
    // Small plants spill over the edge.
    for (let i = 0; i < area * 0.8; i++) {
      const side = rnd() > 0.5 ? inner + 0.3 : outer - 0.3;
      spot('tuft', from + 1 + rnd() * (to - from - 2), side, y + h - 0.08, 0.8 + rnd() * 0.5);
    }
  }
  for (let a = 30; a < 360; a += 60) {
    spot('flowering', a, 11.8, 0.9, 0.72);
    spot('cycad', a, 11.8, 1.08, 0.5);
  }

  // Groves between and behind the buildings.
  const placed: Array<{ x: number; z: number; r: number }> = [];
  const grove = (species: Species, a: number, r: number, y: number, s: number) => {
    const [x, z] = polar(a, r);
    const reach = CROWNS[species]![1] * s;
    if (y < 1 && blocked(a, r, reach * 0.55)) return;
    if (nearFalls(a, r, 2.4) || metroGap(x, z) < reach + 2.3) return;
    if (Math.hypot(x - cafe.tree.x, z - cafe.tree.z) < reach + 4) return;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < (p.r + reach) * 0.74)) return;
    placed.push({ x, z, r: reach });
    add(species, x, z, y, s);
  };
  const any = (): Species => {
    const n = rnd();
    return n > 0.66 ? 'jacaranda' : n > 0.36 ? 'green' : n > 0.2 ? 'crape' : 'cypress';
  };
  const sizeOf: Partial<Record<Species, number>> = {
    jacaranda: 0.62,
    green: 0.9,
    crape: 0.95,
    cypress: 1.05,
  };
  for (let i = 0; i < 700; i++) {
    const a = 46 + rnd() * 268;
    const species = any();
    const upper = rnd() > 0.4;
    grove(
      species,
      a,
      upper ? 40.8 + rnd() * 3.2 : 29.4 + rnd() * 8.4,
      upper ? TERRACE.height - 0.05 : 0,
      sizeOf[species]! * (0.85 + rnd() * 0.4)
    );
  }
  // The front keeps its view: slim trees at the sides, low planting between.
  for (const [species, a, r, s] of [
    ['jacaranda', 45, 38.6, 0.66],
    ['jacaranda', 27.6, 33.6, 0.58],
    ['green', 40, 41.5, 0.8],
    ['cypress', 36, 43, 0.9],
  ] as Array<[Species, number, number, number]>)
    spot(species, a, r, 0.05, s);

  // Hedging and flowers at the foot of walls, and along the terrace edge.
  for (let i = 0; i < (small ? 260 : 620); i++) {
    const a = 46 + rnd() * 268;
    const edge = rnd();
    const r = edge > 0.6 ? 38.6 + rnd() * 0.5 : edge > 0.35 ? 40.1 + rnd() * 0.6 : 28.6 + rnd() * 9;
    const y = edge > 0.35 && edge <= 0.6 ? TERRACE.height - 0.1 : 0;
    if ((y === 0 && blocked(a, r, 0.7)) || nearFalls(a, r, 2)) continue;
    const kind = rnd();
    spot(
      kind > 0.72 ? 'flowering' : kind > 0.58 ? 'bougainvillea' : kind > 0.06 ? 'shrub' : 'cycad',
      a,
      r,
      y,
      0.7 + rnd() * 0.55
    );
  }
  // Trailing plants soften the retaining wall.
  for (let a = TERRACE.from + 2; a < TERRACE.to - 2; a += small ? 5.5 : 3.1) {
    const at = a + rnd() * 1.6;
    if (rnd() > 0.62 || nearFalls(at, 40, 2)) continue;
    spot('trailing', at, TERRACE.inner - 0.3, TERRACE.height + 0.05, 0.8 + rnd() * 0.3, {
      turn: rad(at) + Math.PI,
      tall: 0.55 + rnd() * 0.25,
    });
  }
  // And climb the fronts of the older houses.
  for (const id of ['home1', 'home3', 'home4', 'grocery', 'hospital'] as const) {
    const p = placeById(id);
    [-1, 1].forEach((side) => {
      const [x, z] = polar(p.angle, p.radius - p.half[1] - 0.08);
      const along = side * p.half[0] * 0.82;
      add(
        'trailing',
        x + Math.cos(rad(p.angle)) * along,
        z - Math.sin(rad(p.angle)) * along,
        side > 0 ? 4.3 : 7,
        side > 0 ? 0.9 : 1.1,
        {
          turn: rad(p.angle) + Math.PI,
          tall: side > 0 ? 1 : 1.35,
        }
      );
    });
  }

  yield;
  const group = new THREE.Group();
  for (const [species, spots] of plants) {
    const mesh = foliage.plant(species, spots);
    // Ground cover would cost a shadow each and hardly show it.
    if (species === 'tuft') mesh.children.forEach((o) => (o.castShadow = false));
    group.add(mesh);
    yield;
  }

  const { lamp, pool, posts } = lamps();
  group.add(posts);
  return { group, lamp, pool, crowns };
}

/* ---------------------------------- Lamps --------------------------------- */

function lamps() {
  const posts: Spot[] = [];
  // Inner posts stand between crossings; outer ones between buildings, never at a door.
  for (let a = 0; a < 360; a += 24)
    for (const inner of [true, false]) {
      if (inner && a % 48) continue;
      const [x, z] = polar(inner ? a + 10 : a + 24, inner ? INNER_WALK - 0.98 : OUTER_WALK + 1.9);
      // The opening view looks in over the front of the square.
      if (metroGap(x, z) > 2.2 && (inner ? apart(a + 10, 0) > 30 : apart(a + 24, 0) > 26))
        posts.push({ x, y: 0.12, z, s: 0.94 });
    }
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff6e2', emissive: '#ffd9a0' });
  const pole = new Kit();
  pole.cyl('iron', 0.16, 0.22, 0.42, 0, 0, 0, 10).cyl('iron', 0.055, 0.09, 3.1, 0, 0.4, 0, 8);
  pole.cyl('iron', 0.17, 0.06, 0.12, 0, 3.46, 0, 8).cyl('iron', 0.03, 0.27, 0.22, 0, 4.12, 0, 6);
  pole.box('iron', 0.66, 0.045, 0.045, 0, 3.2, 0);
  for (const [x, z] of [
    [-0.17, -0.17],
    [0.17, -0.17],
    [-0.17, 0.17],
    [0.17, 0.17],
  ])
    pole.box('iron', 0.028, 0.56, 0.028, x, 3.57, z);
  const group = new THREE.Group();
  const glass = new THREE.CylinderGeometry(0.21, 0.15, 0.54, 6).translate(0, 3.84, 0);
  const ironwork = buildStatic(pole).children[0] as THREE.Mesh;
  group.add(instanced(ironwork.geometry, material('iron'), posts), instanced(glass, lamp, posts));
  const cloth = new Kit();
  cloth
    .box('pennant', 0.5, 1.2, 0.03, 0.4, 1.92, 0)
    .add(new THREE.TorusGeometry(0.12, 0.026, 6, 18), 'gilt', 0.4, 2.62, 0.025);
  cloth.box('iron', 0.62, 0.04, 0.04, 0.36, 3.12, 0);
  const flags = posts.filter((_, i) => i % 3 === 0);
  buildStatic(cloth).children.forEach((o) => {
    const mesh = o as THREE.Mesh;
    group.add(instanced(mesh.geometry, mesh.material as THREE.Material, flags));
  });
  // Pools of light on the ground at night, much cheaper than thirty real lamps.
  const pool = new THREE.MeshBasicMaterial({
    color: '#ffca85',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    map: glow(),
  });
  const disc = new THREE.PlaneGeometry(7, 7).rotateX(-Math.PI / 2).translate(0, 0.08, 0);
  const pools = instanced(disc, pool, posts);
  pools.castShadow = pools.receiveShadow = false;
  group.add(pools);
  return { lamp, pool, posts: group };
}

function glow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, 'rgba(255,255,255,0.9)');
  fill.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
