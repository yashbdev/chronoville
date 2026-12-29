/**
 * The ten residents as original stylised 3D figures: smooth jointed bodies,
 * faces that blink, and clothing and props for each occupation. Everything is
 * built in code. Each joint merges into one vertex-coloured mesh, so a figure
 * costs only a handful of draw calls.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { residentById, type ResidentId } from '../data/residents';

type Geo = THREE.BufferGeometry;
type V3 = [number, number, number];

const soft = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
const gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18 });
const shine = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });

/** Collects coloured geometry for one joint and merges it on demand. */
class Parts {
  private list: Geo[] = [];

  add(geometry: Geo, color: string, at: V3 = [0, 0, 0], scale?: V3, turn?: V3) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (scale) g.scale(...scale);
    if (turn) g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]);
    g.translate(...at);
    g.deleteAttribute('uv');
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.list.push(g);
    return this;
  }

  mesh(material: THREE.Material = soft) {
    const m = new THREE.Mesh(mergeGeometries(this.list), material);
    this.list.forEach((g) => g.dispose());
    this.list = [];
    m.castShadow = true;
    m.receiveShadow = false;
    return m;
  }
}

const ball = (r: number, w = 24, h = 18) => new THREE.SphereGeometry(r, w, h);
const capsule = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, 6, 14);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const tube = (points: V3[], r: number, segments = 24) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
    segments,
    r,
    8
  );
const lathe = (profile: ReadonlyArray<readonly [number, number]>, segments = 28) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments
  );
/** A tapered limb hanging from its joint at the origin, with rounded ends. */
const limb = (top: number, bottom: number, length: number) =>
  lathe(
    [
      [0, -length - bottom * 0.7],
      [bottom * 0.75, -length - bottom * 0.5],
      [bottom, -length],
      [(top + bottom) / 2 + 0.004, -length * 0.5],
      [top, 0],
      [top * 0.72, top * 0.6],
      [0, top * 0.78],
    ],
    18
  );

type Hair = 'short' | 'side' | 'long' | 'bun' | 'curly' | 'bob';
type Outfit = {
  height: number;
  build: number;
  top: string;
  legs: string;
  shoes: string;
  hair: Hair;
  eyes: string;
  brow?: number;
  skirtCoat?: boolean;
  sleeves?: 'long' | 'short';
};

const OUTFITS: Record<ResidentId, Outfit> = {
  aarav: {
    height: 1.0,
    build: 1,
    top: '#3269ed',
    legs: '#2b3566',
    shoes: '#f4f6ff',
    hair: 'side',
    eyes: '#3a2418',
  },
  meera: {
    height: 0.97,
    build: 0.93,
    top: '#f6f8ff',
    legs: '#2a8f98',
    shoes: '#e8ecf8',
    hair: 'bun',
    eyes: '#2f1f16',
    skirtCoat: true,
  },
  kabir: {
    height: 1.03,
    build: 1.14,
    top: '#2fae8d',
    legs: '#4a3d58',
    shoes: '#5a3a2c',
    hair: 'short',
    eyes: '#2a1a12',
    brow: 1.5,
    sleeves: 'short',
  },
  anaya: {
    height: 0.94,
    build: 0.9,
    top: '#8650f7',
    legs: '#36426f',
    shoes: '#ff96d5',
    hair: 'long',
    eyes: '#33201c',
  },
  arjun: {
    height: 1.04,
    build: 1.02,
    top: '#e88f45',
    legs: '#2f3350',
    shoes: '#3a2a26',
    hair: 'curly',
    eyes: '#2a1a12',
  },
  riya: {
    height: 0.95,
    build: 0.92,
    top: '#ff86c8',
    legs: '#4f6fd0',
    shoes: '#f4f6ff',
    hair: 'bob',
    eyes: '#4a2c1e',
    sleeves: 'short',
  },
  vikram: {
    height: 1.02,
    build: 1.1,
    top: '#27336f',
    legs: '#222a52',
    shoes: '#1c1626',
    hair: 'short',
    eyes: '#2a1a12',
    brow: 1.3,
  },
  ishaan: {
    height: 1.0,
    build: 0.98,
    top: '#648cff',
    legs: '#b49374',
    shoes: '#6a4330',
    hair: 'side',
    eyes: '#38241a',
  },
  tara: {
    height: 0.98,
    build: 0.95,
    top: '#ff7d8a',
    legs: '#33315c',
    shoes: '#2a2240',
    hair: 'long',
    eyes: '#2c1c14',
  },
  dev: {
    height: 1.01,
    build: 1.08,
    top: '#fbfbff',
    legs: '#3a3f5c',
    shoes: '#221d30',
    hair: 'short',
    eyes: '#2a1a12',
  },
};

/* ---------------------------------- Head ---------------------------------- */

/** Rounded skull that narrows into a soft jaw. */
function skull() {
  const g = ball(0.165, 40, 32);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 0.165;
    const low = Math.max(0, -y);
    p.setXYZ(
      i,
      p.getX(i) * (1 - 0.26 * low * low),
      p.getY(i) * 1.1,
      p.getZ(i) * (1 - 0.1 * low * low)
    );
  }
  g.computeVertexNormals();
  return g;
}

/** A cap of hair lying over the top and back of the skull. */
function scalp(grow = 1.07, front = 0.4) {
  const g = ball(0.165 * grow, 36, 28);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    let y = p.getY(i);
    const z = p.getZ(i);
    // Trim the face opening: low vertices at the front are lifted to a hairline.
    const facing = Math.max(0, z / (0.165 * grow));
    const hairline = 0.165 * grow * (front * facing - 0.45 * (1 - facing));
    if (y < hairline) y = hairline;
    p.setXYZ(i, x, y * 1.1, y === hairline && facing > 0.2 ? z * 0.93 : z);
  }
  g.computeVertexNormals();
  return g;
}

function hairStyle(parts: Parts, style: Hair, color: string) {
  const lock = (at: V3, size: V3, turn: V3 = [0, 0, 0]) =>
    parts.add(ball(1, 16, 12), color, at, size, turn);
  parts.add(scalp(1.075, style === 'curly' ? 0.55 : 0.46), color, [0, 0.008, -0.006]);
  if (style === 'short') {
    lock([0, 0.138, 0.062], [0.132, 0.055, 0.098], [-0.22, 0, 0]);
  }
  if (style === 'side') {
    lock([0.022, 0.142, 0.068], [0.138, 0.062, 0.1], [-0.25, 0, -0.2]);
  }
  if (style === 'long' || style === 'bob') {
    const drop = style === 'long' ? 0.21 : 0.1;
    lock([0, -drop * 0.35, -0.07], [0.165, drop + 0.05, 0.095]);
    for (const side of [-1, 1]) {
      lock([side * 0.142, -drop * 0.3, 0.005], [0.045, drop, 0.07], [0, 0, side * 0.06]);
      lock([side * 0.068, 0.138, 0.072], [0.098, 0.052, 0.088], [-0.3, 0, side * -0.36]);
    }
  }
  if (style === 'bun') {
    lock([0, 0.19, -0.075], [0.085, 0.078, 0.085]);
    parts.add(
      new THREE.TorusGeometry(0.062, 0.012, 8, 24),
      '#00c9e6',
      [0, 0.155, -0.065],
      undefined,
      [1.25, 0, 0]
    );
    lock([0.028, 0.14, 0.068], [0.128, 0.052, 0.094], [-0.28, 0, -0.22]);
  }
  if (style === 'curly') {
    // Curls spread evenly over the crown and back (golden-angle spiral).
    for (let i = 0; i < 90; i++) {
      const y = 1 - (i / 90) * 1.35;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996;
      const z = Math.sin(a) * r;
      if (z > 0.45 && y < 0.62) continue;
      lock([Math.cos(a) * r * 0.175, y * 0.19 + 0.012, z * 0.175 - 0.008], [0.042, 0.042, 0.042]);
    }
  }
}

function buildHead(id: ResidentId, outfit: Outfit, hd: boolean) {
  const { look } = residentById(id);
  const skin = look.skin;
  const shade = new THREE.Color(skin).multiplyScalar(0.82).getStyle();
  const lips = new THREE.Color(skin).lerp(new THREE.Color('#b0405c'), 0.5).getStyle();
  const head = new THREE.Group();
  const face = new Parts().add(skull(), skin);
  // Nose, ears and a warm touch of colour in the cheeks.
  face.add(ball(0.022), shade, [0, -0.022, 0.166], [0.95, 1.15, 0.9]);
  face.add(capsule(0.012, 0.042), skin, [0, 0.006, 0.156], undefined, [-0.25, 0, 0]);
  for (const side of [-1, 1]) {
    face.add(ball(0.035), skin, [side * 0.16, -0.008, -0.004], [0.42, 1, 0.75]);
    face.add(ball(0.018), shade, [side * 0.17, -0.008, 0], [0.3, 0.9, 0.7]);
    face.add(
      ball(0.03),
      new THREE.Color(skin).lerp(new THREE.Color('#ff6f7d'), 0.28).getStyle(),
      [side * 0.082, -0.038, 0.128],
      [1, 0.7, 0.22],
      [0, side * 0.55, 0]
    );
    // Eyebrows.
    const thick = 0.0075 * (outfit.brow ?? 1);
    face.add(
      tube(
        [
          [side * 0.028, 0.063, 0.164],
          [side * 0.062, 0.076, 0.158],
          [side * 0.096, 0.064, 0.14],
        ],
        thick,
        12
      ),
      look.hair
    );
  }
  // A gentle smile.
  face.add(
    tube(
      [
        [-0.04, -0.071, 0.145],
        [-0.018, -0.083, 0.154],
        [0.018, -0.083, 0.154],
        [0.04, -0.071, 0.145],
      ],
      0.0072,
      18
    ),
    lips
  );
  if (look.extra === 'beard') {
    const beard = new THREE.SphereGeometry(0.158, 32, 20, 0, Math.PI * 2, Math.PI * 0.66, Math.PI);
    face.add(beard, look.hair, [0, -0.008, 0.012], [1.02, 1.16, 1.04]);
    face.add(
      tube(
        [
          [-0.055, -0.066, 0.146],
          [0, -0.052, 0.167],
          [0.055, -0.066, 0.146],
        ],
        0.014,
        14
      ),
      look.hair
    );
  }
  if (hd) {
    refineHead(face, skin, lips, shade);
    strandHair(face, outfit.hair, look.hair);
  } else hairStyle(face, outfit.hair, look.hair);
  head.add(face.mesh());

  // Eyes are their own group so they can blink.
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.022, 0);
  const eye = new Parts();
  for (const side of [-1, 1]) {
    const x = side * 0.06;
    eye.add(ball(0.032), '#fbf8ff', [x, 0, 0.133], [1, 1.08, 0.68]);
    eye.add(ball(0.019), outfit.eyes, [x - side * 0.002, -0.001, 0.149], [1, 1.1, 0.55]);
    eye.add(ball(0.0095), '#0c0814', [x - side * 0.002, -0.001, 0.159], [1, 1.05, 0.5]);
    eye.add(
      tube(
        [
          [x - 0.033, 0.012, 0.149],
          [x, 0.033, 0.16],
          [x + 0.033, 0.012, 0.149],
        ],
        0.0055,
        12
      ),
      '#2a1620'
    );
  }
  eyes.add(eye.mesh(gloss));
  for (const side of [-1, 1]) {
    const glint = new THREE.Mesh(ball(0.0046, 8, 6), shine);
    glint.position.set(side * 0.06 + 0.008, 0.01, 0.163);
    eyes.add(glint);
  }
  // Smaller eyes with lids sit more naturally in the face.
  if (hd) {
    eyes.scale.set(1, 0.86, 1);
    const lids = new Parts();
    for (const side of [-1, 1])
      lids.add(
        tube(
          [
            [side * 0.06 - 0.03, 0.036, 0.152],
            [side * 0.06, 0.047, 0.16],
            [side * 0.06 + 0.03, 0.036, 0.152],
          ],
          0.0085,
          10
        ),
        new THREE.Color(skin).multiplyScalar(0.93).getStyle()
      );
    head.add(lids.mesh());
  }
  head.add(eyes);

  if (look.extra === 'glasses') {
    const frame = new Parts();
    for (const side of [-1, 1]) {
      frame.add(new THREE.TorusGeometry(0.043, 0.0052, 8, 32), '#23204a', [
        side * 0.062,
        0.021,
        0.18,
      ]);
      frame.add(box(0.007, 0.007, 0.11), '#23204a', [side * 0.124, 0.028, 0.125], undefined, [
        0,
        side * 0.42,
        0,
      ]);
    }
    frame.add(box(0.032, 0.007, 0.007), '#23204a', [0, 0.03, 0.182]);
    head.add(frame.mesh(gloss));
  }
  return { head, eyes };
}

/** A straighter nose, fuller lips and shaped ears. */
function refineHead(face: Parts, skin: string, lips: string, shade: string) {
  face.add(capsule(0.0105, 0.05), skin, [0, 0.014, 0.161], [1, 1, 0.8], [-0.2, 0, 0]);
  for (const side of [-1, 1]) {
    face.add(ball(0.011, 12, 10), shade, [side * 0.017, -0.026, 0.163], [1, 0.8, 0.8]);
    face.add(ball(0.0035, 8, 6), '#5a2c24', [side * 0.01, -0.035, 0.173]);
    face.add(
      new THREE.TorusGeometry(0.017, 0.0035, 6, 16, Math.PI),
      shade,
      [side * 0.166, -0.008, 0.003],
      undefined,
      [0, side * 1.45, 0]
    );
  }
  face.add(ball(0.019, 16, 10), lips, [0, -0.09, 0.146], [1.45, 0.42, 0.6]);
}

/** Hair as many locks combed from the crown over the skull, so it reads as hair, not a cap. */
function strandHair(face: Parts, style: Hair, hair: string) {
  const light = new THREE.Color(hair).lerp(new THREE.Color('#9a6650'), 0.28).getStyle();
  const long = style === 'long' || style === 'bob';
  /** A point over the skull: `turn` from the face, `tip` down from the crown. */
  const on = (turn: number, tip: number, out = 1.09): V3 => [
    Math.sin(tip) * Math.sin(turn) * 0.165 * out,
    Math.cos(tip) * 0.182 * out + 0.006,
    Math.sin(tip) * Math.cos(turn) * 0.165 * out - 0.004,
  ];
  const lock = (points: V3[], r: number, i: number) =>
    face.add(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
        12,
        r,
        5
      ),
      i % 4 === 1 ? light : hair
    );
  face.add(scalp(1.055, style === 'curly' ? 0.6 : 0.56), hair, [0, 0.006, -0.008]);
  if (style === 'curly') {
    for (let i = 0; i < 230; i++) {
      const y = 1 - (i / 230) * 1.35;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.39996;
      const z = Math.sin(a) * r;
      if (z > 0.45 && y < 0.66) continue;
      face.add(
        new THREE.TorusGeometry(0.019, 0.009, 5, 10),
        i % 5 ? hair : light,
        [Math.cos(a) * r * 0.178, y * 0.196 + 0.012, z * 0.178 - 0.008],
        undefined,
        [a, i, 0]
      );
    }
    return;
  }
  const n = 64;
  const sweep = style === 'side' ? 0.75 : style === 'short' ? 0.3 : 0;
  for (let i = 0; i < n; i++) {
    const turn = (i / n) * Math.PI * 2 - Math.PI;
    const front = Math.max(0, Math.cos(turn));
    // The hairline: high over the face, low at the nape.
    const end = 1.95 - 1.08 * front ** 1.6 + (style === 'short' ? -0.12 : 0);
    const bend = sweep * front;
    const points = [on(turn - bend, 0.08, 1.07), on(turn - bend * 0.6, end * 0.55, 1.13)];
    points.push(on(turn + bend * 0.35, end, 1.075));
    lock(points, 0.0125, i);
  }
  // Locks across the forehead.
  if (style !== 'bun')
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 0.22;
      lock(
        [on(x - sweep * 0.7, 0.45, 1.1), on(x, 0.82, 1.17), on(x + 0.16 + sweep * 0.4, 1.0, 1.08)],
        0.0105,
        i
      );
    }
  if (long) {
    const low = style === 'long' ? -0.24 : -0.11;
    for (let i = 0; i < 34; i++) {
      const turn = 1.25 + (i / 33) * (Math.PI * 2 - 2.5);
      const [x, , z] = on(turn, 1.45, 1.1);
      lock(
        [
          on(turn, 0.7, 1.11),
          [x * 1.04, 0, z * 1.04],
          [x * 1.02, low * 0.6, z],
          [x * 0.82, low - (i % 3) * 0.012, z * 0.92],
        ],
        0.02,
        i
      );
    }
  }
  if (style === 'bun') {
    face.add(ball(0.072), hair, [0, 0.19, -0.1]);
    for (let i = 0; i < 12; i++)
      face.add(
        new THREE.TorusGeometry(0.068, 0.009, 6, 20),
        i % 3 ? hair : light,
        [0, 0.19, -0.1],
        undefined,
        [i * 0.5, i * 0.9, 0]
      );
    face.add(
      new THREE.TorusGeometry(0.056, 0.012, 8, 24),
      '#00c9e6',
      [0, 0.155, -0.082],
      undefined,
      [1.1, 0, 0]
    );
  }
}

/* ---------------------------------- Body ---------------------------------- */

function buildTorso(id: ResidentId, o: Outfit, skin: string, hd: boolean) {
  const parts = new Parts();
  const w = o.build;
  parts.add(
    lathe([
      [0, -0.02],
      [0.148 * w, 0],
      [0.142 * w, 0.12],
      [0.158 * w, 0.28],
      [0.184 * w, 0.4],
      [0.182 * w, 0.47],
      [0.13 * w, 0.515],
      [0.09, 0.535],
      [0.05, 0.55],
      [0, 0.552],
    ]),
    o.top,
    [0, 0, 0],
    [1, 1, 0.68]
  );
  // Neck and collar.
  parts.add(new THREE.CylinderGeometry(0.052, 0.058, 0.11, 20), skin, [0, 0.58, 0]);
  parts.add(
    new THREE.TorusGeometry(hd ? 0.062 : 0.066, hd ? 0.009 : 0.018, 10, 28),
    o.top,
    [0, 0.548, 0],
    [1, 1, 1],
    [Math.PI / 2, 0, 0]
  );
  // Sloping shoulders join the arms to the body.
  if (hd) parts.add(ball(1, 24, 16), o.top, [0, 0.447, -0.004], [0.212 * w, 0.078, 0.092]);
  const front = 0.125 * w;
  const lapels = (color: string) => {
    for (const side of [-1, 1])
      parts.add(box(0.055, 0.2, 0.012), color, [side * 0.052, 0.4, front - 0.002], undefined, [
        -0.12,
        side * 0.2,
        side * -0.34,
      ]);
  };
  const buttons = (x: number, color: string, count = 4) => {
    for (let i = 0; i < count; i++)
      parts.add(ball(0.012, 10, 8), color, [x, 0.34 - i * 0.085, front - 0.006 - i * 0.004]);
  };
  const strap = (side: number, color: string) =>
    parts.add(
      tube(
        [
          [side * 0.11 * w, 0.17, front - 0.02],
          [side * 0.1 * w, 0.36, front + 0.006],
          [side * 0.09 * w, 0.5, 0.05],
          [side * 0.085 * w, 0.49, -0.09],
        ],
        0.013
      ),
      color
    );

  switch (id) {
    case 'aarav': {
      // Hoodie: hood, drawstrings, pouch pocket and headphones.
      parts.add(ball(0.12), '#2a57cc', [0, 0.49, -0.105], [1.05, 0.75, 0.62]);
      for (const side of [-1, 1])
        parts.add(capsule(0.006, 0.13), '#f4f6ff', [side * 0.032, 0.42, front + 0.004]);
      parts.add(box(0.17, 0.085, 0.02), '#2a57cc', [0, 0.13, 0.102 * w]);
      parts.add(
        new THREE.TorusGeometry(0.092, 0.015, 10, 32, Math.PI),
        '#1b1a38',
        [0, 0.556, 0.012],
        undefined,
        [-Math.PI / 2, 0, 0]
      );
      for (const side of [-1, 1])
        parts.add(ball(0.04), '#00c9e6', [side * 0.094, 0.545, 0.028], [0.65, 1, 1]);
      break;
    }
    case 'meera': {
      // Open coat over teal scrubs, with a stethoscope.
      parts.add(box(0.1, 0.34, 0.01), '#2a8f98', [0, 0.3, front - 0.001]);
      lapels('#dfe4f6');
      parts.add(
        tube(
          [
            [-0.06, 0.52, 0.07],
            [-0.085, 0.38, front + 0.012],
            [-0.03, 0.25, front + 0.012],
            [0.035, 0.3, front + 0.012],
            [0.07, 0.44, front + 0.008],
            [0.06, 0.52, 0.07],
          ],
          0.0085
        ),
        '#2b2f52'
      );
      parts.add(
        new THREE.CylinderGeometry(0.024, 0.024, 0.014, 18),
        '#c9d2e8',
        [-0.02, 0.24, front + 0.02],
        undefined,
        [Math.PI / 2, 0, 0]
      );
      parts.add(box(0.05, 0.035, 0.01), '#00c9e6', [0.1 * w, 0.36, front - 0.012]);
      break;
    }
    case 'kabir': {
      // Grocer's apron with a pocket.
      parts.add(box(0.2 * w, 0.2, 0.014), '#d9a35c', [0, 0.3, front + 0.002]);
      parts.add(box(0.27 * w, 0.24, 0.014), '#d9a35c', [0, 0.09, 0.108 * w]);
      parts.add(box(0.14, 0.085, 0.012), '#bd8743', [0, 0.1, 0.108 * w + 0.012]);
      for (const side of [-1, 1]) strap(side, '#bd8743');
      break;
    }
    case 'anaya': {
      // Ribbed sweater and a backpack.
      parts.add(
        new THREE.TorusGeometry(0.146 * w, 0.014, 8, 36),
        '#6b37d6',
        [0, 0.02, 0],
        [1, 0.68, 1],
        [Math.PI / 2, 0, 0]
      );
      parts.add(capsule(0.1, 0.11), '#00b7d6', [0, 0.3, -0.175], [1.2, 1, 0.75]);
      parts.add(box(0.14, 0.09, 0.04), '#0093b3', [0, 0.25, -0.26]);
      for (const side of [-1, 1]) strap(side, '#0093b3');
      break;
    }
    case 'arjun': {
      // Field jacket, and a drawing tube slung across the back.
      parts.add(box(0.085, 0.4, 0.01), '#f3ead9', [0, 0.28, front - 0.001]);
      lapels('#c9762f');
      parts.add(
        new THREE.CylinderGeometry(0.043, 0.043, 0.62, 20),
        '#2c3a66',
        [0.02, 0.33, -0.17],
        undefined,
        [0, 0, 0.62]
      );
      strap(-1, '#3a2a26');
      break;
    }
    case 'riya': {
      // Painter's dungarees, freckled with paint.
      parts.add(box(0.19, 0.19, 0.014), '#4f6fd0', [0, 0.27, front + 0.001]);
      parts.add(
        lathe([
          [0.152 * w, 0],
          [0.148 * w, 0.17],
        ]),
        '#4f6fd0',
        [0, 0, 0],
        [1.012, 1, 0.7]
      );
      for (const side of [-1, 1]) strap(side, '#4f6fd0');
      (
        [
          [-0.05, 0.3, '#ffcb3d'],
          [0.04, 0.24, '#00e5ff'],
          [0.02, 0.33, '#ff96d5'],
          [-0.02, 0.21, '#ffffff'],
        ] as const
      ).forEach(([x, y, c]) =>
        parts.add(ball(0.017, 10, 8), c, [x, y, front + 0.008], [1, 1.3, 0.3])
      );
      break;
    }
    case 'vikram': {
      // Blazer, shirt and tie.
      parts.add(box(0.1, 0.3, 0.01), '#f4f6ff', [0, 0.37, front - 0.001]);
      parts.add(box(0.036, 0.24, 0.012), '#8650f7', [0, 0.36, front + 0.006]);
      lapels('#1b2455');
      buttons(0, '#c9d2e8', 1);
      parts.add(box(0.04, 0.025, 0.008), '#00c9e6', [0.105 * w, 0.37, front - 0.008]);
      break;
    }
    case 'ishaan': {
      // Cardigan over a pale shirt.
      parts.add(box(0.075, 0.26, 0.01), '#fbf4ff', [0, 0.39, front - 0.002]);
      lapels('#4d73e6');
      buttons(0.048, '#f6e3b4', 4);
      break;
    }
    case 'tara': {
      // Field jacket, camera on a strap and a press card.
      parts.add(box(0.075, 0.36, 0.01), '#2c2a52', [0, 0.3, front - 0.001]);
      lapels('#e76270');
      for (const side of [-1, 1])
        parts.add(
          tube(
            [
              [side * 0.07, 0.52, 0.07],
              [side * 0.07, 0.34, front + 0.014],
              [side * 0.035, 0.23, front + 0.035],
            ],
            0.007
          ),
          '#1b1a30'
        );
      parts.add(box(0.11, 0.075, 0.055), '#232038', [0, 0.215, front + 0.035]);
      parts.add(
        new THREE.CylinderGeometry(0.03, 0.033, 0.04, 20),
        '#454266',
        [0, 0.213, front + 0.08],
        undefined,
        [Math.PI / 2, 0, 0]
      );
      parts.add(ball(0.02, 12, 10), '#7fd9ff', [0, 0.213, front + 0.1], [1, 1, 0.35]);
      parts.add(box(0.05, 0.065, 0.008), '#ffffff', [0.11 * w, 0.34, front - 0.01]);
      break;
    }
    case 'dev': {
      // Double-breasted chef's jacket, neckerchief and apron.
      for (const x of [-0.05, 0.05]) buttons(x, '#2c2a52', 4);
      parts.add(
        new THREE.ConeGeometry(0.052, 0.095, 3),
        '#e8455f',
        [0, 0.49, 0.098],
        [1, 1, 0.4],
        [Math.PI, 0, 0]
      );
      parts.add(new THREE.TorusGeometry(0.068, 0.02, 8, 28), '#e8455f', [0, 0.545, 0], undefined, [
        Math.PI / 2,
        0,
        0,
      ]);
      parts.add(box(0.28 * w, 0.14, 0.014), '#31405f', [0, 0.05, 0.11 * w]);
      break;
    }
  }
  return parts.mesh();
}

/** What a resident carries, placed in the left hand (arm local space). */
function prop(id: ResidentId) {
  const p = new Parts();
  switch (id) {
    case 'aarav':
      p.add(box(0.035, 0.2, 0.27), '#c9d2e8', [0.01, -0.02, 0.02]);
      p.add(ball(0.022, 10, 8), '#00c9e6', [0.03, -0.02, 0.02], [0.25, 1, 1]);
      break;
    case 'anaya':
      p.add(box(0.05, 0.19, 0.14), '#ffb46b', [0.01, -0.03, 0.03]);
      p.add(box(0.04, 0.17, 0.142), '#fff8ee', [0.012, -0.03, 0.033]);
      break;
    case 'ishaan':
      ['#e8455f', '#2fae8d', '#ffcb3d'].forEach((c, i) =>
        p.add(box(0.05, 0.15, 0.19), c, [0.01 + i * 0.052 - 0.04, -0.01, 0.04])
      );
      break;
    case 'arjun':
      p.add(
        new THREE.CylinderGeometry(0.028, 0.028, 0.34, 16),
        '#f3f6ff',
        [0, -0.03, 0.05],
        undefined,
        [1.1, 0, 0]
      );
      break;
    case 'riya':
      p.add(
        new THREE.CylinderGeometry(0.11, 0.11, 0.018, 28),
        '#c99763',
        [0.04, -0.02, 0.07],
        [1, 1, 0.8]
      );
      ['#ff5d7a', '#ffcb3d', '#00e5ff', '#8650f7'].forEach((c, i) =>
        p.add(
          ball(0.022, 10, 8),
          c,
          [-0.01 + i * 0.033, -0.008, 0.045 + (i % 2) * 0.05],
          [1, 0.5, 1]
        )
      );
      break;
    case 'vikram':
      p.add(box(0.08, 0.2, 0.3), '#5a3a2c', [0, -0.16, 0]);
      p.add(
        new THREE.TorusGeometry(0.045, 0.011, 8, 20, Math.PI),
        '#3a241c',
        [0, -0.055, 0],
        undefined,
        [0, Math.PI / 2, 0]
      );
      break;
    case 'kabir':
      p.add(new THREE.CylinderGeometry(0.11, 0.085, 0.13, 20), '#b57c46', [0, -0.13, 0.02]);
      (
        [
          [-0.04, '#e8455f'],
          [0.02, '#ff9a3d'],
          [0.06, '#6fbf5a'],
        ] as const
      ).forEach(([x, c], i) => p.add(ball(0.043, 14, 10), c, [x, -0.055, (i % 2) * 0.05]));
      p.add(
        new THREE.TorusGeometry(0.1, 0.01, 8, 24, Math.PI),
        '#8a5a30',
        [0, -0.07, 0.02],
        undefined,
        [0, Math.PI / 2, 0]
      );
      break;
    case 'meera':
      p.add(box(0.025, 0.24, 0.17), '#2b3566', [0.01, -0.03, 0.04]);
      p.add(box(0.01, 0.2, 0.14), '#ffffff', [0.027, -0.035, 0.04]);
      break;
    case 'dev':
      p.add(capsule(0.012, 0.27), '#c9d2e8', [0, -0.08, 0.09], undefined, [0.9, 0, 0]);
      p.add(ball(0.052, 16, 10), '#aeb8d6', [0, -0.175, 0.215], [1, 0.62, 1]);
      break;
    default:
      return null;
  }
  return p.mesh();
}

function hat(id: ResidentId) {
  const p = new Parts();
  if (id === 'dev') {
    p.add(new THREE.CylinderGeometry(0.125, 0.135, 0.09, 32), '#ffffff', [0, 0.19, -0.01]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      p.add(ball(0.082), '#ffffff', [Math.sin(a) * 0.072, 0.27, Math.cos(a) * 0.072 - 0.01]);
    }
    p.add(ball(0.1), '#ffffff', [0, 0.29, -0.01]);
  } else if (id === 'riya') {
    p.add(ball(0.15), '#8650f7', [0.02, 0.178, -0.015], [1.05, 0.36, 1.05], [0, 0, -0.16]);
    p.add(ball(0.018, 10, 8), '#8650f7', [0.035, 0.235, -0.015]);
  } else return null;
  return p.mesh();
}

export type Pose = 'idle' | 'walk' | 'wave' | 'sit' | 'talk' | 'listen';
/** Height of the hips above the ground when sitting, before a figure's own scale. */
const SEATED = 0.47;

/** A finished resident: about 1.7 units tall, feet at y = 0, facing +z. */
export function createCharacter(id: ResidentId, { hd = false }: { hd?: boolean } = {}) {
  const o = OUTFITS[id];
  const skin = residentById(id).look.skin;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // The detailed figure has longer legs and a smaller head: less doll, more person.
  const lift = hd ? 0.07 : 0;
  const stretch = 1 + lift / 0.8;
  const hips = new THREE.Group();
  hips.position.y = 0.8 + lift;
  bodyGroup.add(hips);
  const pelvis = new Parts().add(
    lathe([
      [0, -0.105],
      [0.09 * o.build, -0.092],
      [0.14 * o.build, -0.045],
      [0.146 * o.build, 0.04],
      [0, 0.05],
    ]),
    o.legs,
    [0, 0, 0],
    [1, 1, 0.7]
  );
  if (o.skirtCoat)
    pelvis.add(
      lathe([
        [0.172, -0.3],
        [0.152, -0.05],
        [0.145, 0.06],
      ]),
      o.top,
      [0, 0, 0],
      [1, 1, 0.76]
    );
  if (hd && !o.skirtCoat) {
    pelvis.add(
      new THREE.TorusGeometry(0.14 * o.build, 0.012, 8, 36),
      '#2a2036',
      [0, 0.04, 0],
      [1, 0.72, 1],
      [Math.PI / 2, 0, 0]
    );
    pelvis.add(box(0.04, 0.028, 0.012), '#d9c48a', [0, 0.04, 0.104 * o.build]);
  }
  const seat = pelvis.mesh();
  hips.add(seat);

  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.077 * o.build, 0, 0);
    hip.add(new Parts().add(limb(0.077 * o.build, 0.056, 0.36), o.legs).mesh());
    const knee = new THREE.Group();
    knee.position.y = -0.37;
    const shin = new Parts().add(limb(0.056, 0.042, 0.34), o.legs);
    shin.add(
      capsule(0.054, 0.09),
      o.shoes,
      [0, -0.388, 0.038],
      [1.06, 1, 0.8],
      [Math.PI / 2, 0, 0]
    );
    shin.add(box(0.105, 0.022, 0.18), '#e9ecfa', [0, -0.424, 0.036]);
    knee.add(shin.mesh());
    hip.add(knee);
    hip.scale.y = stretch;
    hips.add(hip);
    return { hip, knee };
  });

  const chest = new THREE.Group();
  chest.position.y = 0.82 + lift;
  bodyGroup.add(chest);
  chest.add(buildTorso(id, o, skin, hd));

  const sleeve = o.sleeves === 'short';
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.19 * o.build, 0.44, 0);
    const upper = new Parts().add(limb(0.056, sleeve ? 0.05 : 0.04, 0.22), o.top);
    upper.add(ball(0.058), o.top, [-side * 0.028, -0.022, 0], [1.15, 0.9, 0.95]);
    shoulder.add(upper.mesh());
    const elbow = new THREE.Group();
    elbow.position.y = -0.23;
    const fore = new Parts().add(limb(sleeve ? 0.038 : 0.043, 0.03, 0.2), sleeve ? skin : o.top);
    // Hand with a thumb.
    fore.add(ball(0.038), skin, [0, -0.248, 0.004], [0.78, 1.2, 0.95]);
    fore.add(capsule(0.012, 0.028), skin, [-side * 0.026, -0.232, 0.022], undefined, [
      -0.4,
      0,
      -side * 0.5,
    ]);
    if (hd) {
      for (let i = 0; i < 3; i++)
        fore.add(capsule(0.0085, 0.028), skin, [0, -0.29, -0.016 + i * 0.02]);
      fore.add(
        new THREE.TorusGeometry(0.031, 0.008, 6, 20),
        sleeve ? '#2a2036' : o.top,
        [0, -0.205, 0],
        undefined,
        [Math.PI / 2, 0, 0]
      );
    }
    elbow.add(fore.mesh());
    shoulder.add(elbow);
    chest.add(shoulder);
    return { shoulder, elbow };
  });
  const held = prop(id);
  if (held) {
    held.position.set(0.015, -0.22, 0.02);
    arms[1].elbow.add(held);
  }

  const { head, eyes } = buildHead(id, o, hd);
  head.position.y = hd ? 0.752 : 0.775;
  head.scale.setScalar(hd ? 0.94 : 1.08);
  const cap = hat(id);
  if (cap) head.add(cap);
  chest.add(head);
  root.scale.setScalar(o.height);

  // Each figure keeps its own rhythm.
  const seed = [...id].reduce((s, c) => s + c.charCodeAt(0), 0);
  const offset = (seed % 97) / 11;
  const carries = !!held;

  const lids = eyes.scale.y;
  return {
    group: root,
    /** `t` in seconds. `stride` is the walk phase in radians. */
    update(t: number, pose: Pose = 'idle', stride = t * 6.2) {
      const time = t + offset;
      const breath = Math.sin(time * 1.9);
      const walking = pose === 'walk';
      chest.scale.set(1 + breath * 0.008, 1 + breath * 0.006, 1 + breath * 0.016);
      // Blink every few seconds.
      const cycle = time % (3.1 + (seed % 5) * 0.4);
      eyes.scale.y = lids * (cycle < 0.13 ? 0.12 + Math.abs(cycle - 0.065) * 13 : 1);
      head.rotation.set(
        Math.sin(time * 0.53) * 0.03,
        walking ? Math.sin(time * 0.4) * 0.08 : Math.sin(time * 0.37) * 0.2,
        Math.sin(time * 0.29) * 0.045
      );

      const step = walking ? Math.sin(stride) : 0;
      const sitting = pose === 'sit';
      bodyGroup.position.y = sitting
        ? SEATED / o.height - 0.8 - lift
        : walking
          ? Math.abs(Math.cos(stride)) * 0.028
          : 0;
      // A long coat gathers on the seat instead of hanging through it.
      seat.scale.y = sitting ? 0.5 : 1;
      chest.rotation.set(
        walking ? 0.045 : 0,
        step * 0.07,
        walking ? 0 : Math.sin(time * 0.6) * 0.012
      );
      legs.forEach(({ hip, knee }, i) => {
        const swing = i ? -step : step;
        hip.rotation.x = -swing * 0.52;
        knee.rotation.x = walking
          ? Math.max(0, Math.sin(stride + (i ? Math.PI : 0) + 1.7)) * 0.85
          : 0;
      });
      arms.forEach(({ shoulder, elbow }, i) => {
        const side = i ? 1 : -1;
        const swing = i ? step : -step;
        // Shoulders sit slightly out so sleeves clear the body.
        shoulder.rotation.set(-swing * 0.42, 0, side * (0.11 + breath * 0.008));
        elbow.rotation.set(walking ? -0.3 - Math.max(0, swing) * 0.3 : -0.12, 0, 0);
      });
      if (carries) {
        arms[1].shoulder.rotation.x *= 0.25;
        arms[1].elbow.rotation.x = -0.55;
      }
      if (sitting) {
        chest.rotation.x = 0.05;
        legs.forEach(({ hip, knee }, i) => {
          hip.rotation.x = -1.5;
          knee.rotation.x = 1.45 + (i ? 0.12 : -0.08);
        });
        arms.forEach(({ shoulder, elbow }, i) => {
          shoulder.rotation.x = -0.42;
          elbow.rotation.x = i && carries ? -0.95 : -0.8 + Math.sin(time * 0.7) * 0.06;
        });
      }
      if (hd) {
        // Weight settles onto one leg at rest; hips and shoulders counter-turn in a stride.
        const sway = walking || sitting ? 0 : Math.sin(time * 0.42);
        hips.rotation.set(0, walking ? -step * 0.11 : 0, walking ? step * 0.035 : sway * 0.035);
        hips.position.x = sway * 0.018;
        chest.position.x = sway * 0.01;
        chest.rotation.y = walking ? step * 0.12 : sway * 0.03;
        if (walking)
          arms.forEach(({ shoulder }, i) => (shoulder.rotation.x *= carries && i ? 1 : 1.18));
      }
      if (pose === 'talk') {
        // One hand moves with the words; the head nods along.
        arms[0].shoulder.rotation.set(-0.45 + Math.sin(time * 2.3) * 0.14, 0, -0.2);
        arms[0].elbow.rotation.set(-0.95 + Math.sin(time * 3.7) * 0.25, 0, 0);
        head.rotation.set(Math.sin(time * 3.1) * 0.07, Math.sin(time * 0.9) * 0.06, 0);
      } else if (pose === 'listen')
        head.rotation.set(Math.max(0, Math.sin(time * 1.6)) * 0.09, 0, 0.05);
      if (pose === 'wave') {
        arms[0].shoulder.rotation.set(0, 0, -2.45);
        arms[0].elbow.rotation.set(0, 0, -0.55 + Math.sin(t * 11) * 0.4);
        head.rotation.z = 0.1;
      }
    },
  };
}
export type Character = ReturnType<typeof createCharacter>;

/** A soft round shadow for the ground under a figure or vehicle. */
let shadowTexture: THREE.CanvasTexture | null = null;
export function contactShadow(w: number, d: number, strength = 0.42) {
  if (!shadowTexture) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const fill = g.createRadialGradient(32, 32, 3, 32, 32, 31);
    fill.addColorStop(0, 'rgba(18,8,52,1)');
    fill.addColorStop(1, 'rgba(18,8,52,0)');
    g.fillStyle = fill;
    g.fillRect(0, 0, 64, 64);
    shadowTexture = new THREE.CanvasTexture(c);
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      opacity: strength,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  return mesh;
}
