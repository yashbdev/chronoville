/**
 * The country around the playable block: terraced cliffs with white villas,
 * gardens and waterfalls, and rock ledges under the island itself. It is split
 * into wedges so that whatever stands between the camera and the city can be
 * left out as the view turns.
 */
import * as THREE from 'three';
import { Kit } from '../../city3d/architecture';
import { disposeObject, random } from '../../city3d/landscape';
import { ISLAND_RADIUS } from '../../city3d/layout';
import type { Foliage, Plant, Species } from './foliage';
import { polar } from './map';
import { metroGap } from './metro';
import { boxed } from './surfaces';
import type { Steps } from '../steps';
import { raise } from './raise';
import { roomArch } from './textures';

const rad = (deg: number) => (deg * Math.PI) / 180;
const WEDGES = 8;
const SPAN = 360 / WEDGES;
const STEPS = 22;
const BOTTOM = -46;
/** Height of each terrace, by the bearing of its wedge: high behind the town on the right, low on the left. */
const HILLS: Record<number, readonly number[]> = {
  0: [-1, 4, 8],
  45: [0, 5],
  90: [0.6, 6, 12],
  135: [4, 11.5, 18.5],
  180: [2.8, 8.5, 12.5],
  225: [-1, 2.6, 4],
  270: [-3, 1, 5],
  315: [-1, 4],
};

/** Repeatable jitter shared by neighbouring wedges, so their edges meet. */
const jitter = (a: number, b: number, c: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

function geometry(points: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(new Array((points.length / 3) * 2).fill(0), 2)
  );
  g.computeVertexNormals();
  return g;
}

type V = [number, number, number];
const at = (angle: number, r: number, y: number): V => {
  const [x, z] = polar(angle, r);
  return [x, y, z];
};
const quad = (out: number[], a: V, b: V, c: V, d: V) =>
  out.push(...a, ...b, ...c, ...a, ...c, ...d);

/** One terrace: a broken rock face towards the city, with turf on top. */
function terrace(k: Kit, from: number, r0: number, r1: number, top: number, tier: number) {
  const ROWS = 12;
  const faces: number[] = [];
  const turf: number[] = [];
  const lip: number[] = [];
  const edge: V[][] = [];
  for (let i = 0; i <= STEPS; i++) {
    const angle = from + (SPAN * i) / STEPS;
    const id = Math.round(((angle + 360) % 360) * 4);
    const column: V[] = [];
    for (let j = 0; j <= ROWS; j++) {
      const t = j / ROWS;
      const y = BOTTOM + (top - BOTTOM) * Math.pow(t, 0.55);
      // Ledges step back as they rise.
      const r =
        r0 +
        (jitter(id, j, tier) - 0.5) * 3 +
        (jitter(Math.round(id / 24), 3, tier) - 0.5) * 4 -
        (1 - t) * 3 +
        (j % 2 ? 1.1 : 0) * (1 - t * 0.5);
      column.push(at(angle + (jitter(id, j, tier + 9) - 0.5) * 2.2, j === ROWS ? r0 : r, y));
    }
    edge.push(column);
  }
  for (let i = 0; i < STEPS; i++)
    for (let j = 0; j < ROWS; j++)
      quad(faces, edge[i + 1][j], edge[i][j], edge[i][j + 1], edge[i + 1][j + 1]);
  for (let i = 0; i < STEPS; i++) {
    const a = from + (SPAN * i) / STEPS;
    const b = from + (SPAN * (i + 1)) / STEPS;
    quad(turf, edge[i + 1][ROWS], edge[i][ROWS], at(a, r1, top), at(b, r1, top));
    quad(
      lip,
      at(a, r0 - 0.35, top - 0.7),
      at(b, r0 - 0.35, top - 0.7),
      at(b, r0 - 0.35, top + 0.12),
      at(a, r0 - 0.35, top + 0.12)
    );
  }
  // Close both ends, which show while the neighbouring wedge is hidden.
  for (const [column, angle, flip] of [
    [edge[0], from, false],
    [edge[STEPS], from + SPAN, true],
  ] as const)
    for (let j = 0; j < ROWS; j++) {
      const a = column[j];
      const b = column[j + 1];
      const c = at(angle, r1, b[1]);
      const d = at(angle, r1, a[1]);
      if (flip) quad(faces, a, d, c, b);
      else quad(faces, b, c, d, a);
    }
  const rock = new Kit();
  rock.add(geometry(faces), 'crag');
  k.place(boxed(rock), 0, 0, 0);
  k.add(geometry(turf), 'turf').add(geometry(lip), 'turf');
}

/** A white house of stacked rooms with arched windows, roof terraces and a pergola. */
function villa(rnd: () => number) {
  const k = new Kit();
  const garden: Array<[Species, number, number, number, number, number?]> = [];
  const w = 5.6 + rnd() * 3.4;
  const h = 3.2 + rnd() * 0.8;
  const d = 3.6 + rnd() * 1.2;
  const house = (bw: number, bh: number, bd: number, x: number, y: number, z: number) => {
    k.box('villa', bw, bh, bd, x, y, z).box('trim', bw + 0.34, 0.2, bd + 0.34, x, y + bh, z);
    const n = Math.max(2, Math.round(bw / 1.5));
    for (let i = 0; i < n; i++) {
      const wx = x + ((i + 0.5) / n - 0.5) * (bw - 0.3);
      k.arch('trim', 1.02, 2.14, wx, y + 0.4, z + bd / 2 + 0.01);
      if (i % 3 === 1)
        k.add(roomArch('cafe', 0.8, 1.98), 'interior', wx, y + 0.44, z + bd / 2 + 0.11);
      else k.arch('window', 0.8, 1.98, wx, y + 0.44, z + bd / 2 + 0.05);
    }
    for (const side of [-1, 1])
      k.arch('window', 0.7, 1.7, x + side * (bw / 2 + 0.02), y + 0.5, z, (side * Math.PI) / 2);
    if (rnd() > 0.68)
      garden.push([
        'trailing',
        x + (rnd() - 0.5) * bw * 0.6,
        y + bh + 0.3,
        z + bd / 2 - 0.1,
        0.9,
        0.5 + rnd() * 0.4,
      ]);
    garden.push([
      rnd() > 0.5 ? 'shrub' : 'flowering',
      x + (rnd() - 0.5) * bw * 0.7,
      y + bh + 0.05,
      z + bd * 0.3,
      0.8,
    ]);
  };
  house(w, h, d, 0, 0, 0);
  // An upper storey set back to one side leaves a terrace beside it.
  const side = rnd() > 0.5 ? 1 : -1;
  const uw = w * (0.46 + rnd() * 0.14);
  house(uw, h * 0.86, d * 0.8, side * (w - uw) * 0.42, h + 0.2, -0.35);
  const open = w - uw - 0.5;
  if (open > 1.6) {
    const x = -side * (w - open) * 0.46;
    for (const dx of [-1, 1])
      for (const z of [-0.8, d * 0.34])
        k.box('teak', 0.13, 2, 0.13, x + (dx * open) / 2.4, h + 0.2, z);
    for (let i = 0; i < 6; i++) k.box('teak', open, 0.1, 0.1, x, h + 2.2, -0.9 + i * 0.42);
  }
  for (let i = 0; i <= 14; i++) k.box('trim', 0.07, 0.6, 0.07, (i / 14 - 0.5) * w, h + 0.2, d / 2);
  k.box('trim', w + 0.1, 0.08, 0.12, 0, h + 0.8, d / 2);
  // A plinth takes up the slope.
  k.box('ashlar', w + 0.8, 2.4, d + 0.8, 0, -2.3, 0);
  for (const dx of [-0.42, 0.44]) garden.push(['shrub', dx * w, 0, d / 2 + 0.6, 0.9 + rnd() * 0.4]);
  return { model: boxed(k), garden };
}

function observatory() {
  const k = new Kit();
  k.cyl('villa', 5.6, 6, 3.4, 0, 0, 0, 32).cyl('trim', 5.9, 5.9, 0.35, 0, 3.4, 0, 32);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.arch('window', 0.9, 2.1, Math.sin(a) * 5.82, 0.6, Math.cos(a) * 5.82, a);
  }
  k.cyl('villa', 3.8, 3.8, 1.8, 0, 3.75, 0, 28).dome('trim', 3.9, 0, 5.55, 0);
  const tube = new THREE.CylinderGeometry(0.62, 0.8, 6, 16).rotateX(Math.PI / 2 - 0.5);
  k.add(tube, 'rail', 1.3, 8.6, 2.2);
  return k;
}

function spire() {
  const k = new Kit();
  k.cyl('villa', 6.5, 7, 2.2, 0, 0, 0, 32).cyl('trim', 7.4, 7.4, 0.4, 0, 2.2, 0, 32);
  k.cyl('glass', 3, 3.6, 4, 0, 2.6, 0, 20).cyl('trim', 6, 3.4, 0.7, 0, 6.6, 0, 32);
  const blade = new THREE.ConeGeometry(2.7, 22, 6);
  k.add(blade, 'glass', 0, 18.2, 0);
  for (const [lean, turn] of [
    [0.13, 0],
    [-0.13, 2.1],
    [0.1, 4.2],
  ]) {
    const rib = new THREE.CylinderGeometry(0.06, 0.34, 20, 8);
    rib
      .translate(0, 10, 0)
      .rotateZ(lean)
      .translate(2.6 * Math.sign(lean), 0, 0)
      .rotateY(turn);
    k.add(rib, 'trim', 0, 6.8, 0);
  }
  k.sphere('cyan', 0.45, 0, 29.6, 0);
  return k;
}

function fallTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const rnd = random(31);
  g.fillStyle = 'rgba(190,232,255,0.55)';
  g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 90; i++) {
    const [x, y, long] = [rnd() * 64, rnd() * 256, 30 + rnd() * 90];
    g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`;
    for (const top of [y, y - 256]) g.fillRect(x, top, 1 + rnd() * 3.5, long);
  }
  // Thin out towards both sides.
  g.globalCompositeOperation = 'destination-in';
  const edge = g.createLinearGradient(0, 0, 64, 0);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(0.25, 'rgba(0,0,0,1)');
  edge.addColorStop(0.75, 'rgba(0,0,0,1)');
  edge.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = edge;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(1, 2);
  return t;
}

const TINTS = ['#ffffff', '#e3efd2', '#f4efcb', '#d5e8d6', '#efe6ff'];

type Scenery = {
  group: THREE.Group;
  texture: THREE.Texture;
  /** Hides the hills that stand between the camera and the square. */
  update: (eye: THREE.Vector3) => void;
  dispose: () => void;
};

export function* buildScenery(foliage: Foliage, small: boolean): Steps<Scenery> {
  const group = new THREE.Group();
  const falls = fallTexture();
  const water = new THREE.MeshBasicMaterial({
    map: falls,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fall = (parent: THREE.Object3D, angle: number, r: number, top: number, width: number) => {
    const drop = top - BOTTOM * 0.9;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, drop, 1, 1), water);
    const [x, z] = polar(angle, r);
    mesh.position.set(x, top - drop / 2, z);
    mesh.rotation.y = rad(angle);
    parent.add(mesh);
  };

  const wedges: Array<{ wedge: THREE.Group; centre: number }> = [];
  for (let w = 0; w < WEDGES; w++) {
    const rnd = random(101 + w * 37);
    const centre = w * SPAN;
    const from = centre - SPAN / 2;
    const wedge = new THREE.Group();
    const k = new Kit();
    const plants = new Map<Species, Plant[]>();
    const add = (
      species: Species,
      x: number,
      y: number,
      z: number,
      s: number,
      more: Partial<Plant> = {}
    ) => {
      const tint = TINTS[Math.floor(rnd() * TINTS.length)];
      plants.set(species, [
        ...(plants.get(species) ?? []),
        { x, y, z, s, turn: rnd() * 6.28, tint, ...more },
      ]);
    };
    const spot = (species: Species, angle: number, r: number, y: number, s: number) => {
      const [x, z] = polar(angle, r);
      if (metroGap(x, z) > 4 + s) add(species, x, y, z, s);
    };
    const undergrowth = (): Species => {
      const n = rnd();
      return n > 0.8 ? 'flowering' : n > 0.68 ? 'bougainvillea' : 'shrub';
    };
    // Some wedges stop a terrace short, so sky and cloud show between the hills.
    const [low, middle, high] = HILLS[centre];
    const tiers = [
      [57, 68, low],
      [68, 83, middle],
      ...(high === undefined ? [] : [[83, 99, high] as const]),
    ] as ReadonlyArray<readonly [number, number, number]>;
    const summit = tiers[tiers.length - 1];
    for (const [tier, [r0, r1, top]] of tiers.entries()) {
      terrace(k, from, r0, r1, top, tier);
      // Plants cling to the rock below each terrace.
      for (let i = 0; i < (small ? 22 : 52); i++)
        spot(
          undergrowth(),
          from + rnd() * SPAN,
          r0 - 1.2 - rnd() * 1.2,
          top - 1.5 - rnd() * rnd() * 17,
          1 + rnd() * 1.9
        );
      const houses = tier === 2 ? 2 : 3;
      for (let i = 0; i < houses; i++) {
        const angle = from + SPAN * ((i + 0.3 + rnd() * 0.4) / houses);
        const r = r0 + 4 + rnd() * 2.4;
        const { model, garden } = villa(rnd);
        // The summit on the right belongs to the observatory.
        if (tier === 2 && Math.abs(angle - 153) < 12) continue;
        const [x, z] = polar(angle, r);
        if (metroGap(x, z) < 9 || rnd() > 0.8) continue;
        const turn = rad(angle) + Math.PI + (rnd() - 0.5) * 0.5;
        const size = 1.15 + rnd() * 0.25;
        k.place(model, x, top, z, turn, size);
        for (const [species, gx, gy, gz, s, tall] of garden)
          add(
            species,
            x + (gx * Math.cos(turn) + gz * Math.sin(turn)) * size,
            top + gy * size,
            z + (gz * Math.cos(turn) - gx * Math.sin(turn)) * size,
            s * size,
            { tall, turn: species === 'trailing' ? turn : undefined }
          );
      }
      for (let i = 0; i < (small ? 14 : 34); i++) {
        const angle = from + rnd() * SPAN;
        const r = r0 + 1.2 + rnd() * (r1 - r0 - 1.8);
        const n = rnd();
        const species = n > 0.7 ? 'farViolet' : n > 0.26 ? 'farGreen' : 'farCypress';
        spot(
          species,
          angle,
          r,
          top - 0.25,
          species === 'farCypress' ? 0.9 + rnd() * 0.6 : 0.62 + rnd() * 0.5
        );
      }
      // Greenery spills over the lip of each terrace.
      for (let i = 0; i < (small ? 24 : 56); i++)
        spot(
          undergrowth(),
          from + rnd() * SPAN,
          r0 - 0.5 + rnd() * 1.7,
          top - 0.7 - rnd() * 0.9,
          1 + rnd() * 1.2
        );
      if ((w + tier) % 2 === 0)
        fall(wedge, from + SPAN * (0.2 + rnd() * 0.6), r0 - 3.2, top + 0.1, 2.2 + rnd() * 2.4);
      yield;
    }
    // The observatory looks down from the highest ground, and a spire from the hill in front.
    if (centre === 135) {
      const [x, z] = polar(153, 88);
      k.place(boxed(observatory()), x, summit[2], z, rad(153) + Math.PI);
    }
    if (centre === 0) {
      const [x, z] = polar(12, 90);
      k.place(boxed(spire()), x, summit[2], z, rad(12) + Math.PI);
    }
    // Ledges hanging from the island's own rock.
    for (let i = 0; i < 4; i++) {
      const angle = from + SPAN * ((i + 0.2 + rnd() * 0.6) / 4);
      const y = -3.4 - rnd() * 5;
      const r = ISLAND_RADIUS - 1.2 - rnd() * 1.4;
      const ledge = new Kit();
      const [x, z] = polar(angle, r);
      ledge.add(
        new THREE.DodecahedronGeometry(2.6 + rnd() * 1.6, 1).scale(1.25, 0.8, 1),
        'crag',
        x,
        y - 1.2,
        z,
        rad(angle)
      );
      k.place(boxed(ledge), 0, 0, 0);
      k.cyl('turf', 2.5, 2.3, 0.4, x, y + 0.5, z, 9);
      for (let j = 0; j < 8; j++)
        spot(
          undergrowth(),
          angle + (rnd() - 0.5) * 5,
          r + 0.3 + rnd() * 1.6,
          y + 0.5 - rnd() * 0.6,
          1 + rnd()
        );
      if (rnd() > 0.45)
        spot(rnd() > 0.5 ? 'farGreen' : 'farViolet', angle, r + 0.6, y + 0.6, 0.45 + rnd() * 0.2);
    }
    if (w % 2) fall(wedge, centre + 7, ISLAND_RADIUS + 1.4, -0.4, 2.4);

    for (const [species, spots] of plants) {
      wedge.add(foliage.plant(species, spots, false));
      yield;
    }
    wedge.add(yield* raise(k));
    // Too far out for the sun's shadow map.
    wedge.traverse((o) => (o.castShadow = o.receiveShadow = false));
    group.add(wedge);
    wedges.push({ wedge, centre });
  }

  return {
    group,
    texture: falls,
    update(eye: THREE.Vector3) {
      const out = Math.hypot(eye.x, eye.z);
      const angle = (Math.atan2(eye.x, eye.z) * 180) / Math.PI;
      for (const { wedge, centre } of wedges) {
        const apart = Math.abs(((angle - centre + 540) % 360) - 180);
        wedge.visible = out < 48 || apart > 78;
      }
    },
    dispose() {
      group.removeFromParent();
      falls.dispose();
      disposeObject(group);
    },
  };
}
