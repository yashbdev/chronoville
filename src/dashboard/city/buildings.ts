/**
 * The block's buildings, modelled in code at the residents' scale. Each front
 * faces +z with its door at x = 0. Everything is described as geometry per
 * material, so the finished block still draws in a few dozen calls.
 */
import * as THREE from 'three';
import { Kit } from '../../city3d/architecture';
import type { MaterialName } from '../../city3d/materials';
import type { DecisionId } from '../../data/decisions';
import { DOORWAYS, cutDoorway } from './doorways';
import type { Species } from './foliage';
import { TABLES, placeById, polar, type PlaceId } from './map';
import { roomArch, roomPlane, signPlane, type Room, type SignName } from './textures';

type Tile = 'tileBlue' | 'tileViolet';
type WindowStyle = {
  arch?: boolean;
  /** Flowers on the sill. */
  box?: boolean;
  shutters?: MaterialName;
  plain?: boolean;
};

/** One wall of a building: `x` runs along it, `y` up, and `out` away from it. */
export class Face {
  constructor(
    private readonly k: Kit,
    private readonly ry: number,
    private readonly reach: number,
    private readonly cx = 0,
    private readonly cz = 0
  ) {}

  private at(x: number, out: number): [number, number] {
    const [c, s] = [Math.cos(this.ry), Math.sin(this.ry)];
    const d = this.reach + out;
    return [this.cx + x * c + d * s, this.cz - x * s + d * c];
  }

  box(name: MaterialName, w: number, h: number, d: number, x: number, y: number, out = 0) {
    const [px, pz] = this.at(x, out);
    this.k.box(name, w, h, d, px, y, pz, this.ry);
    return this;
  }

  arch(name: MaterialName, w: number, h: number, x: number, y: number, out = 0) {
    const [px, pz] = this.at(x, out);
    this.k.arch(name, w, h, px, y, pz, this.ry);
    return this;
  }

  add(g: THREE.BufferGeometry, name: MaterialName, x: number, y: number, out = 0) {
    const [px, pz] = this.at(x, out);
    this.k.add(g, name, px, y, pz, this.ry);
    return this;
  }

  window(x: number, y: number, w: number, h: number, style: WindowStyle = {}) {
    const { arch, box, shutters, plain } = style;
    if (arch) {
      this.arch('trim', w + 0.3, h + 0.17, x, y - 0.03, 0.02).arch('window', w, h, x, y, 0.045);
    } else {
      this.box('trim', w + 0.28, h + 0.28, 0.14, x, y - 0.14).box('window', w, h, 0.12, x, y, 0.03);
    }
    if (!plain) {
      const bar = arch ? h - w * 0.2 : h;
      this.box('trim', 0.07, bar, 0.06, x, y, 0.1).box('trim', w, 0.07, 0.06, x, y + h * 0.56, 0.1);
    }
    this.box('trim', w + 0.46, 0.12, 0.34, x, y - 0.2, 0.12);
    if (shutters)
      for (const side of [-1, 1]) {
        const sx = x + side * (w * 0.76 + 0.12);
        this.box(shutters, w * 0.46, h + 0.1, 0.1, sx, y - 0.05, 0.04);
        for (let i = 1; i < 5; i++)
          this.box('trim', w * 0.32, 0.03, 0.02, sx, y + (h * i) / 5, 0.1);
      }
    if (box) {
      this.box('wood', w + 0.24, 0.28, 0.36, x, y - 0.42, 0.24);
      const blooms: MaterialName[] = ['awningPink', 'hedge', 'trim', 'hedge', 'awningPink'];
      blooms.forEach((name, i) =>
        this.add(
          new THREE.SphereGeometry(0.17, 8, 6),
          name,
          x + ((i - 2) * w) / 4.4,
          y - 0.08,
          0.26
        )
      );
    }
    return this;
  }

  /** A timber door in a frame, with a small pane and a handle. */
  door(x: number, y: number, w = 1.5, h = 3, name: MaterialName = 'door') {
    this.box('trim', w + 0.36, h + 0.2, 0.18, x, y).box(name, w, h, 0.14, x, y, 0.05);
    this.box('window', w * 0.5, h * 0.26, 0.05, x, y + h * 0.62, 0.12);
    this.box(name === 'door' ? 'roofBlue' : 'door', w * 0.62, h * 0.3, 0.03, x, y + h * 0.14, 0.12);
    return this.add(
      new THREE.SphereGeometry(0.075, 8, 6),
      'cyan',
      x + w * 0.34,
      y + h * 0.46,
      0.17
    );
  }

  /** A glazed opening onto a furnished room, with slim uprights. */
  glazing(
    room: Room,
    x: number,
    y: number,
    w: number,
    h: number,
    bars = 1,
    frame: MaterialName = 'trim'
  ) {
    this.box(frame, w + 0.24, h + 0.24, 0.16, x, y - 0.12);
    this.add(roomPlane(room, w, h), 'interior', x, y + h / 2, 0.09);
    for (let i = 1; i <= bars; i++)
      this.box(frame, 0.07, h, 0.08, x - w / 2 + (w * i) / (bars + 1), y, 0.1);
    return this;
  }

  /** A tall arched opening onto a furnished room, in a stone surround. */
  archway(room: Room, x: number, y: number, w: number, h: number, frame: MaterialName = 'teak') {
    this.arch('trim', w + 0.5, h + 0.28, x, y - 0.02, 0.03).arch(
      frame,
      w + 0.12,
      h + 0.08,
      x,
      y,
      0.06
    );
    this.add(roomArch(room, w, h), 'interior', x, y, 0.13);
    for (const dx of [-w / 6, w / 6]) this.box(frame, 0.06, h * 0.86, 0.06, x + dx, y, 0.13);
    return this.box(frame, w, 0.07, 0.07, x, y + h - w / 2, 0.13);
  }

  sign(name: SignName, w: number, x: number, y: number, out = 0) {
    this.box('trim', w + 0.14, w / 8 + 0.14, 0.12, x, y - 0.07, out);
    return this.add(signPlane(name, w), 'sign', x, y + w / 16, out + 0.066);
  }
}

/* ---------------------------------- Parts ---------------------------------- */

/** A sloping slab through four corners: two along the eave, then two along the ridge. */
function slope(
  k: Kit,
  name: MaterialName,
  corners: ReadonlyArray<readonly [number, number, number]>,
  thick = 0.16
) {
  const [a, b, c, d] = corners.map((p) => new THREE.Vector3(...p));
  const along = b.clone().sub(a).normalize();
  const normal = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
  const up = normal.clone().cross(along);
  const under = [a, b, c, d].map((p) => p.clone().addScaledVector(normal, -thick));
  const points: number[] = [];
  const uvs: number[] = [];
  const quad = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, s: THREE.Vector3) => {
    for (const v of [p, q, r, p, r, s]) {
      points.push(v.x, v.y, v.z);
      const from = v.clone().sub(a);
      uvs.push(from.dot(along) / 2, from.dot(up) / 2);
    }
  };
  quad(a, b, c, d);
  quad(under[3], under[2], under[1], under[0]);
  quad(under[0], under[1], b, a);
  quad(under[1], under[2], c, b);
  quad(under[2], under[3], d, c);
  quad(under[3], under[0], a, d);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  k.add(g, name);
}

type Gable = { w: number; d: number; h: number; tile: Tile; wall: MaterialName; over?: number };
/** A pitched roof with its ridge along x, standing on y = 0. */
export function gable({ w, d, h, tile, wall, over = 0.5 }: Gable) {
  const k = new Kit();
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0);
  s.lineTo(d / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const loft = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  loft.translate(0, 0, -w / 2);
  loft.rotateY(Math.PI / 2);
  k.add(loft, wall);
  const pitch = h / (d / 2);
  const [x, z] = [w / 2 + over * 0.7, d / 2 + over];
  const [low, top] = [0.2 - over * pitch, h + 0.2];
  slope(k, tile, [
    [-x, low, z],
    [x, low, z],
    [x, top, 0],
    [-x, top, 0],
  ]);
  slope(k, tile, [
    [x, low, -z],
    [-x, low, -z],
    [-x, top, 0],
    [x, top, 0],
  ]);
  k.box('trim', x * 2 + 0.08, 0.16, 0.3, 0, top - 0.09, 0);
  // Barge boards along the gable ends.
  const length = Math.hypot(z, top - low);
  for (const side of [-1, 1])
    for (const face of [-1, 1]) {
      const board = new THREE.BoxGeometry(0.1, 0.24, length);
      board.rotateX(face * Math.atan2(top - low, z));
      k.add(board, 'trim', side * x, (low + top) / 2 - 0.08, (face * z) / 2);
    }
  return k;
}

/** A small window in the roof. */
export function dormer(tile: Tile, wall: MaterialName) {
  const k = new Kit();
  k.box(wall, 1.5, 1.5, 2, 0, 0, 0);
  new Face(k, 0, 1).window(0, 0.35, 0.8, 0.95);
  k.place(gable({ w: 2.1, d: 1.6, h: 0.6, tile, wall, over: 0.18 }), 0, 1.5, 0, Math.PI / 2);
  return k;
}

export const chimney = (k: Kit, x: number, y: number, z: number, h: number) =>
  k
    .box('wallShade', 0.85, h, 0.75, x, y, z)
    .box('trim', 1.05, 0.18, 0.95, x, y + h - 0.1, z)
    .cyl('roofViolet', 0.16, 0.2, 0.4, x - 0.18, y + h, z, 10)
    .cyl('roofViolet', 0.16, 0.2, 0.4, x + 0.2, y + h, z, 10);

const hedge = (k: Kit, w: number, h: number, d: number, x: number, z: number) =>
  k.rounded('hedge', w, h, d, x, 0, z);

/** A clipped bush in a pot. */
export function topiary(k: Kit, x: number, z: number, y = 0, s = 1) {
  k.cyl('trim', 0.42 * s, 0.32 * s, 0.6 * s, x, y, z, 16);
  k.add(new THREE.SphereGeometry(0.55 * s, 14, 10), 'hedge', x, y + 1.02 * s, z);
  k.add(new THREE.SphereGeometry(0.36 * s, 12, 9), 'hedge', x, y + 1.72 * s, z);
}

/** Striped canvas with a scalloped hem. */
export function awning(
  k: Kit,
  stripe: MaterialName,
  y: number,
  z: number,
  width: number,
  reach = 1.5
) {
  const n = Math.round(width / 0.8);
  const w = width / n;
  for (let i = 0; i < n; i++) {
    const name = i % 2 ? 'trim' : stripe;
    const x = -width / 2 + w * (i + 0.5);
    slope(
      k,
      name,
      [
        [x - w / 2, y - reach * 0.42, z + reach],
        [x + w / 2, y - reach * 0.42, z + reach],
        [x + w / 2, y, z],
        [x - w / 2, y, z],
      ],
      0.07
    );
    const hem = new THREE.CylinderGeometry(w / 2, w / 2, 0.06, 14, 1, false, -Math.PI / 2, Math.PI);
    hem.rotateX(Math.PI / 2);
    k.add(hem, name, x, y - reach * 0.42 - 0.06, z + reach - 0.03);
  }
}

/** A round café table for two, with armchairs to the left and right and a canvas shade. */
function table(k: Kit, x: number, z: number, shade: boolean) {
  k.cyl('teak', 0.62, 0.6, 0.07, x, 0.92, z, 28).cyl('iron', 0.05, 0.05, 0.9, x, 0, z, 10);
  k.cyl('iron', 0.3, 0.36, 0.05, x, 0, z, 18);
  for (const [dx, dz, turn] of [
    [-0.26, 0.12, 0],
    [0.27, -0.1, 2.4],
  ]) {
    k.cyl('trim', 0.13, 0.11, 0.02, x + dx, 0.99, z + dz, 16).cyl(
      'trim',
      0.07,
      0.05,
      0.1,
      x + dx,
      1.01,
      z + dz,
      12
    );
    k.cyl('soil', 0.06, 0.06, 0.01, x + dx, 1.1, z + dz, 12);
    k.box(
      'trim',
      0.03,
      0.05,
      0.02,
      x + dx + 0.08 * Math.cos(turn),
      1.04,
      z + dz + 0.08 * Math.sin(turn)
    );
  }
  if (shade) {
    k.cyl('teak', 0.04, 0.045, 3.35, x, 0.05, z, 8).cyl('iron', 0.34, 0.36, 0.12, x, 0.02, z, 18);
    const canvas = new THREE.CylinderGeometry(0.05, 1.72, 0.66, 8, 1, true);
    k.add(canvas, 'linen', x, 3.42, z);
    k.add(new THREE.CylinderGeometry(1.72, 1.7, 0.2, 8, 1, true), 'linen', x, 2.99, z);
    k.add(new THREE.SphereGeometry(0.06, 10, 8), 'teak', x, 3.78, z);
    for (let i = 0; i < 8; i++) {
      const rib = new THREE.CylinderGeometry(0.014, 0.014, 1.78, 4);
      rib
        .rotateZ(1.206)
        .translate(0.84, 3.38, 0)
        .rotateY((i / 8) * Math.PI * 2);
      k.add(rib, 'teak', x, 0, z);
    }
  }
  for (const side of [-1, 1]) chair(k, x + side * TABLES.chair, z, side);
}

/** A bentwood armchair with a woven seat, facing the table. */
function chair(k: Kit, x: number, z: number, side: number) {
  k.rounded('linen', 0.56, 0.08, 0.58, x, 0.54, z).rounded('teak', 0.62, 0.06, 0.64, x, 0.49, z);
  for (const dx of [-0.26, 0.26])
    for (const dz of [-0.27, 0.27]) k.cyl('teak', 0.03, 0.024, 0.5, x + dx, 0, z + dz, 7);
  // The back wraps round the sitter in one curve, with spindles beneath it.
  const back = new THREE.TorusGeometry(0.33, 0.034, 6, 18, Math.PI * 1.15);
  back
    .rotateX(-Math.PI / 2)
    .rotateY(
      (side > 0 ? -1 : 1) * Math.PI * 0.5 -
        Math.PI * 0.075 * (side > 0 ? 1 : -1) +
        (side > 0 ? 0 : Math.PI * 0)
    );
  k.add(back, 'teak', x, 1.12, z);
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.42;
    k.cyl(
      'teak',
      0.016,
      0.016,
      0.56,
      x + side * Math.cos(a) * 0.32,
      0.56,
      z + Math.sin(a) * 0.32,
      5
    );
  }
}

/** Curtain wall round a drum, with panes the same size everywhere. */
export function glassDrum(
  k: Kit,
  r1: number,
  r2: number,
  h: number,
  x: number,
  y: number,
  z: number
) {
  const g = new THREE.CylinderGeometry(r1, r2, h, 44, 1, true);
  const uv = g.attributes.uv;
  const round = Math.max(1, Math.round((r1 * Math.PI * 2) / 8));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, (uv.getY(i) * h) / 9.6);
  k.add(g, 'curtain', x, y + h / 2, z);
}

/** Curtain wall round a box. */
export function glassBox(k: Kit, w: number, h: number, d: number, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const side = i < 8 ? d : w;
    uv.setXY(
      i,
      (uv.getX(i) * Math.max(2, Math.round(side))) / 8,
      (uv.getY(i) * Math.round(h / 1.2)) / 8
    );
  }
  k.add(g, 'curtain', x, y + h / 2, z);
}

/** A parked van, facing +x. */
function van(paint: MaterialName, stripe: MaterialName) {
  const k = new Kit();
  k.rounded(paint, 4, 1.7, 1.9, -0.2, 0.5, 0).rounded(paint, 1.4, 1, 1.86, 2, 0.5, 0);
  k.box('window', 0.08, 0.7, 1.5, 1.82, 1.35, 0).box('window', 0.9, 0.6, 1.94, 1.2, 1.35, 0);
  k.box(stripe, 3.9, 0.22, 1.94, -0.25, 1, 0).box('trim', 0.06, 0.18, 1.3, 2.7, 0.85, 0);
  for (const x of [-1.35, 1.7])
    for (const z of [-0.86, 0.86]) {
      const wheel = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 20);
      wheel.rotateX(Math.PI / 2);
      const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.31, 14);
      hub.rotateX(Math.PI / 2);
      k.add(wheel, 'door', x, 0.42, z).add(hub, 'trim', x, 0.42, z);
    }
  return k;
}

export const cross = (f: Face, size: number, x: number, y: number, out: number) =>
  f
    .box('awningPink', size * 0.3, size, 0.14, x, y, out)
    .box('awningPink', size, size * 0.3, 0.14, x, y + size * 0.35, out + 0.005);

/** Posts and a rail round the edge of a flat roof. */
export function balustrade(k: Kit, w: number, d: number, y: number, x = 0, z = 0) {
  k.box('trim', w, 0.12, 0.16, x, y + 0.62, z + d / 2).box(
    'trim',
    w,
    0.12,
    0.16,
    x,
    y + 0.62,
    z - d / 2
  );
  k.box('trim', 0.16, 0.12, d, x + w / 2, y + 0.62, z).box(
    'trim',
    0.16,
    0.12,
    d,
    x - w / 2,
    y + 0.62,
    z
  );
  const post = (px: number, pz: number) => k.cyl('trim', 0.07, 0.1, 0.64, px, y, pz, 7);
  const nx = Math.round(w / 0.7);
  for (let i = 0; i <= nx; i++)
    for (const side of [-1, 1]) post(x - w / 2 + (w * i) / nx, z + (side * d) / 2);
  const nz = Math.round(d / 0.7);
  for (let i = 1; i < nz; i++)
    for (const side of [-1, 1]) post(x + (side * w) / 2, z - d / 2 + (d * i) / nz);
  // A roof garden inside the rail.
  const beds = Math.max(2, Math.round(w / 0.8));
  for (let i = 0; i < beds; i++) {
    const px = x - w / 2 + (w * (i + 0.5)) / beds;
    for (const side of [-1, 1]) {
      const pz = z + side * (d / 2 - 0.36);
      k.box('wood', 0.5, 0.22, 0.34, px, y, pz);
      k.sphere((i + side) % 3 ? 'hedge' : 'awningPink', 0.24 + (i % 2) * 0.08, px, y + 0.42, pz);
    }
  }
}

/* ---------------------------------- Homes ---------------------------------- */

type Home = {
  wall: MaterialName;
  tile: Tile;
  shutters: MaterialName;
  door: MaterialName;
  /** A gabled bay to one side of the front, or a balcony over the door. */
  feature: 'bay' | 'balcony' | 'dormers';
  side: 1 | -1;
};

function home({ wall, tile, shutters, door, feature, side }: Home) {
  const k = new Kit();
  const [W, D, H] = [6.8, 4.8, 6.6];
  k.box('stone', W + 0.4, 0.4, D + 0.4, 0, 0, 0).rounded(wall, W, H, D, 0, 0.2, 0);
  k.box('trim', W + 0.14, 0.16, D + 0.14, 0, 3.75, 0).box(
    'trim',
    W + 0.3,
    0.2,
    D + 0.3,
    0,
    H + 0.1,
    0
  );
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      k.box('trim', 0.34, H - 0.1, 0.34, (x * W) / 2 - x * 0.12, 0.3, (z * D) / 2 - z * 0.12);
  k.place(gable({ w: W, d: D, h: 2.5, tile, wall }), 0, H + 0.25, 0);
  chimney(k, -side * 2.1, H + 1, -0.9, 2.4);

  const front = new Face(k, 0, D / 2);
  const back = new Face(k, Math.PI, D / 2);
  const left = new Face(k, -Math.PI / 2, W / 2);
  const right = new Face(k, Math.PI / 2, W / 2);

  // Porch.
  k.box('stone', 2.4, 0.2, 1.5, 0, 0, D / 2 + 0.8);
  for (const x of [-1.05, 1.05]) k.cyl('trim', 0.1, 0.12, 3.2, x, 0.2, D / 2 + 1.3, 10);
  k.place(
    gable({ w: 1.7, d: 2.4, h: 0.75, tile, wall: 'trim', over: 0.22 }),
    0,
    3.35,
    D / 2 + 0.7,
    Math.PI / 2
  );
  front.box('cyan', 0.16, 0.34, 0.16, -1.15, 2.5, 0.12);

  if (feature === 'bay') {
    // The bay projects under its own gable.
    k.rounded(wall, 2.7, H, 1.1, side * 2.05, 0.2, D / 2 + 0.3);
    k.place(
      gable({ w: 2.2, d: 2.7, h: 1.5, tile, wall, over: 0.3 }),
      side * 2.05,
      H + 0.2,
      D / 2 - 0.1,
      Math.PI / 2
    );
    const bay = new Face(k, 0, D / 2 + 0.85, side * 2.05);
    bay.glazing('home', 0, 1, 1.9, 1.9, 2).window(0, 4.5, 1.3, 1.6, { box: true, arch: true });
    front.window(-side * 2.2, 1.2, 1.1, 1.6, { shutters, box: true });
    front.window(-side * 2.2, 4.5, 1, 1.5, { shutters }).window(0, 4.7, 0.9, 1.3);
  } else {
    for (const x of [-2.25, 2.25]) {
      front.window(x, 1.2, 1.1, 1.6, { shutters, box: true });
      front.window(x, 4.5, 1, 1.5, { shutters });
    }
    if (feature === 'balcony') {
      front.box('trim', 2.7, 0.18, 1.3, 0, 4.1, 0.6).door(0, 4.28, 1.2, 2.1, door);
      for (let i = -6; i <= 6; i++) front.box('trim', 0.06, 0.8, 0.06, i * 0.2, 4.28, 1.18);
      front.box('trim', 2.7, 0.08, 0.12, 0, 5.05, 1.18);
      for (const x of [-1.3, 1.3]) front.box('trim', 0.08, 0.86, 1.2, x, 4.28, 0.6);
    } else {
      front.window(0, 4.6, 1, 1.4, { arch: true, box: true });
      for (const x of [-1.7, 1.7]) k.place(dormer(tile, wall), x, H + 0.35, 1.25);
    }
  }
  for (const f of [left, right]) {
    f.window(-1.1, 1.3, 0.9, 1.5).window(1.1, 1.3, 0.9, 1.5).window(0, 4.5, 1, 1.5, { shutters });
    f.window(0, H + 0.75, 0.7, 0.8, { arch: true, plain: true });
  }
  back.door(-1.8, 0.22, 1.3, 2.8).window(1.4, 1.2, 1.7, 1.6);
  for (const x of [-2, 0, 2]) back.window(x, 4.5, 0.9, 1.4);

  for (const x of [-1, 1])
    hedge(k, 1.9, 0.75, 0.7, x * 2.4, D / 2 + 0.75 + (feature === 'bay' && x === side ? 0.75 : 0));
  // Letterbox.
  k.box('rail', 0.08, 1, 0.08, 1.75, 0, D / 2 + 2).rounded(
    door,
    0.4,
    0.34,
    0.6,
    1.75,
    1,
    D / 2 + 2
  );
  return k;
}

/** Lantern Row 2: stacked modern volumes with a roof terrace. */
function villa() {
  const k = new Kit();
  k.box('stone', 7.6, 0.24, 5.4, 0, 0, 0);
  k.rounded('wall', 7.2, 3.7, 4.8, 0, 0.1, 0).rounded('trim', 7.7, 0.3, 5.3, 0, 3.75, 0);
  k.rounded('plasterSky', 4.6, 3.3, 4.2, -1.2, 4, -0.1).rounded(
    'trim',
    5.2,
    0.3,
    4.9,
    -1.2,
    7.2,
    -0.1
  );
  const front = new Face(k, 0, 2.4);
  front.glazing('home', -2.2, 0.55, 2.3, 2.6, 2);
  // Timber slats beside the door.
  for (let i = 0; i < 9; i++) front.box('wood', 0.13, 3.2, 0.12, 1.25 + i * 0.27, 0.3, 0.05);
  front.box('window', 1.9, 0.6, 0.08, 2.35, 2.5, 0.13);
  k.box('trim', 2.6, 0.16, 1.5, 0, 3.35, 3).box('cyan', 2.4, 0.05, 0.08, 0, 3.3, 3.72);
  const upper = new Face(k, 0, 2, -1.2);
  upper.glazing('home', 0, 4.35, 3.6, 2.5, 3);
  upper.box('glass', 4.6, 0.75, 0.06, 0, 4.1, 0.62).box('trim', 4.7, 0.08, 0.12, 0, 4.85, 0.62);
  new Face(k, Math.PI / 2, 3.6).window(0.9, 1.2, 1, 1.6).window(-1, 1.2, 1, 1.6);
  new Face(k, -Math.PI / 2, 3.6).window(0.9, 1.2, 1, 1.6).window(-1, 1.2, 1, 1.6);
  new Face(k, -Math.PI / 2, 2.3, -1.2, -0.1).window(0, 4.9, 1.8, 1.4);
  const back = new Face(k, Math.PI, 2.4);
  for (const x of [-2.2, 0, 2.2]) back.window(x, 1.2, 1.2, 1.6);
  new Face(k, Math.PI, 2.2, -1.2).window(-1, 4.8, 1, 1.5).window(1, 4.8, 1, 1.5);
  // Stair tower with a small blue dome.
  k.cyl('wall', 1.15, 1.15, 7.3, 2.25, 0.2, -1.1, 24).cyl(
    'trim',
    1.3,
    1.3,
    0.22,
    2.25,
    7.4,
    -1.1,
    24
  );
  k.dome('dome', 1.15, 2.25, 7.6, -1.1, 0.85).ring(6, 0.4, 1, 1.16, 5.4, 2.25, -1.1);
  // Terrace: pergola, planter and a lounger.
  for (const x of [1.4, 3.3]) for (const z of [0.4, 2.1]) k.box('wood', 0.12, 2.2, 0.12, x, 4, z);
  for (let i = 0; i < 6; i++) k.box('wood', 2.3, 0.1, 0.1, 2.35, 6.2, 0.35 + i * 0.36);
  k.rounded('trim', 1.9, 0.4, 0.45, 2.4, 4.05, 2.2);
  for (let i = 0; i < 6; i++)
    k.add(
      new THREE.SphereGeometry(0.24, 9, 7),
      i % 2 ? 'awningPink' : 'hedge',
      1.65 + i * 0.3,
      4.6,
      2.2
    );
  // Solar panels.
  for (const x of [-2.4, -0.4]) {
    const panel = new THREE.BoxGeometry(1.7, 0.08, 1.5);
    panel.rotateX(0.42);
    k.add(panel, 'banner', x, 7.95, -0.2).box('rail', 1.5, 0.5, 0.08, x, 7.5, -0.75);
  }
  hedge(k, 2.4, 0.7, 0.7, -2.3, 3.2);
  hedge(k, 2.3, 0.7, 0.7, 2.5, 3.2);
  return k;
}

/* ---------------------------------- Shops ---------------------------------- */

/** The opening view looks at the café's side and back, so those are its best faces. */
function cafe() {
  const k = new Kit();
  // One white room with a taller wing behind it.
  k.box('stone', 6.9, 0.3, 5.4, 0.55, 0, -0.1);
  k.rounded('wall', 6.4, 4, 5, 0.6, 0.1, -0.1).rounded('trim', 6.8, 0.24, 5.4, 0.6, 4.05, -0.1);
  k.rounded('wall', 2.9, 1.9, 4.3, 2.2, 4.1, -0.3).rounded('trim', 3.3, 0.2, 4.7, 2.2, 5.95, -0.3);
  // A low parapet round the roof garden.
  for (const [w, d, x, z] of [
    [3.4, 0.2, -0.95, 2.35],
    [3.4, 0.2, -0.95, -2.55],
    [0.2, 4.9, -2.6, -0.1],
  ])
    k.box('wall', w, 0.5, d, x, 4.28, z).box('trim', w + 0.1, 0.08, d + 0.1, x, 4.78, z);

  const front = new Face(k, 0, 2.4);
  front.sign('cafe', 3.6, 0.5, 3.45, 0.08);
  front.archway('cafe', 2.5, 0.55, 1.7, 2.75);
  front.archway('cafe', -1.75, 0.55, 1.1, 2.6);
  const side = new Face(k, -Math.PI / 2, 2.6);
  side.archway('cafe', -1.35, 0.45, 1.75, 2.85).archway('cafe', 1.15, 0.45, 1.75, 2.85);
  new Face(k, -Math.PI / 2, 2.7).sign('cafe', 3.9, -0.1, 4.31, 0.06);
  const back = new Face(k, Math.PI, 2.6);
  for (const x of [-2.6, 0.1, 1.85])
    back.archway('cafe', x, 0.7, 1.15, 2.4).box('trim', 1.6, 0.12, 0.34, x, 0.56, 0.14);
  new Face(k, Math.PI / 2, 3.8)
    .archway('cafe', -1.1, 0.7, 1.15, 2.4)
    .archway('cafe', 1.2, 0.7, 1.15, 2.4);
  const wing = new Face(k, -Math.PI / 2, 1.45, 2.2, -0.3);
  for (const x of [-1.2, 0, 1.2]) wing.window(x, 4.45, 0.7, 1.15, { arch: true });
  new Face(k, Math.PI, 2.15, 2.2, -0.3).window(0, 4.5, 1.1, 1.05, { plain: true });

  // Pergola over the side terrace, with lanterns under its beams.
  const [px, pz] = [
    [-6.1, -2.75],
    [-2.3, 1.7],
  ];
  for (const x of px)
    for (const z of pz)
      if (x < -3) k.box('teak', 0.2, 3.2, 0.2, x, 0.1, z).box('trim', 0.38, 0.3, 0.38, x, 0.1, z);
  for (const z of pz) k.box('teak', 4, 0.22, 0.16, -4.5, 3.3, z);
  for (const x of px) k.box('teak', 0.16, 0.2, 4.6, x, 3.14, -0.3);
  for (let i = 0; i <= 12; i++) k.box('teak', 0.08, 0.16, 4.7, -6.3 + i * 0.3, 3.5, -0.3);
  const lantern = (x: number, y: number, z: number) => {
    k.cyl('iron', 0.012, 0.012, 0.4, x, y + 0.42, z, 4).cyl(
      'iron',
      0.03,
      0.17,
      0.12,
      x,
      y + 0.32,
      z,
      6
    );
    k.cyl('lantern', 0.12, 0.1, 0.26, x, y + 0.06, z, 6).cyl('iron', 0.12, 0.13, 0.04, x, y, z, 6);
  };
  lantern(-5.3, 2.35, -1.5);
  lantern(-4.4, 2.5, 0.9);
  lantern(-3.4, 2.35, -1.1);
  for (const [x, z] of [
    [-2.95, 2.75],
    [1.4, 2.75],
  ])
    lantern(x, 2.5, z);
  for (const [x, z] of [
    [-2.8, 2.6],
    [1.4, 2.6],
  ])
    k.box('iron', 0.05, 0.05, 0.4, x, 3.32, z);

  table(k, -4.75, -0.35, false);
  for (const x of TABLES.shifts) table(k, x, TABLES.out, true);

  // A low planted wall with an iron rail closes the terrace off from the garden.
  const wall = (x0: number, z0: number, x1: number, z1: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0);
    const turn = Math.atan2(x1 - x0, z1 - z0);
    const part = new Kit();
    part.box('ashlar', 0.4, 0.5, long, 0, 0, 0).box('trim', 0.54, 0.1, long + 0.1, 0, 0.5, 0);
    part.box('iron', 0.045, 0.045, long, 0, 1.22, 0).box('iron', 0.03, 0.03, long, 0, 0.72, 0);
    const n = Math.max(2, Math.round(long / 0.17));
    for (let i = 0; i <= n; i++) part.box('iron', 0.022, 0.62, 0.022, 0, 0.6, (i / n - 0.5) * long);
    k.place(part, (x0 + x1) / 2, 0.02, (z0 + z1) / 2, turn);
  };
  wall(-7.1, -1.6, -7.1, 2.5);
  const turnAt = (i: number) => {
    const a = (i / 5) * (Math.PI / 2);
    return [-5 - Math.cos(a) * 2.1, -1.6 - Math.sin(a) * 2.1] as const;
  };
  for (let i = 0; i < 5; i++) wall(...turnAt(i), ...turnAt(i + 1));
  wall(-5, -3.7, -3.1, -3.7);
  for (const [x, z] of [
    [-7.1, 2.55],
    [-3.05, -3.7],
  ])
    k.box('trim', 0.5, 1.3, 0.5, x, 0, z).add(
      new THREE.SphereGeometry(0.2, 14, 10),
      'trim',
      x,
      1.46,
      z
    );

  // The menu, chalked on a folding board.
  const board = new Kit();
  for (const lean of [-0.16, 0.16]) {
    const leaf = new THREE.BoxGeometry(0.86, 1.36, 0.05).rotateX(-lean);
    board.add(leaf, 'teak', 0, 0.68, lean * 1.5);
    const slate = new THREE.BoxGeometry(0.72, 1.18, 0.05).rotateX(-lean);
    board.add(slate, 'slate', 0, 0.7, lean * 1.5 + Math.sign(lean) * 0.014);
  }
  const chalk = (w: number, h: number, x: number, y: number) =>
    board.add(
      new THREE.BoxGeometry(w, h, 0.01).rotateX(-0.16),
      'trim',
      x,
      y,
      0.36 - y * 0.16 + 0.018
    );
  chalk(0.24, 0.17, -0.02, 0.98);
  chalk(0.07, 0.03, 0.14, 1);
  chalk(0.34, 0.025, 0, 0.84);
  for (const [i, w] of [0.46, 0.36, 0.42, 0.3].entries()) chalk(w, 0.022, -0.06, 0.68 - i * 0.11);
  k.place(board, -5.6, 0.04, 3.5, -2.5);
  return k;
}

/** Where the café's tree and planting stand, in the block's own coordinates. */
export function cafeGarden() {
  const p = placeById('cafe');
  const [cx, cz] = polar(p.angle, p.radius);
  const turn = (p.angle * Math.PI) / 180 + Math.PI;
  const at = (x: number, z: number) => ({
    x: cx + x * Math.cos(turn) + z * Math.sin(turn),
    z: cz - x * Math.sin(turn) + z * Math.cos(turn),
  });
  const plants: Array<{
    species: Species;
    x: number;
    z: number;
    y: number;
    s: number;
    turn?: number;
    tall?: number;
  }> = [];
  const add = (
    species: Species,
    x: number,
    z: number,
    y: number,
    s: number,
    tall = 1,
    facing?: number
  ) =>
    plants.push({
      species,
      ...at(x, z),
      y,
      s,
      tall,
      turn: facing === undefined ? undefined : turn + facing,
    });
  // Round the foot of the tree.
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    add(
      i % 3 ? 'flowering' : 'cycad',
      0.8 + Math.cos(a) * 1.15,
      -5 + Math.sin(a) * 1.05,
      0.2,
      0.6 + (i % 2) * 0.12,
      0.8
    );
  }
  // Along the terrace wall, inside and out.
  for (const [species, x, z, s] of [
    ['shrub', -7.65, 1.7, 0.62],
    ['bougainvillea', -7.7, 0.5, 0.7],
    ['shrub', -7.7, -0.7, 0.66],
    ['flowering', -7.5, -1.9, 0.72],
    ['cycad', -6.9, -3.3, 0.72],
    ['shrub', -5.9, -4.1, 0.7],
    ['flowering', -4.8, -4.5, 0.74],
    ['shrub', 1.1, -3.5, 0.6],
    ['flowering', 2.3, -3.6, 0.72],
    ['shrub', 3.5, -3.5, 0.66],
    ['bougainvillea', 4.3, -2.4, 0.76],
    ['cycad', -3.3, 2.7, 0.5],
    ['shrub', 4.3, 1.4, 0.7],
  ] as const)
    add(species, x, z, 0.08, s, 0.9);
  // Flowers over the parapet, the pergola and the wing.
  add('trailing', -2.62, -2.35, 4.72, 0.5, 0.8, -Math.PI / 2);
  for (let i = 0; i < 3; i++)
    add('trailing', -2.1 + i * 1.3, -2.62, 4.72, 0.78, 0.5 + (i % 2) * 0.3, Math.PI);
  for (let i = 0; i < 3; i++)
    if (i !== 1) add('trailing', -5.7 + i * 1.5, -2.35, 3.62, 0.72, 0.34 + i * 0.1, Math.PI);
  for (let i = 0; i < 3; i++)
    if (i !== 1) add('trailing', -6.3, -1.6 + i * 1.5, 3.62, 0.72, 0.52 - i * 0.12, -Math.PI / 2);
  for (const [x, z] of [
    [-1.7, 1.4],
    [-1.6, -1.7],
    [-0.4, 1.5],
    [-0.3, -1.8],
    [-1.9, -0.2],
  ])
    add('shrub', x, z, 4.15, 0.62, 0.9);
  add('trailing', 2.2, -2.5, 6.05, 0.95, 0.7, Math.PI);
  const trunk = at(0.8, -5);
  return { tree: { ...trunk, turn: Math.PI }, plants };
}

function grocery() {
  const k = new Kit();
  const [W, D, H] = [8, 5.2, 6.8];
  k.box('stone', W + 0.3, 0.3, D + 0.3, 0, 0, 0).rounded('plasterSky', W, H, D, 0, 0.1, 0);
  k.box('trim', W + 0.3, 0.26, D + 0.3, 0, H, 0).box('trim', W + 0.14, 0.14, D + 0.14, 0, 4.1, 0);
  const front = new Face(k, 0, D / 2);
  front.box('trim', W - 0.3, 3.5, 0.1, 0, 0.3, 0.02);
  for (const x of [-2.55, 2.55]) front.glazing('shop', x, 0.7, 2.5, 2.3, 1);
  front.sign('grocery', 4.6, 0, 4.24, 0.2);
  awning(k, 'awningCyan', 4.06, D / 2, W - 0.1, 1.5);
  for (const x of [-2.9, -1, 1, 2.9]) front.window(x, 5.3, 0.95, 1.1);
  for (const ry of [-Math.PI / 2, Math.PI / 2])
    new Face(k, ry, W / 2)
      .window(-1.2, 1.3, 1, 1.6)
      .window(1.2, 1.3, 1, 1.6)
      .window(0, 4.9, 1.6, 1.2);
  new Face(k, Math.PI, D / 2)
    .door(2.2, 0.2, 1.5, 2.9)
    .window(-1.4, 1.3, 2, 1.5)
    .window(0, 4.9, 2.6, 1.2);
  // Fruit and vegetables on sloping stands.
  const produce: MaterialName[][] = [
    ['awningPink', 'hedge', 'roofViolet'],
    ['hedge', 'awningPink', 'trim'],
  ];
  [-2.7, 2.7].forEach((x, side) => {
    for (let row = 0; row < 2; row++) {
      const [y, z] = [0.62 + row * 0.42, D / 2 + 1.75 - row * 0.62];
      k.box('wood', 2.7, 0.3, 0.66, x, y - 0.12, z).box('wood', 0.1, y, 0.5, x - 1.2, 0, z);
      k.box('wood', 0.1, y, 0.5, x + 1.2, 0, z);
      for (let i = 0; i < 9; i++)
        for (const dz of [-0.16, 0.16])
          k.add(
            new THREE.SphereGeometry(0.155, 8, 6),
            produce[side][Math.floor(i / 3)],
            x - 1.16 + i * 0.29,
            y + 0.24,
            z + dz
          );
    }
  });
  // Deliveries by the side wall.
  for (const [x, y, z] of [
    [4.55, 0, 1.6],
    [4.55, 0, 0.7],
    [4.55, 0.8, 1.2],
  ])
    k.box('wood', 0.8, 0.78, 0.8, x, y, z);
  // Plant on the roof.
  k.rounded('wallShade', 1.8, 1.1, 1.4, -2, H + 0.2, -0.8).cyl(
    'rail',
    0.45,
    0.45,
    0.1,
    -2,
    H + 1.3,
    -0.8,
    18
  );
  k.cyl('trim', 0.9, 0.9, 1.4, 2.2, H + 0.5, -0.9, 20).cyl(
    'roofBlue',
    0.05,
    1,
    0.5,
    2.2,
    H + 1.9,
    -0.9,
    20
  );
  return k;
}

/* ------------------------------ Public buildings ---------------------------- */

export const UNIVERSITY_STEPS = 0.9;
function university() {
  const k = new Kit();
  const up = UNIVERSITY_STEPS;
  k.box('stone', 12.6, up, 6.2, 0, 0, -0.5);
  for (let i = 0; i < 4; i++)
    k.box('stone', 8.6 + i * 0.1, up - (i + 1) * 0.18, 0.5, 0, 0, 2.8 + i * 0.42);
  k.rounded('wall', 11.8, 5.4, 5, 0, up, -0.8).box('trim', 12.2, 0.4, 5.4, 0, up + 5.2, -0.8);
  k.box('trim', 12, 0.3, 5.2, 0, up, -0.8);
  // Portico.
  k.box('trim', 8.4, 0.18, 1.8, 0, up, 1.75);
  for (let i = 0; i < 6; i++) {
    // The middle pair stands a little further apart, to leave the way to the door clear.
    const x = [-3.6, -2.16, -1.08, 1.08, 2.16, 3.6][i];
    k.cyl('trim', 0.3, 0.36, 4.3, x, up + 0.2, 2.2, 18).cyl(
      'trim',
      0.46,
      0.46,
      0.2,
      x,
      up + 0.1,
      2.2,
      18
    );
    k.cyl('trim', 0.46, 0.32, 0.26, x, up + 4.45, 2.2, 18);
  }
  k.box('trim', 8.6, 0.85, 1.9, 0, up + 4.7, 1.75);
  new Face(k, 0, 2.7).sign('university', 5.8, 0, up + 4.76);
  k.place(
    gable({ w: 2, d: 8.6, h: 1.75, tile: 'tileBlue', wall: 'trim', over: 0.24 }),
    0,
    up + 5.55,
    1.75,
    Math.PI / 2
  );
  // Clock in the pediment.
  const disc = (r: number, name: MaterialName, z: number) => {
    const g = new THREE.CylinderGeometry(r, r, 0.08, 28);
    g.rotateX(Math.PI / 2);
    k.add(g, name, 0, up + 6.2, z);
  };
  disc(0.5, 'roofBlue', 2.78);
  disc(0.42, 'trim', 2.82);
  k.box('door', 0.05, 0.3, 0.03, 0, up + 6.18, 2.88).box(
    'door',
    0.22,
    0.05,
    0.03,
    0.09,
    up + 6.18,
    2.88
  );
  // Drum, dome and lantern.
  k.cyl('trim', 3, 3, 0.4, 0, up + 5.6, -0.9, 40).cyl('wall', 2.5, 2.5, 2.2, 0, up + 5.8, -0.9, 40);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    new Face(k, a, 2.5, 0, -0.9).window(0, up + 6.4, 0.6, 1.2, { arch: true, plain: true });
  }
  k.cyl('trim', 2.8, 2.8, 0.26, 0, up + 8, -0.9, 40).dome('dome', 2.6, 0, up + 8.25, -0.9, 1.02);
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.TorusGeometry(2.62, 0.06, 6, 30, Math.PI);
    rib.scale(1, 1.02, 1);
    k.add(rib, 'trim', 0, up + 8.25, -0.9, (i / 6) * Math.PI);
  }
  k.cyl('trim', 0.5, 0.6, 0.9, 0, up + 10.8, -0.9, 14).dome('dome', 0.52, 0, up + 11.7, -0.9);
  k.cyl('trim', 0.03, 0.06, 1.1, 0, up + 12.1, -0.9, 8).sphere('cyan', 0.17, 0, up + 13.3, -0.9);
  // Wings, doors and banners.
  const front = new Face(k, 0, 1.7);
  for (const x of [-2.2, 2.2]) front.window(x, up + 1, 1, 2.6, { arch: true });
  for (const x of [-5, 5]) {
    front.window(x, up + 1, 1.15, 3, { arch: true });
    for (const dx of [-0.95, 0.95]) front.box('trim', 0.3, 5, 0.2, x + dx, up + 0.2, 0.05);
  }
  for (const x of [-1, 1]) {
    k.box('rail', 0.1, 5.6, 0.1, x * 6.2, 0, 3.3).box('rail', 1.05, 0.06, 0.06, x * 5.72, 5.4, 3.3);
    k.box(x < 0 ? 'roofViolet' : 'banner', 0.92, 2.5, 0.05, x * 5.7, 2.9, 3.3);
    k.box('cyan', 0.92, 0.12, 0.07, x * 5.7, 3.05, 3.3).box(
      'trim',
      0.4,
      0.4,
      0.07,
      x * 5.7,
      4.4,
      3.3
    );
    topiary(k, x * 4.8, 3.6);
  }
  for (const ry of [-Math.PI / 2, Math.PI / 2]) {
    const f = new Face(k, ry, 5.9, 0, -0.8);
    for (const x of [-1.4, 1.4]) f.window(x, up + 1, 1.1, 3, { arch: true });
  }
  const back = new Face(k, Math.PI, 3.3);
  for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) back.window(x, up + 1, 1.1, 3, { arch: true });
  balustrade(k, 3, 4.8, up + 5.6, -4.4, -0.8);
  balustrade(k, 3, 4.8, up + 5.6, 4.4, -0.8);
  return k;
}

function hospital() {
  const k = new Kit();
  const [W, D] = [11.4, 5.6];
  k.box('stone', W + 0.5, 0.24, D + 0.5, 0, 0, 0).rounded('wall', W, 9.6, D, 0, 0.1, 0);
  // Bands of glass between white floors.
  for (let i = 0; i < 3; i++) {
    const y = 1 + i * 3.1;
    glassBox(k, W + 0.06, 1.5, D + 0.06, 0, y, 0);
    k.rounded('trim', W + 0.5, 0.22, D + 0.5, 0, y + 1.85, 0);
    for (const x of [-4.6, -3.4, 3.4, 4.6]) k.box('trim', 0.16, 1.5, D + 0.2, x, y, 0);
  }
  // Rounded central bay.
  glassDrum(k, 2.1, 2.1, 6.6, 0, 3.4, D / 2 - 0.4);
  for (const y of [3.4, 5.6, 7.8, 9.9]) k.cyl('trim', 2.3, 2.3, 0.22, 0, y, D / 2 - 0.4, 36);
  k.cyl('wall', 1.95, 1.95, 1.7, 0, 10.1, D / 2 - 0.8, 32).cyl(
    'trim',
    2.1,
    2.1,
    0.22,
    0,
    11.7,
    D / 2 - 0.8,
    32
  );
  k.dome('dome', 1.85, 0, 11.9, D / 2 - 0.8, 0.72);
  cross(new Face(k, 0, D / 2 - 0.8 + 1.95), 1.2, 0, 10.35, 0);
  // Entrance canopy.
  k.box('wall', 5.4, 3.3, 0.6, 0, 0.1, D / 2 + 0.2);
  const front = new Face(k, 0, D / 2 + 0.5);
  for (const x of [-2, 2]) front.glazing('lobby', x, 0.6, 0.9, 2.3, 0);
  k.rounded('trim', 5.4, 0.32, 2.4, 0, 3.3, D / 2 + 1.3);
  for (const x of [-2.4, 2.4]) k.cyl('trim', 0.13, 0.15, 3.3, x, 0, D / 2 + 2.2, 14);
  k.box('cyan', 5, 0.05, 0.06, 0, 3.27, D / 2 + 2.5);
  new Face(k, 0, D / 2 + 2.5).sign('hospital', 4.6, 0, 3.66);
  // Helipad.
  k.cyl('trim', 1.75, 1.75, 0.24, 3.6, 9.7, -0.5, 36).cyl(
    'roofBlue',
    1.55,
    1.55,
    0.06,
    3.6,
    9.94,
    -0.5,
    36
  );
  k.box('trim', 0.2, 0.03, 1.4, 3.1, 10, -0.5).box('trim', 0.2, 0.03, 1.4, 4.1, 10, -0.5);
  k.box('trim', 1, 0.03, 0.2, 3.6, 10, -0.5);
  k.rounded('wallShade', 2.4, 1.1, 2, -3.6, 9.7, -0.7).rounded(
    'wallShade',
    1,
    0.7,
    1,
    -1.9,
    9.7,
    -1.6
  );
  cross(new Face(k, -Math.PI / 2, W / 2), 1.6, 0, 7.4, 0.12);
  cross(new Face(k, Math.PI / 2, W / 2), 1.6, 0, 7.4, 0.12);
  const ambulance = van('trim', 'awningPink');
  ambulance.box('cyan', 0.5, 0.16, 1.1, 0.3, 2.2, 0);
  cross(new Face(ambulance, 0, 0.96), 0.75, -0.9, 1.25, 0);
  k.place(ambulance, 4.35, 0, D / 2 + 1.5, 0, 0.86);
  topiary(k, -3.1, D / 2 + 1);
  topiary(k, -4.6, D / 2 + 1);
  return k;
}

function office() {
  const k = new Kit();
  k.cyl('stone', 4, 4.1, 0.24, 0, 0, 0, 44);
  // An open ground floor under four glazed storeys.
  k.cyl('wall', 2.6, 2.6, 3.4, 0, 0.2, 0, 32);
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2;
    k.cyl('trim', 0.17, 0.17, 3.3, Math.sin(a) * 3.35, 0.2, Math.cos(a) * 3.35, 12);
  }
  for (let i = 1; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    new Face(k, a, 2.52).glazing('lobby', 0, 0.6, 1.5, 2.4, 0);
  }
  glassDrum(k, 3.35, 3.35, 9.2, 0, 3.6, 0);
  for (let i = 0; i <= 4; i++) k.cyl('trim', 3.75, 3.75, 0.24, 0, 3.4 + i * 2.35, 0, 48);
  k.fins(24, 3.55, 9.2, 0, 3.6, 0);
  k.cyl('wall', 2.3, 2.5, 1.1, 0, 13, 0, 32).dome('glass', 2.2, 0, 14, 0, 0.6);
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.TorusGeometry(2.21, 0.05, 6, 24, Math.PI);
    rib.scale(1, 0.6, 1);
    k.add(rib, 'trim', 0, 14, 0, (i / 4) * Math.PI);
  }
  k.cyl('cyan', 2.55, 2.55, 0.1, 0, 13.95, 0, 36).cyl('trim', 0.04, 0.07, 1.6, 0, 15.2, 0, 8);
  k.rounded('trim', 3.6, 0.28, 2.4, 0, 3.3, 3.4).box('cyan', 3.4, 0.05, 0.06, 0, 3.26, 4.6);
  for (const x of [-1.6, 1.6]) k.cyl('trim', 0.1, 0.12, 3.3, x, 0, 4.4, 12);
  new Face(k, 0, 4.6).sign('office', 3.2, 0, 3.6);
  topiary(k, -2.6, 3.9);
  topiary(k, 2.6, 3.9);
  return k;
}

const TOWER_TOP = 18;
/** Skyline Tower: a square plan that turns and narrows as it climbs. */
function skylineTower() {
  const k = new Kit();
  k.rounded('stone', 11, 0.24, 9.4, 0, 0, 0);
  k.rounded('wall', 9.4, 3.4, 8, 0, 0.1, 0).rounded('trim', 10, 0.35, 8.8, 0, 3.4, 0);
  const front = new Face(k, 0, 4);
  for (const x of [-3, 3]) front.glazing('lobby', x, 0.5, 2.6, 2.5, 2);
  for (const ry of [-Math.PI / 2, Math.PI / 2]) {
    const f = new Face(k, ry, 4.7);
    for (const x of [-2.3, 0, 2.3]) f.glazing('lobby', x, 0.5, 1.8, 2.5, 1);
  }
  k.rounded('trim', 5.2, 0.3, 2.2, 0, 3.3, 4.9).box('cyan', 5, 0.06, 0.08, 0, 3.27, 5.98);
  for (const x of [-2.3, 2.3]) k.cyl('trim', 0.12, 0.14, 3.3, x, 0, 5.7, 14);
  new Face(k, 0, 6).sign('tower', 4.4, 0, 3.64);
  topiary(k, -3.6, 5.2, 0, 1.1);
  topiary(k, 3.6, 5.2, 0, 1.1);

  const sides = 48;
  const levels = 40;
  const at = (t: number, a: number, grow = 0): [number, number] => {
    // A softened square, turned a fifth of the way round by the top.
    const c = Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5;
    const r = 3.7 * (1 - 0.8 * t ** 1.5) * c ** -0.2 + grow;
    const turn = a + t * 1.7;
    return [Math.sin(turn) * r, Math.cos(turn) * r];
  };
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= levels; j++)
    for (let i = 0; i <= sides; i++) {
      const t = j / levels;
      const [x, z] = at(t, (i / sides) * Math.PI * 2);
      positions.push(x, 3.7 + t * TOWER_TOP, z);
      uvs.push((i / sides) * 3, t * 2.75);
      if (i < sides && j < levels) {
        const a = j * (sides + 1) + i;
        indices.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  k.add(g, 'curtain');

  // White ribs follow each corner up the building.
  for (let c = 0; c < 4; c++) {
    const curve = new THREE.CatmullRomCurve3(
      Array.from({ length: 18 }, (_, i) => {
        const t = i / 17;
        // They stand clear of the glass at the foot and close in on it higher up.
        const [x, z] = at(t, Math.PI / 4 + (c * Math.PI) / 2, 0.05 + 0.85 * (1 - t) ** 2.4);
        return new THREE.Vector3(x, 3.6 + t * TOWER_TOP, z);
      })
    );
    k.add(new THREE.TubeGeometry(curve, 60, 0.24, 7), 'trim');
  }
  const plate = (t: number, h: number, name: 'trim' | 'cyan', grow: number) => {
    const s = new THREE.Shape(
      Array.from({ length: 40 }, (_, i) => {
        const [x, z] = at(t, (i / 40) * Math.PI * 2, grow);
        return new THREE.Vector2(x, -z);
      })
    );
    const p = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
    p.rotateX(-Math.PI / 2);
    k.add(p, name, 0, 3.7 + t * TOWER_TOP, 0);
  };
  for (const t of [0.2, 0.4, 0.6, 0.8]) plate(t, 0.22, 'trim', 0.16);
  plate(1, 0.5, 'trim', 0.2);
  k.cyl('trim', 0.05, 0.5, 1.6, 0, TOWER_TOP + 4.1, 0, 12);
  return k;
}

/* ------------------------------- Developments ------------------------------- */

/** Northstar Labs: a glass drum and studio block over an open lobby. */
function northstarLabs() {
  const k = new Kit();
  k.box('stone', 11.4, 0.24, 6.6, 0, 0, 0);
  k.rounded('wall', 10.8, 3.5, 5.8, 0, 0.1, 0).rounded('trim', 11.2, 0.3, 6.3, 0, 3.5, 0);
  const front = new Face(k, 0, 2.9);
  for (const x of [-3.3, 3.3]) front.glazing('lobby', x, 0.6, 3, 2.4, 3);
  k.rounded('trim', 4.4, 0.28, 1.7, 0, 3.3, 3.6).box('cyan', 4.2, 0.05, 0.06, 0, 3.27, 4.45);
  new Face(k, 0, 4.45).sign('northstar', 4, 0, 3.6);
  glassDrum(k, 2.65, 2.75, 9.6, -2.1, 3.8, -0.1);
  for (let i = 0; i <= 4; i++) k.cyl('trim', 2.95, 2.95, 0.18, -2.1, 3.75 + i * 2.4, -0.1, 40);
  k.fins(16, 2.84, 9.6, -2.1, 3.8, -0.1).dome('glass', 2.6, -2.1, 13.5, -0.1, 0.5);
  k.cyl('cyan', 2.8, 2.8, 0.12, -2.1, 13.5, -0.1, 40);
  // A four-pointed star for the name over the door.
  for (const [sx, sy] of [
    [0.34, 1.15],
    [0.8, 0.34],
  ]) {
    const star = new THREE.OctahedronGeometry(1);
    star.scale(sx, sy, 0.2);
    k.add(star, 'cyan', -2.1, 16.2, -0.1);
  }
  k.cyl('trim', 0.05, 0.07, 1.4, -2.1, 14.7, -0.1, 8);
  glassBox(k, 4, 6, 4.2, 3, 3.8, -0.2);
  for (let i = 1; i < 4; i++) k.box('trim', 4.2, 0.16, 4.4, 3, 3.7 + i * 2, -0.2);
  k.rounded('trim', 4.4, 0.3, 4.6, 3, 9.75, -0.2);
  // Roof garden.
  k.box('hedge', 3.8, 0.16, 4, 3, 10, -0.2);
  for (const [x, z] of [
    [1.9, 0.9],
    [3.9, -1.2],
    [2.3, -1.4],
  ])
    k.add(new THREE.SphereGeometry(0.55, 12, 9), 'hedge', x, 10.6, z);
  for (const x of [-1.9, 1.9]) topiary(k, x, 4.1, 0, 0.85);
  return k;
}

/** Skylight University: a glass dome between two studio wings. */
function skylightUniversity() {
  const k = new Kit();
  k.box('stone', 11.6, 0.24, 6.8, 0, 0, 0);
  for (const x of [-3.9, 3.9]) {
    k.rounded('plasterLilac', 3.5, 6.6, 5, x, 0.1, -0.2).rounded(
      'trim',
      3.9,
      0.3,
      5.4,
      x,
      6.6,
      -0.2
    );
    const wing = new Face(k, 0, 2.3, x);
    wing.glazing('class', 0, 0.8, 2.6, 2.2, 2).glazing('class', 0, 4, 2.6, 2.1, 2);
    const outside = new Face(k, x > 0 ? Math.PI / 2 : -Math.PI / 2, 1.75, x, -0.2);
    for (const dx of [-1.2, 1.2]) outside.window(dx, 1, 1, 1.9).window(dx, 4.2, 1, 1.8);
    balustrade(k, 3.4, 4.8, 6.85, x, -0.2);
  }
  glassDrum(k, 2.7, 2.7, 6.2, 0, 0.2, -0.1);
  for (const y of [3.35, 6.3]) k.cyl('trim', 2.95, 2.95, 0.3, 0, y, -0.1, 44);
  k.dome('glass', 2.75, 0, 6.6, -0.1, 1.05);
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.TorusGeometry(2.78, 0.07, 6, 30, Math.PI);
    rib.scale(1, 1.05, 1);
    k.add(rib, 'trim', 0, 6.6, -0.1, (i / 6) * Math.PI);
  }
  k.cyl('trim', 0.4, 0.5, 0.4, 0, 9.4, -0.1, 14).cyl('trim', 0.05, 0.1, 1.5, 0, 9.7, -0.1, 8);
  k.sphere('cyan', 0.22, 0, 11.3, -0.1);
  k.box('trim', 3, 3.3, 0.7, 0, 0.1, 2.55);
  k.rounded('trim', 4.4, 0.26, 1.7, 0, 3.35, 3.5).box('cyan', 4.2, 0.05, 0.06, 0, 3.32, 4.35);
  new Face(k, 0, 4.35).sign('skylight', 4.1, 0, 3.63);
  for (const x of [-2, 2]) topiary(k, x, 3.9, 0, 0.85);
  return k;
}

/** Lotus Hospital: a round glass ward held in petals. */
function lotusHospital() {
  const k = new Kit();
  k.box('stone', 11.4, 0.24, 6.2, 0, 0, 0);
  k.rounded('wall', 11, 3.7, 5.6, 0, 0.1, 0).rounded('trim', 11.4, 0.3, 6, 0, 3.7, 0);
  const front = new Face(k, 0, 2.8);
  for (const x of [-3.5, 3.5]) front.glazing('lobby', x, 0.7, 2.8, 2.3, 3);
  k.rounded('trim', 4.4, 0.28, 1.8, 0, 3.3, 3.5).box('cyan', 4.2, 0.05, 0.06, 0, 3.27, 4.4);
  new Face(k, 0, 4.4).sign('lotus', 4, 0, 3.6);
  for (const x of [-1.95, 1.95]) k.cyl('trim', 0.11, 0.13, 3.3, x, 0, 4.2, 12);
  glassDrum(k, 2.2, 2.4, 5.4, 0, 4, 0);
  for (const y of [5.7, 7.5]) k.cyl('trim', 2.5, 2.55, 0.16, 0, y, 0, 40);
  k.cyl('trim', 2.65, 2.45, 0.4, 0, 9.3, 0, 40).dome('dome', 2.15, 0, 9.7, 0, 0.7);
  for (let i = 0; i < 10; i++) {
    const petal = new THREE.SphereGeometry(1, 18, 14);
    petal.scale(0.78, 2.7, 0.18);
    petal.rotateX(0.34);
    petal.translate(0, 5.9, 2.85);
    k.add(petal, i % 2 ? 'awningPink' : 'trim', 0, 0, 0, (i / 10) * Math.PI * 2 + Math.PI / 10);
  }
  for (const x of [-4.2, 4.2]) cross(new Face(k, 0, 0.6, x), 1.3, 0, 4.3, 0);
  k.rounded('hedge', 2.4, 0.4, 3.4, -4.2, 3.95, -0.8).rounded(
    'hedge',
    2.4,
    0.4,
    3.4,
    4.2,
    3.95,
    -0.8
  );
  k.cyl('cyan', 0.05, 0.05, 1.2, 0, 11.1, 0, 8);
  for (const x of [-2.9, 2.9]) topiary(k, x, 3.8, 0, 0.9);
  return k;
}

/** A building with its front doorway cut, ready for doors that open. */
const through = (id: PlaceId, make: () => Kit) => () => cutDoorway(make(), DOORWAYS[id]!);

export const MODELS: Partial<Record<PlaceId, () => Kit>> = {
  cafe: through('cafe', cafe),
  grocery: through('grocery', grocery),
  university: through('university', university),
  hospital: through('hospital', hospital),
  office: through('office', office),
  tower: through('tower', skylineTower),
  home1: through('home1', () =>
    home({
      wall: 'plasterPeach',
      tile: 'tileBlue',
      shutters: 'roofBlue',
      door: 'roofBlue',
      feature: 'bay',
      side: 1,
    })
  ),
  home2: through('home2', villa),
  home3: through('home3', () =>
    home({
      wall: 'plasterLilac',
      tile: 'tileViolet',
      shutters: 'roofViolet',
      door: 'door',
      feature: 'balcony',
      side: -1,
    })
  ),
  home4: through('home4', () =>
    home({
      wall: 'wall',
      tile: 'tileBlue',
      shutters: 'awningCyan',
      door: 'roofViolet',
      feature: 'dormers',
      side: 1,
    })
  ),
};

export const DEVELOPMENTS: Record<DecisionId, () => Kit> = {
  company: through('northstar', northstarLabs),
  university: through('skylight', skylightUniversity),
  hospital: through('lotus', lotusHospital),
};
