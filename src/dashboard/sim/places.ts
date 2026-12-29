/** The city block: where things stand, and the network of paths residents may walk on. */
import type { DecisionId } from '../../data/decisions';

export type PlaceId =
  | 'home1'
  | 'home2'
  | 'home3'
  | 'home4'
  | 'cafe'
  | 'grocery'
  | 'university'
  | 'hospital'
  | 'office'
  | 'tower'
  | 'plaza'
  | 'garden'
  | 'northstar'
  | 'skylight'
  | 'lotus';

export type Place = {
  id: PlaceId;
  name: string;
  kind: string;
  about: string;
  /** Degrees around the block; 0 faces the default camera, 180 is the far side. */
  angle: number;
  /** Distance of the building's centre from the fountain. */
  radius: number;
  /** Half of the building's width and depth. */
  half: readonly [number, number];
  height: number;
};

/** The development plot each city decision builds on. */
export const SITES: Record<DecisionId, PlaceId> = {
  company: 'northstar',
  university: 'skylight',
  hospital: 'lotus',
};

type Row = [PlaceId, string, string, string, number, number, readonly [number, number], number];
const ROWS: Row[] = [
  ['cafe', 'Corner Coffee', 'Café', 'Dev’s kitchen, with tables outside.', 36, 31.5, [3.8, 2.6], 8],
  [
    'grocery',
    'Green Basket Grocery',
    'Shop',
    'Kabir’s shop and its fruit stand.',
    60,
    32,
    [4.1, 2.7],
    7.5,
  ],
  [
    'university',
    'Chronoville University',
    'University',
    'Columns, a blue dome and full lecture halls.',
    84,
    33,
    [6.3, 3.6],
    14,
  ],
  [
    'skylight',
    'Skylight University',
    'Development plot',
    'Research labs and evening courses open to everyone.',
    108,
    33,
    [5.8, 3.4],
    11.5,
  ],
  [
    'office',
    'Civic Offices',
    'Offices',
    'Permits, plans, the archive and the city newsroom.',
    132,
    33,
    [4, 4],
    16,
  ],
  [
    'northstar',
    'Northstar Labs',
    'Development plot',
    'A technology studio with engineering, design and office roles.',
    156,
    33,
    [5.7, 3.3],
    17,
  ],
  [
    'tower',
    'Skyline Tower',
    'Glass tower',
    'The tallest building on the block. Vikram’s firm works here.',
    180,
    34,
    [5.5, 4.7],
    34,
  ],
  [
    'lotus',
    'Lotus Hospital',
    'Development plot',
    'A second hospital that brings care within reach of everyone.',
    204,
    33,
    [5.7, 3.1],
    12,
  ],
  [
    'hospital',
    'Lakeside Hospital',
    'Hospital',
    'Round-the-clock care beneath a blue dome.',
    228,
    32.5,
    [5.9, 3],
    13,
  ],
  ['home1', 'Lantern Row 1', 'Homes', 'Shared by Aarav and Dev.', 252, 32, [3.7, 2.6], 9.5],
  [
    'home2',
    'Lantern Row 2',
    'Homes',
    'Home to Meera, Vikram and Ishaan.',
    276,
    32,
    [3.9, 2.7],
    8.6,
  ],
  ['home3', 'Lantern Row 3', 'Homes', 'Home to Kabir and Arjun.', 300, 32, [3.7, 2.6], 9.5],
  ['home4', 'Lantern Row 4', 'Homes', 'Home to Anaya, Riya and Tara.', 324, 32, [3.7, 2.6], 9.5],
  [
    'plaza',
    'Fountain Plaza',
    'Public square',
    'The centre of the block, where most people meet.',
    0,
    0,
    [6, 6],
    6,
  ],
  ['garden', 'Falls Garden', 'Garden', 'Lawns and pools above the waterfalls.', 0, 31, [8, 3], 2],
];

export const PLACES: ReadonlyArray<Place> = ROWS.map(
  ([id, name, kind, about, angle, radius, half, height]) => ({
    id,
    name,
    kind,
    about,
    angle,
    radius,
    half,
    height,
  })
);
const byId = new Map(PLACES.map((p) => [p.id, p]));
export const placeById = (id: PlaceId) => byId.get(id)!;
export const isOpenAir = (id: PlaceId) => id === 'plaza' || id === 'garden';

export type Point = readonly [number, number];
export const polar = (angle: number, radius: number): Point => {
  const a = (angle * Math.PI) / 180;
  return [Math.sin(a) * radius, Math.cos(a) * radius];
};

export const placeCentre = (p: Place): Point => polar(p.angle, p.radius);

/* ---------------------------------- Paths --------------------------------- */

export const OUTER_WALK = 24.8;
export const INNER_WALK = 19.2;
export const PLAZA_WALK = 8;
/** Angles with a crossing over the ring road and a path to the fountain. */
export const CROSSINGS = [0, 60, 120, 180, 240, 300];

type Node = { x: number; z: number; links: Array<[number, number]> };
export const NODES: Node[] = [];
/** Where someone stands outside a place, and the point behind its front door. */
export const SPOTS = new Map<PlaceId, number[]>();
export const INSIDE = new Map<PlaceId, number>();

type Bench = {
  place: PlaceId;
  angle: number;
  radius: number;
  /** Which way it faces. */ out: boolean;
};
/** Benches: pairs around the square facing the fountain, and two that look out over the falls. */
export const BENCHES: ReadonlyArray<Bench> = [
  ...[30, 90, 150, 210, 270, 330].flatMap((a) =>
    [a - 9, a + 9].map((angle) => ({ place: 'plaza' as const, angle, radius: 11.9, out: false }))
  ),
  ...[-7.5, 7.5].map((angle) => ({ place: 'garden' as const, angle, radius: 30.6, out: true })),
];
/** Tables outside the café, measured from its centre: sideways, then towards the square. */
export const TABLES = { shifts: [-2.7, 2.7], out: 4.3, chair: 1.02 };
/** Seats at a place, in neighbouring pairs, and the way someone sitting on each one faces. */
export const SEATS = new Map<PlaceId, number[]>();
export const SEAT_FACING = new Map<number, number>();

const node = (angle: number, radius: number, shift = 0) => {
  const [x, z] = polar(angle, radius);
  const a = (angle * Math.PI) / 180;
  return NODES.push({ x: x + Math.cos(a) * shift, z: z - Math.sin(a) * shift, links: [] }) - 1;
};
const link = (a: number, b: number) => {
  const d = Math.hypot(NODES[a].x - NODES[b].x, NODES[a].z - NODES[b].z);
  NODES[a].links.push([b, d]);
  NODES[b].links.push([a, d]);
};

const STEP = 12;
const outer = Array.from({ length: 360 / STEP }, (_, i) => node(i * STEP, OUTER_WALK));
const inner = Array.from({ length: 360 / STEP }, (_, i) => node(i * STEP, INNER_WALK));
const square = Array.from({ length: 12 }, (_, i) => node(i * 30, PLAZA_WALK));
for (const ring of [outer, inner, square])
  ring.forEach((n, i) => link(n, ring[(i + 1) % ring.length]));
for (const a of CROSSINGS) {
  link(outer[a / STEP], inner[a / STEP]);
  link(inner[a / STEP], square[a / 30]);
}

for (const p of PLACES) {
  if (p.id === 'plaza') {
    SPOTS.set(
      p.id,
      square.map((n, i) => {
        const s = node(i * 30 + (i % 2 ? 6 : 11), 10.4);
        link(n, s);
        return s;
      })
    );
  } else if (p.id === 'garden') {
    SPOTS.set(
      p.id,
      [-20, -16, -8, 8, 16, 20].map((a) => {
        const s = node(a, 28.6);
        link(outer[(Math.round(a / STEP) + outer.length) % outer.length], s);
        return s;
      })
    );
  } else {
    const kerb = outer[p.angle / STEP];
    const door = node(p.angle, p.radius - p.half[1] - 0.6);
    const inside = node(p.angle, p.radius - p.half[1] + 0.9);
    link(kerb, door);
    link(door, inside);
    INSIDE.set(p.id, inside);
    SPOTS.set(
      p.id,
      [-3.4, -1.7, 1.7, 3.4, -5, 5].map((shift) => {
        const s = node(p.angle, OUTER_WALK + 1.2, shift);
        link(kerb, s);
        return s;
      })
    );
  }
}

const seat = (place: PlaceId, n: number, facing: number, from: number) => {
  link(from, n);
  SEAT_FACING.set(n, facing);
  SEATS.set(place, [...(SEATS.get(place) ?? []), n]);
};
for (const { place, angle, radius, out } of BENCHES) {
  const a = (angle * Math.PI) / 180;
  let from = square[(Math.round(angle / 30) + 12) % 12];
  if (out) {
    // These are reached from behind, so the way in goes round the end of the bench.
    const side = Math.sign(angle);
    from = node(angle, radius + 1.1, side * 1.9);
    link(SPOTS.get(place)![side < 0 ? 2 : 3], from);
  }
  for (const shift of [-0.52, 0.52])
    seat(place, node(angle, radius, shift), a + (out ? 0 : Math.PI), from);
}
const cafe = placeById('cafe');
for (const table of TABLES.shifts)
  for (const side of [-1, 1]) {
    const shift = table + side * TABLES.chair;
    const n = node(cafe.angle, cafe.radius - TABLES.out, shift);
    const [near] = [...SPOTS.get('cafe')!].sort(
      (p, q) =>
        Math.hypot(NODES[p].x - NODES[n].x, NODES[p].z - NODES[n].z) -
        Math.hypot(NODES[q].x - NODES[n].x, NODES[q].z - NODES[n].z)
    );
    seat('cafe', n, (cafe.angle * Math.PI) / 180 - (side * Math.PI) / 2, near);
  }

/** Shortest walk between two nodes, both ends included. */
export function findPath(from: number, to: number): number[] {
  const cost = new Array<number>(NODES.length).fill(Infinity);
  const prev = new Array<number>(NODES.length).fill(-1);
  const open = new Set([from]);
  cost[from] = 0;
  while (open.size) {
    let best = -1;
    for (const n of open) if (best < 0 || cost[n] < cost[best]) best = n;
    if (best === to) break;
    open.delete(best);
    for (const [next, d] of NODES[best].links) {
      if (cost[best] + d < cost[next] - 1e-9) {
        cost[next] = cost[best] + d;
        prev[next] = best;
        open.add(next);
      }
    }
  }
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]]);
  return path;
}

/** How far it is to the end of a path. */
export const lengthOf = (path: ReadonlyArray<number>) =>
  path
    .slice(1)
    .reduce(
      (sum, n, i) => sum + Math.hypot(NODES[n].x - NODES[path[i]].x, NODES[n].z - NODES[path[i]].z),
      0
    );

/** Position and heading after walking `distance` along a path. */
export function walkAlong(path: ReadonlyArray<number>, distance: number) {
  let left = distance;
  for (let i = 1; i < path.length; i++) {
    const a = NODES[path[i - 1]];
    const b = NODES[path[i]];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (left < d || i === path.length - 1) {
      const t = Math.min(1, left / d);
      return {
        x: a.x + (b.x - a.x) * t,
        z: a.z + (b.z - a.z) * t,
        heading: Math.atan2(b.x - a.x, b.z - a.z),
        done: left >= d,
      };
    }
    left -= d;
  }
  const n = NODES[path[0]];
  return { x: n.x, z: n.z, heading: 0, done: true };
}
