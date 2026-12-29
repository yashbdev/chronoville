/**
 * The elevated metro. It leaves a tunnel in the hill on the right, stops at the
 * Falls Garden platform, swings round the edge of the square and crosses to the
 * hill in front. Only scenery: no walk or timetable in the simulation uses it.
 */
import * as THREE from 'three';
import { Kit, buildStatic } from '../../city3d/architecture';
import type { MaterialName } from '../../city3d/materials';
import type { Crown } from './sight';
import type { Steps } from '../steps';
import { raise } from './raise';
import { boxed } from './surfaces';
import { signPlane } from './textures';

/** Height of the running surface. */
export const DECK = 6.6;
const ROUTE: ReadonlyArray<readonly [x: number, z: number]> = [
  [96, -15],
  [80, -11.5],
  [64, -8.6],
  [50, -6.4],
  [39, -4.7],
  [30.6, -3],
  [24.9, 0.6],
  [22, 6.6],
  [18.6, 13.6],
  [13.8, 21.6],
  [8.2, 30],
  [1.6, 38.4],
  [-6.4, 46.8],
  [-16, 55.4],
  [-27, 64],
  [-38, 72],
  [-50, 80],
];
const curve = new THREE.CatmullRomCurve3(
  ROUTE.map(([x, z]) => new THREE.Vector3(x, DECK, z)),
  false,
  'centripetal'
);
curve.arcLengthDivisions = 800;
const LENGTH = curve.getLength();
const up = new THREE.Vector3(0, 1, 0);

/** Distance along the line at which it passes nearest to a point. */
function nearest(x: number, z: number) {
  let best = 0;
  let least = Infinity;
  for (let i = 0; i <= 400; i++) {
    const p = curve.getPointAt(i / 400);
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < least) [best, least] = [(i / 400) * LENGTH, d];
  }
  return best;
}
const STATION = nearest(46, -5.8);
const samples = curve.getSpacedPoints(160);
/** How far a point on the ground is from the middle of the line. */
export const metroGap = (x: number, z: number) =>
  Math.min(...samples.map((p) => Math.hypot(p.x - x, p.z - z)));

/** Runs a cross-section along the line, one strip per edge of the section. */
function sweep(
  section: ReadonlyArray<readonly [across: number, height: number]>,
  from = 0,
  to = LENGTH,
  size = 4.5
) {
  const steps = Math.max(2, Math.ceil((to - from) / 1.1));
  const points: number[] = [];
  const uvs: number[] = [];
  const [p, t, side] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / steps;
    curve.getPointAt(s / LENGTH, p);
    curve.getTangentAt(s / LENGTH, t);
    side.crossVectors(t, up).normalize();
    return section.map(([a, h]) => [p.x + side.x * a, p.y + h, p.z + side.z * a, s] as const);
  });
  let run = 0;
  for (let j = 0; j < section.length - 1; j++) {
    const wide = Math.hypot(section[j + 1][0] - section[j][0], section[j + 1][1] - section[j][1]);
    for (let i = 0; i < steps; i++) {
      const [a, b, c, d] = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]];
      for (const [q, v] of [
        [a, 0],
        [c, wide],
        [b, wide],
        [a, 0],
        [d, 0],
        [c, wide],
      ] as const) {
        points.push(q[0], q[1], q[2]);
        uvs.push(q[3] / size, (run + v) / size);
      }
    }
    run += wide;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

/** Piers stand here: clear of the crossings, the walks, the benches and the front doors. */
function piers() {
  const k = new Kit();
  const spots: Array<readonly [number, number, boolean]> = [
    [81.5, -11.9, false],
    [68, -9.3, false],
    [55.5, -7.2, false],
    [41.4, -5.1, false],
    [29.7, -2.7, false],
    [22.35, 5.6, true],
    [17.6, 15.4, true],
    [8.2, 30, true],
    [1.6, 38.4, false],
    [-6.4, 46.8, false],
    [-15.2, 54.7, false],
    [-27, 64, false],
    [-39, 72.6, false],
  ];
  for (const [x, z, flag] of spots) {
    const s = nearest(x, z) / LENGTH;
    const at = curve.getPointAt(s);
    const t = curve.getTangentAt(s);
    const turn = Math.atan2(t.x, t.z);
    const out = Math.hypot(at.x, at.z);
    // Beyond the edge of the town, piers reach down into the cloud.
    const foot = out > 44.6 ? -44 : 0;
    const p = new Kit();
    const tall = DECK - 1.12 - foot;
    p.box('ashlar', 1.35, tall - 1, 1.05, 0, foot, 0);
    if (foot === 0) p.box('ashlar', 1.75, 0.5, 1.45, 0, 0, 0).box('trim', 1.6, 0.1, 1.3, 0, 0.5, 0);
    p.box('trim', 1.55, 0.14, 1.25, 0, DECK - 2.2, 0);
    // The head widens to carry the deck.
    const head = new THREE.CylinderGeometry(1, 0.62, 1.05, 4, 1).rotateY(Math.PI / 4);
    head.scale(1.98, 1, 0.98);
    p.add(head, 'ashlar', 0, DECK - 1.6, 0);
    if (flag)
      for (const side of [-1, 1]) {
        const cloth = new THREE.Shape();
        cloth.moveTo(-0.5, 0);
        cloth.lineTo(0.5, 0);
        cloth.lineTo(0.5, -2.1);
        cloth.lineTo(0, -2.6);
        cloth.lineTo(-0.5, -2.1);
        cloth.closePath();
        p.add(
          new THREE.ShapeGeometry(cloth),
          'pennant',
          0,
          DECK - 2.3,
          side * 0.6,
          side > 0 ? 0 : Math.PI
        );
        const wreath = new THREE.TorusGeometry(0.22, 0.045, 6, 18, 4.6).rotateZ(-0.75);
        p.add(wreath, 'gilt', 0, DECK - 3.4, side * 0.61);
        p.box('iron', 1.16, 0.06, 0.06, 0, DECK - 2.33, side * 0.62);
      }
    k.place(boxed(p), at.x, 0, at.z, turn);
  }
  return k;
}

function platform(k: Kit) {
  const s = STATION / LENGTH;
  const at = curve.getPointAt(s);
  const t = curve.getTangentAt(s);
  // Local x runs along the line and the platform lies on the side away from the square.
  const p = new Kit();
  p.box('ashlar', 15, 0.7, 3, 0, DECK - 0.35, 3.35).box(
    'trim',
    15.3,
    0.12,
    3.2,
    0,
    DECK + 0.35,
    3.35
  );
  p.box('cyan', 14.8, 0.03, 0.1, 0, DECK + 0.47, 2);
  for (const x of [-5.4, 0, 5.4]) {
    p.box('ashlar', 1, DECK + 40, 1, x, -40.4, 3.6);
    p.cyl('iron', 0.08, 0.1, 3, x, DECK + 0.47, 4.2, 10);
  }
  const roof = new THREE.CylinderGeometry(4.6, 4.6, 14, 20, 1, false, -0.42, 0.84);
  roof
    .rotateZ(Math.PI / 2)
    .rotateX(-Math.PI / 2)
    .translate(0, DECK - 1, 3.6);
  p.add(roof, 'trim');
  p.box('glass', 14, 1, 0.06, 0, DECK + 0.6, 4.75).box(
    'iron',
    14.2,
    0.07,
    0.1,
    0,
    DECK + 1.6,
    4.75
  );
  for (const x of [-3.4, 3.4]) p.rounded('teak', 2, 0.42, 0.5, x, DECK + 0.47, 4.3);
  const board = new Kit();
  board.box('trim', 4.3, 0.62, 0.1, 0, 0, 0).add(signPlane('station', 4), 'sign', 0, 0.31, 0.06);
  p.place(board, 0, DECK + 2.7, 2.1, Math.PI);
  k.place(boxed(p), at.x, 0, at.z, Math.atan2(t.x, t.z) - Math.PI / 2);
}

/** Tunnel mouths, set into the hills at either end. */
function portals(k: Kit) {
  for (const s of [0.004, 0.996]) {
    const at = curve.getPointAt(s);
    const t = curve.getTangentAt(s);
    const p = new Kit();
    const arch = new THREE.Shape();
    arch.moveTo(-5, -9);
    arch.lineTo(5, -9);
    arch.lineTo(5, 6.6);
    arch.lineTo(-5, 6.6);
    arch.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-2.4, -1);
    hole.lineTo(-2.4, 2.4);
    hole.absarc(0, 2.4, 2.4, Math.PI, 0, true);
    hole.lineTo(2.4, -1);
    hole.closePath();
    arch.holes.push(hole);
    p.add(
      new THREE.ExtrudeGeometry(arch, { depth: 3, bevelEnabled: false }),
      'ashlar',
      0,
      DECK,
      -1.5
    );
    p.box('trim', 10.8, 0.5, 3.6, 0, DECK + 6.6, 0);
    p.add(new THREE.PlaneGeometry(5, 6), 'door', 0, DECK + 1.6, 0).add(
      new THREE.PlaneGeometry(5, 6),
      'door',
      0,
      DECK + 1.6,
      -0.02,
      Math.PI
    );
    k.place(boxed(p), at.x, 0, at.z, Math.atan2(t.x, t.z));
  }
}

function* buildLine(): Steps<THREE.Group> {
  const k = new Kit();
  // A box girder with raised kerbs, and the dark guideway between them.
  k.add(
    sweep([
      [-1.42, 0.02],
      [-1.42, 0.52],
      [-1.86, 0.52],
      [-1.98, -0.18],
      [-1.2, -1.12],
      [1.2, -1.12],
      [1.98, -0.18],
      [1.86, 0.52],
      [1.42, 0.52],
      [1.42, 0.02],
    ]),
    'ashlar'
  );
  k.add(
    sweep([
      [1.42, 0.02],
      [-1.42, 0.02],
    ]),
    'track'
  );
  for (const x of [-0.78, 0.78])
    k.add(
      sweep([
        [x + 0.2, 0.02],
        [x + 0.16, 0.12],
        [x - 0.16, 0.12],
        [x - 0.2, 0.02],
      ]),
      'guide'
    );
  k.add(
    sweep([
      [0.13, 0.02],
      [0.13, 0.2],
      [-0.13, 0.2],
      [-0.13, 0.02],
    ]),
    'iron'
  );
  yield;
  k.place(piers(), 0, 0, 0);
  yield;
  platform(k);
  portals(k);
  yield;
  return yield* raise(k);
}

/* ---------------------------------- Train --------------------------------- */

const CAR = 8.7;
const GAP = 0.34;
const CARS = 4;

/** A coach drawn out from a rounded section; the end coach narrows to a raked nose. */
function coach(nose: boolean) {
  const around = 44;
  const long = CAR;
  const rows = nose ? 34 : 8;
  const positions: number[] = [];
  const index: Record<'coach' | 'coachGlass' | 'cyan', number[]> = {
    coach: [],
    coachGlass: [],
    cyan: [],
  };
  const zone = 3.4;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    // Rows crowd together towards the nose, where the shape changes fastest.
    const z = nose ? -long / 2 + long * (1 - (1 - t) ** 1.55) : -long / 2 + long * t;
    const n = nose ? Math.max(0, (z - (long / 2 - zone)) / zone) : 0;
    const w = 1.6 * (1 - 0.5 * n ** 3.2) * (j === rows && nose ? 0.94 : 1);
    const top = 4.08 - 2.3 * n ** 2.3;
    const low = 0.56 + 0.16 * n ** 3;
    for (let i = 0; i < around; i++) {
      const a = (i / around) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const e = 0.4;
      positions.push(
        Math.sign(c) * Math.abs(c) ** e * w,
        (top + low) / 2 + (Math.sign(s) * Math.abs(s) ** e * (top - low)) / 2,
        z
      );
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < around; i++) {
      const a = j * around + i;
      const b = j * around + ((i + 1) % around);
      const quad = [a, b, a + around, b, b + around, a + around];
      const y = (positions[a * 3 + 1] + positions[b * 3 + 1] + positions[(a + around) * 3 + 1]) / 3;
      const x = Math.abs(positions[a * 3 + 0] + positions[b * 3]) / 2;
      const z = positions[a * 3 + 2];
      const n = Math.max(0, (z - (long / 2 - zone)) / zone);
      const sides = x > 1.24 && y > 1.95 && y < 3.4;
      const post =
        !nose || z < long / 2 - zone ? Math.abs((((z + long / 2) / 1.74) % 1) - 0.5) > 0.46 : false;
      const screen = nose && n > 0.2 && n < 0.9 && y > 1.95 - n * 0.4 && x < 1.32;
      if (screen || (sides && !post && Math.abs(z) < long / 2 - 0.25 && n < 0.8))
        index.coachGlass.push(...quad);
      else if (x > 1.4 && y > 1.12 && y < 1.32) index.cyan.push(...quad);
      else index.coach.push(...quad);
    }
  // Flat ends.
  for (const [j, flip] of [
    [0, false],
    [rows, true],
  ] as const)
    for (let i = 1; i < around - 1; i++) {
      const o = j * around;
      index[flip && nose ? 'coach' : 'coachGlass'].push(
        ...(flip ? [o, o + i, o + i + 1] : [o, o + i + 1, o + i])
      );
    }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  whole.setIndex(Object.values(index).flat());
  whole.computeVertexNormals();
  const k = new Kit();
  for (const [name, list] of Object.entries(index)) {
    if (!list.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', whole.attributes.position);
    g.setAttribute('normal', whole.attributes.normal);
    g.setAttribute('uv', new THREE.Float32BufferAttribute((positions.length / 3) * 2, 2));
    g.setIndex(list);
    k.add(g, name as MaterialName);
  }
  k.box('track', 2.1, 0.62, long * 0.72, 0, 0.08, nose ? -0.6 : 0);
  if (nose)
    for (const x of [-0.5, 0.5]) {
      const lamp = new THREE.CapsuleGeometry(0.075, 0.34, 4, 10).rotateZ(Math.PI / 2);
      k.add(lamp, 'cyan', x, 1.12, long / 2 + 0.02);
    }
  else k.box('track', 2.4, 2.9, GAP + 0.2, 0, 0.8, long / 2 + GAP / 2);
  k.box('trim', 1.3, 0.16, 2.6, 0, 4.02, -1);
  return buildStatic(k);
}

/** When the front of the train is where: minutes into the timetable, and metres along the line. */
const RUN = CARS * (CAR + GAP);
const STOP = STATION + RUN / 2;
const TIMETABLE: ReadonlyArray<readonly [minute: number, metres: number]> = [
  [0, STOP],
  [3, STOP],
  [17, LENGTH - 42],
  [21, LENGTH + RUN],
  [24, LENGTH + RUN],
  [28, LENGTH - 42],
  [40, STOP],
];
/** A quarter past the hour finds the train on the bend beside the square. */
const PHASE = 27;

function timetable(minute: number) {
  const t = (((minute - PHASE) % 40) + 40) % 40;
  const i = TIMETABLE.findIndex(([m]) => m > t) - 1;
  const [[m0, s0], [m1, s1]] = [TIMETABLE[i], TIMETABLE[i + 1]];
  const slope = (j: number) => {
    const n = TIMETABLE.length;
    if (j <= 0 || j >= n - 1) return 0;
    const before =
      (TIMETABLE[j][1] - TIMETABLE[j - 1][1]) / (TIMETABLE[j][0] - TIMETABLE[j - 1][0]);
    const after = (TIMETABLE[j + 1][1] - TIMETABLE[j][1]) / (TIMETABLE[j + 1][0] - TIMETABLE[j][0]);
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  // Smooth through each time, and at rest while it waits.
  const h = m1 - m0;
  const u = (t - m0) / h;
  return (
    s0 * (1 + 2 * u) * (1 - u) ** 2 +
    slope(i) * h * u * (1 - u) ** 2 +
    s1 * u * u * (3 - 2 * u) +
    slope(i + 1) * h * u * u * (u - 1)
  );
}

type Metro = {
  group: THREE.Group;
  /** Points along the deck, so the camera can tell when the line hides somebody. */
  beads: Crown[];
  update: (minute: number) => void;
};

export function* buildMetro(): Steps<Metro> {
  const group = new THREE.Group();
  group.add(yield* buildLine());
  const cars: THREE.Group[] = [];
  for (let i = 0; i < CARS; i++) {
    const car = coach(i === 0 || i === CARS - 1);
    const holder = new THREE.Group();
    // The last coach is the first one turned about.
    if (i === CARS - 1) car.rotation.y = Math.PI;
    holder.add(car);
    group.add(holder);
    cars.push(holder);
    yield;
  }
  const [front, back] = [new THREE.Vector3(), new THREE.Vector3()];
  const beads = Array.from({ length: 34 }, (_, i) =>
    curve.getPointAt((STATION + i * 2.6) / LENGTH)
  ).map(({ x, z }) => ({ x, y: DECK - 0.3, z, r: 1.6 }));
  return {
    group,
    beads,
    update(minute: number) {
      const head = timetable(minute);
      cars.forEach((car, i) => {
        const middle = head - CAR / 2 - i * (CAR + GAP);
        const [a, b] = [middle + CAR * 0.34, middle - CAR * 0.34];
        car.visible = b > 1 && a < LENGTH - 1;
        if (!car.visible) return;
        curve.getPointAt(a / LENGTH, front);
        curve.getPointAt(b / LENGTH, back);
        car.position.copy(front).lerp(back, 0.5);
        car.position.y = DECK + 0.05;
        car.rotation.y = Math.atan2(front.x - back.x, front.z - back.z);
      });
    },
  };
}
