/**
 * Trees and planting. Timber is real branching geometry; leaves and blossom are
 * small cut-out cards painted in code and hung on the twigs in uneven clumps,
 * so crowns have gaps, depth and a broken shadow.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { random } from '../../city3d/landscape';
import type { Steps } from '../steps';

type Rnd = () => number;
type G = CanvasRenderingContext2D;

/* ---------------------------------- Paint --------------------------------- */

const CELL = 512;
const CELLS = ['violet', 'violetB', 'pink', 'leaf', 'fine', 'frond', 'mixed', 'vine'] as const;
export type Cell = (typeof CELLS)[number];

const hsl = (h: number, s: number, l: number) => `hsl(${h} ${s}% ${l}%)`;

/** Uneven spots within a cell, gathered round a few centres so that gaps stay open. */
function clumps(rnd: Rnd, centres: number, each: number, spread: number) {
  const out: Array<[number, number]> = [];
  for (let c = 0; c < centres; c++) {
    const a = (c / centres) * 6.283 + rnd() * 0.9;
    const d = c === 0 ? 0.05 : 0.14 + rnd() * 0.17;
    const [cx, cy] = [0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d * 0.92];
    for (let i = 0; i < each; i++) {
      const b = rnd() * 6.283;
      const r = Math.sqrt(rnd()) * spread;
      const x = cx + Math.cos(b) * r;
      const y = cy + Math.sin(b) * r;
      if (Math.hypot(x - 0.5, y - 0.5) < 0.445) out.push([x * CELL, y * CELL]);
    }
  }
  return out;
}

function leafShape(g: G, x: number, y: number, long: number, wide: number, turn: number) {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(wide, -long * 0.45, 0, -long);
  g.quadraticCurveTo(-wide, -long * 0.45, 0, 0);
  g.fill();
  g.restore();
}

/** One small trumpet flower: five soft petals round a dark throat. */
function floret(
  g: G,
  x: number,
  y: number,
  r: number,
  hue: number,
  sat: number,
  light: number,
  rnd: Rnd
) {
  const turn = rnd() * 6;
  const squash = 0.62 + rnd() * 0.38;
  g.save();
  g.translate(x, y);
  g.rotate(rnd() * 3);
  g.scale(1, squash);
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * 6.283;
    g.fillStyle = hsl(hue + (rnd() - 0.5) * 9, sat, light + (rnd() - 0.4) * 9 - Math.sin(a) * 5);
    g.beginPath();
    g.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.56, r * 0.42, a, 0, 7);
    g.fill();
  }
  g.fillStyle = hsl(hue - 4, sat, Math.max(18, light - 30));
  g.beginPath();
  g.arc(0, 0, r * 0.2, 0, 7);
  g.fill();
  g.restore();
}

function leaves(
  g: G,
  rnd: Rnd,
  spots: Array<[number, number]>,
  long: number,
  hue: number,
  light = 1
) {
  spots.forEach(([x, y], i) => {
    const t = i / spots.length;
    // Shaded leaves lie underneath, sunlit ones on top.
    const l = (17 + t * 24 + (1 - y / CELL) * 8 + rnd() * 7) * light;
    g.fillStyle = hsl(hue + (rnd() - 0.5) * 20 - t * 6, 32 + rnd() * 15, l);
    const turn = Math.atan2(x - CELL / 2, CELL / 2 - y) + (rnd() - 0.5) * 2.2;
    const size = long * (0.7 + rnd() * 0.6);
    leafShape(g, x, y, size, size * 0.42, turn);
    g.strokeStyle = `hsl(${hue - 8} 45% ${l + 11}% / .55)`;
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.sin(turn) * size * 0.8, y - Math.cos(turn) * size * 0.8);
    g.stroke();
  });
}

function twigs(g: G, rnd: Rnd, n: number) {
  g.strokeStyle = 'hsl(24 22% 26%)';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rnd();
    g.lineWidth = 2 + rnd() * 2.5;
    g.beginPath();
    g.moveTo(CELL / 2, CELL / 2);
    const [x, y] = [0.5 + Math.cos(a) * 0.32, 0.5 + Math.sin(a) * 0.32];
    g.quadraticCurveTo(
      CELL * (0.5 + Math.cos(a + 0.5) * 0.18),
      CELL * (0.5 + Math.sin(a + 0.5) * 0.18),
      x * CELL,
      y * CELL
    );
    g.stroke();
  }
}

function blossom(
  g: G,
  rnd: Rnd,
  hue: number,
  sat: number,
  low: number,
  high: number,
  green: number
) {
  twigs(g, rnd, 6);
  leaves(g, rnd, clumps(rnd, 5, green, 0.15), 40, 96, 0.95);
  const spots = clumps(rnd, 7, 34, 0.125);
  spots
    .map((s) => ({ s, k: rnd() }))
    .sort((a, b) => a.k - b.k)
    .forEach(({ s: [x, y], k }) => {
      const up = 1 - y / CELL;
      floret(
        g,
        x,
        y,
        11 + rnd() * 8,
        hue + (rnd() - 0.5) * 14,
        sat,
        low + (high - low) * (k * 0.7 + up * 0.3),
        rnd
      );
    });
}

const DRAW: Record<Cell, (g: G, rnd: Rnd) => void> = {
  violet: (g, rnd) => blossom(g, rnd, 277, 64, 60, 87, 1),
  violetB: (g, rnd) => blossom(g, rnd, 286, 56, 65, 90, 4),
  pink: (g, rnd) => blossom(g, rnd, 327, 72, 58, 82, 12),
  leaf(g, rnd) {
    twigs(g, rnd, 5);
    leaves(
      g,
      rnd,
      clumps(rnd, 7, 30, 0.15).sort(() => rnd() - 0.5),
      58,
      98
    );
  },
  fine(g, rnd) {
    // Upright sprays of scale-like foliage, for cypress and rosemary.
    const spots = clumps(rnd, 7, 95, 0.17).sort(() => rnd() - 0.5);
    spots.forEach(([x, y], i) => {
      const t = i / spots.length;
      g.strokeStyle = hsl(100 + rnd() * 24, 28 + rnd() * 14, 13 + t * 23 + rnd() * 7);
      g.lineWidth = 2.5 + rnd() * 3;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      const lean = (rnd() - 0.5) * 22;
      g.quadraticCurveTo(x + lean * 0.2, y - 16, x + lean, y - 26 - rnd() * 22);
      g.stroke();
    });
  },
  frond(g, rnd) {
    // One arching leaf, seen flat, its stalk at the foot of the cell.
    const n = 30;
    for (const side of [-1, 1])
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const y = CELL * (0.93 - t * 0.86);
        const long = CELL * 0.4 * Math.sin(Math.PI * (0.13 + t * 0.85)) * (0.9 + rnd() * 0.16);
        g.fillStyle = hsl(94 + rnd() * 16, 46, 22 + t * 12 + rnd() * 10 + (side > 0 ? 6 : 0));
        leafShape(g, CELL / 2, y, long, 15, side * (1.22 - t * 0.62));
      }
    g.strokeStyle = hsl(84, 42, 46);
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(CELL / 2, CELL * 0.99);
    g.lineTo(CELL / 2, CELL * 0.08);
    g.stroke();
  },
  mixed(g, rnd) {
    // Low planting: leaves with a scatter of small flowers among them.
    leaves(
      g,
      rnd,
      clumps(rnd, 7, 30, 0.16).sort(() => rnd() - 0.5),
      46,
      100
    );
    for (const [x, y] of clumps(rnd, 6, 9, 0.17)) {
      const kind = rnd();
      floret(
        g,
        x,
        y,
        11 + rnd() * 6,
        kind > 0.45 ? 288 : 325,
        kind > 0.85 ? 20 : 66,
        62 + rnd() * 20,
        rnd
      );
    }
  },
  vine(g, rnd) {
    // Bougainvillea hanging from the top of the cell.
    for (let s = 0; s < 9; s++) {
      let [x, y] = [CELL * (0.14 + (s / 8) * 0.72), CELL * 0.04];
      const end = CELL * (0.5 + rnd() * 0.45);
      while (y < end) {
        y += 9;
        x += (rnd() - 0.5) * 11;
        g.fillStyle = hsl(98 + rnd() * 14, 44, 18 + rnd() * 20);
        leafShape(g, x, y, 30 + rnd() * 12, 12, Math.PI + (rnd() - 0.5) * 2.6);
        if (rnd() > 0.32)
          floret(
            g,
            x + (rnd() - 0.5) * 34,
            y,
            11 + rnd() * 7,
            322 + rnd() * 12,
            74,
            46 + rnd() * 26,
            rnd
          );
      }
    }
  },
};

/** The painted cards on one sheet. Clear texels keep the colour next to them, so edges stay clean. */
function* sheet(): Steps<THREE.DataTexture> {
  const [w, h] = [CELL * 4, CELL * 2];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  for (const [i, name] of CELLS.entries()) {
    g.save();
    g.translate((i % 4) * CELL, Math.floor(i / 4) * CELL);
    g.beginPath();
    g.rect(0, 0, CELL, CELL);
    g.clip();
    DRAW[name](g, random(4001 + i * 97));
    g.restore();
    yield;
  }
  const image = g.getImageData(0, 0, w, h);
  const p = image.data;
  for (let i = 0; i < CELLS.length; i++) {
    yield;
    const [x0, y0] = [(i % 4) * CELL, Math.floor(i / 4) * CELL];
    const sum = [0, 0, 0, 0];
    const each = (fn: (at: number) => void) => {
      for (let y = y0; y < y0 + CELL; y++) for (let x = x0; x < x0 + CELL; x++) fn((y * w + x) * 4);
    };
    each((at) => {
      if (p[at + 3] < 200) return;
      for (let k = 0; k < 3; k++) sum[k] += p[at + k];
      sum[3]++;
    });
    each((at) => {
      if (p[at + 3] > 60) return;
      for (let k = 0; k < 3; k++) p[at + k] = sum[k] / Math.max(1, sum[3]);
    });
  }
  const t = new THREE.DataTexture(new Uint8Array(p.buffer), w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Light passes round and through leaves, so shaded sides stay soft and green. */
function* leafMaterial(): Steps<THREE.MeshLambertMaterial> {
  const m = new THREE.MeshLambertMaterial({
    map: yield* sheet(),
    vertexColors: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
  });
  m.defines = { TRANSLUCENT: 'true', ONE_SAMPLE: '' };
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      // Cards take the light of the crown they belong to, from either side.
      .replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'
      )
      .replace(
        '#include <lights_lambert_pars_fragment>',
        THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
          'saturate( dot( geometryNormal, directLight.direction ) )',
          'saturate( dot( geometryNormal, directLight.direction ) * 0.62 + 0.38 )'
        )
      )
      // A card seen from its edge would be a hard streak, so it thins out instead. Small mip
      // levels would otherwise lose their leaves altogether.
      .replace(
        '#include <alphatest_fragment>',
        'vec3 plane = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );\n' +
          'diffuseColor.a *= smoothstep( 0.1, 0.36, abs( dot( plane, normalize( vViewPosition ) ) ) );\n' +
          'diffuseColor.a *= 1.0 + 0.32 * max( 0.0, log2( max( length( dFdx( vMapUv * vec2( 2048.0, 1024.0 ) ) ), 1.0 ) ) );\n#include <alphatest_fragment>'
      );
  };
  return m;
}

/* ---------------------------------- Cards --------------------------------- */

type Card = {
  at: THREE.Vector3;
  size: number;
  cell: Cell;
  /** The way its face looks. */
  face: THREE.Vector3;
  /** The way light treats it: out from the middle of the crown. */
  out: THREE.Vector3;
  roll?: number;
  /** Height over width. */
  tall?: number;
  /** Brightness, from the shade inside a crown to its sunlit rim. */
  shade?: number;
  /** The card hangs from, or stands on, `at` instead of being centred there. */
  foot?: 1 | -1;
};

function cards(list: Card[]) {
  const n = list.length;
  const pos = new Float32Array(n * 12);
  const normal = new Float32Array(n * 12);
  const colour = new Float32Array(n * 12);
  const uv = new Float32Array(n * 8);
  const index: number[] = [];
  const [side, up, v] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const world = new THREE.Vector3(0, 1, 0);
  list.forEach(({ at, size, cell, face, out, roll = 0, tall = 1, shade = 1, foot }, i) => {
    side.crossVectors(world, face);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize().applyAxisAngle(face, roll);
    up.crossVectors(face, side).normalize();
    const c = CELLS.indexOf(cell);
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].forEach(([a, b], k) => {
      const lift = foot ? (b + foot) / 2 : b / 2;
      v.copy(at)
        .addScaledVector(side, (a * size) / 2)
        .addScaledVector(up, lift * size * tall);
      v.toArray(pos, (i * 4 + k) * 3);
      v.copy(out)
        .addScaledVector(side, a * 0.35)
        .addScaledVector(up, b * 0.35)
        .normalize()
        .toArray(normal, (i * 4 + k) * 3);
      colour.fill(shade * (b > 0 ? 1.04 : 0.93), (i * 4 + k) * 3, (i * 4 + k) * 3 + 3);
      uv[(i * 4 + k) * 2] = ((c % 4) + 0.5 + a * 0.496) / 4;
      uv[(i * 4 + k) * 2 + 1] = (Math.floor(c / 4) + 0.5 - b * 0.496) / 2;
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

const jumble = (rnd: Rnd) =>
  new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();

/** Hangs cards on a set of twig ends. */
function canopy(
  points: THREE.Vector3[],
  size: number,
  pick: (rnd: Rnd, at: THREE.Vector3) => Cell,
  seed: number,
  crossed = false
) {
  const rnd = random(seed);
  const box = new THREE.Box3().setFromPoints(points);
  const centre = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  centre.y -= half.y * 0.35;
  const list: Card[] = [];
  for (const p of points) {
    const out = p.clone().sub(centre);
    const depth = Math.hypot(out.x / half.x, out.y / (half.y * 1.35), out.z / half.z);
    out.normalize();
    const shade =
      (0.62 + 0.42 * THREE.MathUtils.smoothstep(depth, 0.25, 0.95)) *
      (0.88 + rnd() * 0.24) *
      (0.82 + 0.18 * THREE.MathUtils.smoothstep(out.y, -0.5, 0.6));
    const cell = pick(rnd, p);
    const s = size * (0.72 + rnd() * 0.6);
    const face = out.clone().multiplyScalar(0.7).add(jumble(rnd)).normalize();
    list.push({ at: p, size: s, cell, face, out, roll: rnd() * 6.28, shade });
    if (crossed)
      list.push({
        at: p.clone().addScaledVector(jumble(rnd), size * 0.2),
        size: s * 0.9,
        cell,
        face: face.clone().cross(jumble(rnd)).normalize(),
        out,
        roll: rnd() * 6.28,
        shade: shade * 0.95,
      });
  }
  return cards(list);
}

/* ------------------------------- Grown timber ------------------------------ */

type Habit = {
  height: number;
  /** Height at which the trunk forks. */
  fork: number;
  /** Lean of the main limbs away from upright, in radians. */
  spread: number;
  limbs: number;
  levels: number;
  radius: number;
  seed: number;
  stems?: number;
  /** Only the trunk and main limbs are drawn, simply: the twigs are out of sight in the crown. */
  bare?: boolean;
};

/** A branching skeleton: tapered, slightly crooked tubes, each forking into thinner ones. */
function grow({ height, fork, spread, limbs, levels, radius, seed, stems = 1, bare }: Habit) {
  const rnd = random(seed);
  const wood: THREE.BufferGeometry[] = [];
  const ends: THREE.Vector3[] = [];
  const branch = (
    from: THREE.Vector3,
    way: THREE.Vector3,
    long: number,
    thick: number,
    level: number
  ) => {
    const steps = level === 0 ? 5 : 3;
    const around = bare ? 4 : level === 0 ? 8 : level === 1 ? 6 : 4;
    const path = [from.clone()];
    const dir = way.clone();
    for (let i = 0; i < steps; i++) {
      dir.addScaledVector(jumble(rnd), level === 0 ? 0.13 : 0.24);
      if (level > 0) dir.y += 0.07;
      dir.normalize();
      path.push(path[i].clone().addScaledVector(dir, long / steps));
    }
    const thin = level === levels ? 0.3 : 0.62;
    const g = new THREE.CylinderGeometry(1, 1, 1, around, steps, true);
    const p = g.attributes.position;
    const [side, front, tangent] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let j = 0; j <= steps; j++) {
      const at = steps - j; // Rows run from the top down.
      tangent
        .copy(path[Math.min(steps, at + 1)])
        .sub(path[Math.max(0, at - 1)])
        .normalize();
      side
        .crossVectors(
          tangent,
          Math.abs(tangent.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
        )
        .normalize();
      front.crossVectors(side, tangent);
      const t = at / steps;
      const flare = level === 0 ? 1 + 0.75 * (1 - Math.min(1, t * 3)) ** 2 : 1;
      const r = thick * (1 - t * (1 - thin)) * flare;
      for (let i = 0; i <= around; i++) {
        const a = (i / around) * Math.PI * 2;
        p.setXYZ(
          j * (around + 1) + i,
          path[at].x + (side.x * Math.cos(a) + front.x * Math.sin(a)) * r,
          path[at].y + (side.y * Math.cos(a) + front.y * Math.sin(a)) * r,
          path[at].z + (side.z * Math.cos(a) + front.z * Math.sin(a)) * r
        );
      }
    }
    g.computeVertexNormals();
    if (!bare || level < levels) wood.push(g);
    if (level >= levels - 1)
      for (let i = level === levels ? 1 : 2; i <= steps; i++) ends.push(path[i].clone());
    if (level === levels) return;
    const n = level === 0 ? limbs : 3;
    const start = rnd() * 6;
    for (let i = 0; i < n; i++) {
      const a = start + (i / n) * 6.283 + (rnd() - 0.5) * 0.7;
      const lean = spread * (level === 0 ? 0.75 + rnd() * 0.45 : 0.8 + rnd() * 0.5);
      const on = level === 0 ? 1 - rnd() * 0.22 : 0.55 + (i / n) * 0.45;
      const root = path[Math.floor(on * steps)]
        .clone()
        .lerp(path[Math.min(steps, Math.floor(on * steps) + 1)], (on * steps) % 1);
      side
        .crossVectors(
          dir,
          Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
        )
        .normalize();
      front.crossVectors(side, dir);
      const next = dir
        .clone()
        .multiplyScalar(Math.cos(lean))
        .addScaledVector(side, Math.cos(a) * Math.sin(lean))
        .addScaledVector(front, Math.sin(a) * Math.sin(lean))
        .normalize();
      const reach = level === 0 ? (height - fork) * 0.62 : long * 0.62;
      branch(
        root,
        next,
        reach * (0.8 + rnd() * 0.4),
        thick * thin * (level === 0 ? 0.72 : 0.66),
        level + 1
      );
    }
  };
  for (let s = 0; s < stems; s++) {
    const a = (s / stems) * 6.283;
    const lean = stems > 1 ? 0.28 : 0.04;
    branch(
      new THREE.Vector3(
        Math.cos(a) * radius * (stems - 1) * 0.7,
        0,
        Math.sin(a) * radius * (stems - 1) * 0.7
      ),
      new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize(),
      fork,
      radius,
      0
    );
  }
  const timber = mergeGeometries(wood)!;
  wood.forEach((g) => g.dispose());
  return { timber, ends };
}

/** Bark for grown trees: brown-grey, streaked along the grain. */
function barkTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const rnd = random(71);
  g.fillStyle = '#7d6a5b';
  g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `hsl(${22 + rnd() * 12} ${12 + rnd() * 12}% ${22 + rnd() * 36}% / .5)`;
    g.fillRect(rnd() * 64, rnd() * 256, 1 + rnd() * 2.5, 12 + rnd() * 50);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* --------------------------------- Species -------------------------------- */

type Layer = { geometry: THREE.BufferGeometry; material: THREE.Material };
export type Species =
  /** The tree by the café, at full detail. */
  | 'showpiece'
  | 'jacaranda'
  | 'green'
  | 'crape'
  | 'cypress'
  /** Light versions for the hills. */
  | 'farViolet'
  | 'farGreen'
  | 'farCypress'
  | 'shrub'
  | 'flowering'
  | 'bougainvillea'
  | 'cycad'
  | 'trailing'
  | 'tuft';

export type Plant = {
  x: number;
  y: number;
  z: number;
  /** Overall size, and height against width. */
  s: number;
  tall?: number;
  turn?: number;
  tint?: string;
};

/** How high the middle of each crown is and how far it reaches, at size 1. */
export const CROWNS: Partial<Record<Species, readonly [y: number, r: number]>> = {
  showpiece: [6, 4.4],
  jacaranda: [6, 4.2],
  green: [4.6, 2.3],
  crape: [3.4, 1.8],
  cypress: [3.2, 0.8],
};

export type Foliage = {
  /** Plants one species at many places. `near` plants cast and take shadows. */
  plant: (species: Species, spots: Plant[], near?: boolean) => THREE.Group;
  dispose: () => void;
};

export function* createFoliage(jacaranda: GLTF | null, small: boolean): Steps<Foliage> {
  const leaf = yield* leafMaterial();
  const bark = new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 1 });
  const made = new Map<Species, Layer[]>();
  const owned: THREE.Material[] = [leaf, bark];
  const RAW = 0.42;

  const violet = (rnd: Rnd): Cell => (rnd() > 0.42 ? 'violet' : 'violetB');
  /** The scanned skeleton: the detailed one for the showpiece, the light one elsewhere. */
  const fromScan = (
    detail: 0 | 1,
    share: number,
    size: number,
    crossed: boolean
  ): Layer[] | null => {
    const scene = jacaranda?.scene;
    const points = scene?.getObjectByName('foliage') as THREE.Points | undefined;
    if (!scene || !points) return null;
    const layers = [`trunk${detail}`, `limbs${detail}`].map((name) => {
      const mesh = scene.getObjectByName(name) as THREE.Mesh;
      const material = (mesh.material as THREE.MeshStandardMaterial).clone();
      material.color.setRGB(1.75, 1.6, 1.45);
      owned.push(material);
      return { geometry: mesh.geometry.clone().scale(RAW, RAW, RAW), material };
    });
    const p = points.geometry.attributes.position;
    const rnd = random(19);
    const at: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i).multiplyScalar(RAW);
      // Bare lower limbs, and pockets of sky further up.
      const pocket = Math.sin(v.x * 1.7 + 1) * Math.sin(v.y * 2 + 0.6) * Math.sin(v.z * 1.6 + 2.2);
      if (rnd() < share && v.y > 3.5 + rnd() * 0.5 && pocket < 0.42) at.push(v);
    }
    // Lower twigs carry a little fresh leaf among the flowers.
    const crown = canopy(
      at,
      size,
      (r, v) => (r() < (v.y < 4.4 ? 0.12 : 0.025) ? 'leaf' : violet(r)),
      77,
      crossed
    );
    return [...layers, { geometry: crown, material: leaf }];
  };
  const grown = (
    habit: Habit,
    size: number,
    pick: (r: Rnd, at: THREE.Vector3) => Cell,
    share = 1
  ): Layer[] => {
    const { timber, ends } = grow(habit);
    const rnd = random(habit.seed + 5);
    const at = ends.filter(() => rnd() < share);
    return [
      { geometry: timber, material: bark },
      { geometry: canopy(at, size, pick, habit.seed + 9), material: leaf },
    ];
  };

  /** A low rounded plant: cards standing out from the ground in every direction. */
  const mound = (
    n: number,
    size: number,
    r: number,
    h: number,
    pick: (r: Rnd) => Cell,
    seed: number
  ): Layer[] => {
    const rnd = random(seed);
    const list: Card[] = [];
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + rnd();
      const up = Math.sqrt((i + 0.5) / n);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const flat = Math.sqrt(1 - up * up * 0.92);
      const out = new THREE.Vector3(c * flat, up * 0.9 + 0.12, s * flat).normalize();
      const at = new THREE.Vector3(
        c * r * flat * 0.72,
        h * (0.28 + up * 0.52),
        s * r * flat * 0.72
      );
      list.push({
        at,
        size: size * (0.75 + rnd() * 0.5),
        cell: pick(rnd),
        face: out.clone().add(jumble(rnd).multiplyScalar(0.7)).normalize(),
        out,
        roll: (rnd() - 0.5) * 1.6,
        shade: 0.62 + up * 0.34 + rnd() * 0.12,
      });
    }
    return [{ geometry: cards(list), material: leaf }];
  };

  const cypress = (rows: number, around: number, size: number): Layer[] => {
    const rnd = random(23);
    const list: Card[] = [];
    const width = (t: number) =>
      0.62 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.6)) ** 0.8 * (1 - t ** 3.2);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < around; i++) {
        const t = (j + rnd() * 0.8) / rows;
        const a = (i / around) * 6.283 + j * 0.9 + rnd() * 0.5;
        const out = new THREE.Vector3(Math.cos(a), 0.28, Math.sin(a)).normalize();
        const w = width(t);
        list.push({
          at: new THREE.Vector3(out.x * w * 0.82, 0.35 + t * 5.6, out.z * w * 0.82),
          size: size * (0.5 + w * 0.9) * (0.85 + rnd() * 0.3),
          tall: 1.5,
          cell: 'fine',
          face: out.clone().add(jumble(rnd).multiplyScalar(0.45)).normalize(),
          out,
          roll: (rnd() - 0.5) * 0.4,
          shade: 0.72 + rnd() * 0.36,
        });
      }
    const core = new THREE.LatheGeometry(
      Array.from(
        { length: 9 },
        (_, i) => new THREE.Vector2(width(i / 8) * 0.74 + 0.01, 0.25 + (i / 8) * 5.75)
      ),
      8
    );
    const shadeOf = new THREE.MeshLambertMaterial({ color: '#1f3524' });
    owned.push(shadeOf);
    return [
      { geometry: core, material: shadeOf },
      { geometry: cards(list), material: leaf },
    ];
  };

  const cycad = (): Layer[] => {
    const rnd = random(61);
    const list: THREE.BufferGeometry[] = [];
    const n = 15;
    for (let i = 0; i < n; i++) {
      // Each leaf is a strip bent over by its own weight.
      const g = new THREE.PlaneGeometry(0.62, 1.7, 1, 5).translate(0, 0.85, 0);
      const p = g.attributes.position;
      const uv = g.attributes.uv;
      const lift = 0.35 + (i / n) * 0.95 + rnd() * 0.12;
      const long = 0.75 + rnd() * 0.35;
      const c = CELLS.indexOf('frond');
      for (let v = 0; v < p.count; v++) {
        const t = p.getY(v) / 1.7;
        const bend = lift - t * 0.95;
        p.setXYZ(
          v,
          p.getX(v),
          0.1 + Math.sin(bend) * t * 1.55 * long + t * 0.35,
          Math.cos(bend) * t * 1.35 * long
        );
        uv.setXY(
          v,
          ((c % 4) + 0.5 + (uv.getX(v) - 0.5) * 0.98) / 4,
          (Math.floor(c / 4) + 1 - uv.getY(v) * 0.99) / 2
        );
      }
      g.rotateY(i * 2.39996);
      const colour = new Float32Array(p.count * 3).fill(0.85 + rnd() * 0.25);
      g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
      const normal = g.attributes.normal;
      for (let v = 0; v < p.count; v++) {
        const d = new THREE.Vector3(p.getX(v) * 0.5, 0.9, p.getZ(v) * 0.5).normalize();
        normal.setXYZ(v, d.x, d.y, d.z);
      }
      list.push(g);
    }
    return [{ geometry: mergeGeometries(list)!, material: leaf }];
  };

  /** Curtains of flowers hanging from an edge that runs along x, falling towards +z. */
  const trailing = (): Layer[] => {
    const rnd = random(87);
    const list: Card[] = [];
    const out = new THREE.Vector3(0, 0.35, 1).normalize();
    for (let i = 0; i < 11; i++) {
      const x = (i / 10 - 0.5) * 1.7 + (rnd() - 0.5) * 0.2;
      list.push({
        at: new THREE.Vector3(x, 0.12 + rnd() * 0.12, 0.1 + rnd() * 0.16),
        size: 0.95 + rnd() * 0.3,
        tall: 1.35 + rnd() * 1.1,
        cell: 'vine',
        face: new THREE.Vector3((rnd() - 0.5) * 1.1, 0.1, 1).normalize(),
        out,
        foot: -1,
        shade: 0.82 + rnd() * 0.26,
      });
      list.push({
        at: new THREE.Vector3(x, 0.18, -0.12 + rnd() * 0.2),
        size: 0.8 + rnd() * 0.3,
        cell: rnd() > 0.5 ? 'pink' : 'leaf',
        face: new THREE.Vector3((rnd() - 0.5) * 0.8, 0.9, 0.8).normalize(),
        out,
        roll: rnd() * 6,
        shade: 0.95,
      });
    }
    return [{ geometry: cards(list), material: leaf }];
  };

  const BUILD: Record<Species, () => Layer[]> = {
    showpiece: () => fromScan(0, 0.8, 0.76, !small) ?? BUILD.jacaranda(),
    jacaranda: () =>
      fromScan(1, small ? 0.26 : 0.42, 1.2, false) ??
      grown(
        { height: 8, fork: 2.6, spread: 0.85, limbs: 5, levels: 3, radius: 0.3, seed: 5 },
        1.25,
        violet,
        0.6
      ),
    green: () =>
      grown(
        { height: 6.4, fork: 2.5, spread: 0.62, limbs: 5, levels: 3, radius: 0.17, seed: 14 },
        1.02,
        () => 'leaf',
        small ? 0.55 : 0.95
      ),
    crape: () =>
      grown(
        {
          height: 4.8,
          fork: 1.5,
          spread: 0.55,
          limbs: 3,
          levels: 3,
          radius: 0.09,
          seed: 31,
          stems: 3,
        },
        0.86,
        (r, at) => (at.y > 2.6 && r() > 0.22 ? 'pink' : 'leaf'),
        small ? 0.35 : 0.6
      ),
    cypress: () => cypress(small ? 9 : 13, 7, 0.95),
    farViolet: () =>
      grown(
        {
          height: 6.6,
          fork: 2.1,
          spread: 0.9,
          limbs: 4,
          levels: 2,
          radius: 0.24,
          seed: 8,
          bare: true,
        },
        2.3,
        (r) => (r() > 0.14 ? violet(r) : 'leaf')
      ),
    farGreen: () =>
      grown(
        {
          height: 6,
          fork: 2,
          spread: 0.75,
          limbs: 4,
          levels: 2,
          radius: 0.2,
          seed: 12,
          bare: true,
        },
        2,
        () => 'leaf'
      ),
    farCypress: () => cypress(6, 5, 1.35),
    shrub: () =>
      mound(small ? 12 : 20, 0.82, 0.86, 0.95, (r) => (r() > 0.2 ? 'leaf' : 'mixed'), 41),
    flowering: () =>
      mound(
        small ? 12 : 22,
        0.78,
        0.84,
        0.92,
        (r) => (r() > 0.6 ? 'mixed' : r() > 0.35 ? 'violetB' : 'violet'),
        43
      ),
    bougainvillea: () =>
      mound(small ? 12 : 20, 0.8, 0.84, 1, (r) => (r() > 0.35 ? 'pink' : 'leaf'), 47),
    cycad,
    trailing,
    tuft: () => mound(6, 0.52, 0.34, 0.42, (r) => (r() > 0.5 ? 'mixed' : 'fine'), 53),
  };

  const dummy = new THREE.Object3D();
  return {
    plant(species, spots, near = true) {
      const group = new THREE.Group();
      if (!spots.length) return group;
      let layers = made.get(species);
      if (!layers) made.set(species, (layers = BUILD[species]()));
      const colour = new THREE.Color();
      // One draw for each side of town, so that what lies behind the camera is left out.
      const sides = new Map<number, Plant[]>();
      spots.forEach((s, i) => {
        const side = !near || spots.length < 8 ? 0 : (s.x > 0 ? 1 : 0) + (s.z > 0 ? 2 : 0);
        sides.set(side, [...(sides.get(side) ?? []), { turn: i * 2.39996, ...s }]);
      });
      const draws = [...sides.values()].flatMap((some) => layers.map((l) => ({ ...l, some })));
      for (const { geometry, material, some } of draws) {
        const mesh = new THREE.InstancedMesh(geometry, material, some.length);
        some.forEach(({ x, y, z, s, tall = 1, turn = 0, tint }, i) => {
          dummy.position.set(x, y, z);
          dummy.scale.set(s, s * tall, s);
          dummy.rotation.set(0, turn, 0);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          if (material === leaf) mesh.setColorAt(i, colour.set(tint ?? '#ffffff'));
        });
        mesh.castShadow = near;
        mesh.receiveShadow = near;
        // Cut-out cards go last: whatever solid things already hide costs nothing.
        if (material === leaf) mesh.renderOrder = 1;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
      return group;
    },
    dispose() {
      made.forEach((layers) => layers.forEach((l) => l.geometry.dispose()));
      leaf.map?.dispose();
      bark.map?.dispose();
      owned.forEach((m) => m.dispose());
    },
  };
}
