/**
 * Original procedural architecture. Builders describe a building as geometry
 * grouped by material; `buildStatic` merges a whole city into one mesh per
 * material, which keeps draw calls low however many buildings there are.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { material, type MaterialName } from './materials';

export class Kit {
  readonly parts = new Map<MaterialName, THREE.BufferGeometry[]>();

  add(geometry: THREE.BufferGeometry, name: MaterialName, x = 0, y = 0, z = 0, ry = 0) {
    let g = geometry;
    if (geometry.index) {
      g = geometry.toNonIndexed();
      geometry.dispose();
    }
    g.rotateY(ry);
    g.translate(x, y, z);
    const list = this.parts.get(name);
    if (list) list.push(g);
    else this.parts.set(name, [g]);
    return this;
  }

  /** Box standing on `y`. */
  box(
    name: MaterialName,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    ry = 0
  ) {
    return this.add(new THREE.BoxGeometry(w, h, d), name, x, y + h / 2, z, ry);
  }

  rounded(name: MaterialName, w: number, h: number, d: number, x: number, y: number, z: number) {
    const r = Math.min(0.18, w / 6, h / 6, d / 6);
    return this.add(new RoundedBoxGeometry(w, h, d, 2, r), name, x, y + h / 2, z);
  }

  cyl(
    name: MaterialName,
    rTop: number,
    rBottom: number,
    h: number,
    x: number,
    y: number,
    z: number,
    seg = 24
  ) {
    return this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg), name, x, y + h / 2, z);
  }

  sphere(name: MaterialName, r: number, x: number, y: number, z: number) {
    return this.add(new THREE.SphereGeometry(r, 10, 8), name, x, y, z);
  }

  dome(name: MaterialName, r: number, x: number, y: number, z: number, squash = 1) {
    const g = new THREE.SphereGeometry(r, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, squash, 1);
    return this.add(g, name, x, y, z);
  }

  /** Arched window or door facing +z (turned by `ry`). */
  arch(name: MaterialName, w: number, h: number, x: number, y: number, z: number, ry = 0) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h - w / 2);
    s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -0.05);
    return this.add(g, name, x, y, z, ry);
  }

  /** Windows on the front face and mirrored on the back. */
  windows(count: number, w: number, h: number, span: number, y: number, depth: number) {
    for (let i = 0; i < count; i++) {
      const x = count === 1 ? 0 : -span / 2 + (span * i) / (count - 1);
      this.arch('window', w, h, x, y, depth);
      this.arch('window', w, h, x, y, -depth, Math.PI);
    }
    return this;
  }

  /** Windows on the two side walls. */
  sides(count: number, w: number, h: number, span: number, y: number, halfWidth: number) {
    for (let i = 0; i < count; i++) {
      const z = count === 1 ? 0 : -span / 2 + (span * i) / (count - 1);
      this.arch('window', w, h, halfWidth, y, z, Math.PI / 2);
      this.arch('window', w, h, -halfWidth, y, z, -Math.PI / 2);
    }
    return this;
  }

  /** Windows around a round wall. */
  ring(count: number, w: number, h: number, radius: number, y: number, x = 0, z = 0) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.arch('window', w, h, x + Math.sin(a) * radius, y, z + Math.cos(a) * radius, a);
    }
    return this;
  }

  /** Thin vertical fins around a glass drum. */
  fins(count: number, radius: number, h: number, x: number, y: number, z: number) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.box('trim', 0.14, h, 0.22, x + Math.sin(a) * radius, y, z + Math.cos(a) * radius, a);
    }
    return this;
  }

  /** Moves everything in another kit into this one. */
  place(other: Kit, x: number, y: number, z: number, ry = 0, scale = 1) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
      new THREE.Vector3(scale, scale, scale)
    );
    for (const [name, list] of other.parts) {
      for (const g of list) {
        g.applyMatrix4(matrix);
        const own = this.parts.get(name);
        if (own) own.push(g);
        else this.parts.set(name, [g]);
      }
    }
    return this;
  }
}

/** Merges a kit into one shadowed mesh per material. */
/** One batch: everything in a kit made of the same material. */
export function buildBatch(name: MaterialName, list: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(list);
  list.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(geometry, material(name));
  mesh.castShadow = name !== 'water' && name !== 'road';
  mesh.receiveShadow = true;
  return mesh;
}

export function buildStatic(kit: Kit) {
  const group = new THREE.Group();
  for (const [name, list] of kit.parts) group.add(buildBatch(name, list));
  return group;
}

const curvedRoof = (kit: Kit, name: MaterialName, w: number, h: number, d: number, y: number) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.quadraticCurveTo(-w / 5, h * 0.25, 0, h);
  s.quadraticCurveTo(w / 5, h * 0.25, w / 2, 0);
  s.closePath();
  kit.add(
    new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }),
    name,
    0,
    y,
    -d / 2
  );
};

const awning = (kit: Kit, stripe: MaterialName, y: number, z: number, width: number) => {
  const w = width / 8;
  for (let i = 0; i < 8; i++) {
    const g = new THREE.BoxGeometry(w, 0.16, 1.4);
    g.rotateX(0.35);
    kit.add(g, i % 2 ? stripe : 'trim', -width / 2 + w * (i + 0.5), y, z + 0.6);
  }
};

function house(roof: MaterialName) {
  const k = new Kit();
  k.rounded('wall', 6, 4.2, 4.6, 0, 0, 0).box('trim', 6.4, 0.3, 5, 0, 4.1, 0);
  curvedRoof(k, roof, 7, 3, 5.2, 4.35);
  k.windows(2, 0.9, 1.4, 3.8, 1.8, 2.3).sides(2, 0.8, 1.3, 2.2, 1.8, 3);
  k.arch('door', 1.3, 2.3, 0, 0, 2.3);
  k.box('wallShade', 0.7, 2, 0.7, 2, 5, -0.6);
  return k;
}

export const BUILDINGS = {
  house: () => house('roofBlue'),
  houseViolet: () => house('roofViolet'),
  villa() {
    const k = new Kit();
    k.rounded('wall', 7, 3.4, 4.4, 0, 0, 0).box('trim', 7.4, 0.3, 4.8, 0, 3.3, 0);
    k.rounded('wall', 4, 2.4, 3.4, -1, 3.5, 0).box('trim', 4.4, 0.3, 3.8, -1, 5.8, 0);
    k.cyl('wall', 1.3, 1.3, 4.6, 2.6, 0, 1, 18).dome('roofBlue', 1.4, 2.6, 4.6, 1, 0.8);
    k.windows(4, 0.6, 1.4, 5, 0.8, 2.2)
      .sides(2, 0.6, 1.3, 2, 0.8, 3.5)
      .ring(8, 0.4, 0.9, 1.32, 2.6, 2.6, 1);
    k.box('banner', 0.9, 2.4, 0.12, -3, 0.6, 2.25);
    return k;
  },
  coffee() {
    const k = new Kit();
    k.rounded('wall', 7, 5.6, 4.6, 0, 0, 0).box('trim', 7.4, 0.35, 5, 0, 5.5, 0);
    k.windows(3, 1, 1.5, 4.4, 3.6, 2.3).sides(2, 0.9, 1.5, 2.2, 3.4, 3.5);
    k.box('window', 3, 1.7, 0.12, -1.4, 0.2, 2.3).arch('door', 1.4, 2.4, 2, 0, 2.3);
    awning(k, 'awningPink', 2.8, 2.3, 7);
    for (const x of [-2.4, 2.4]) {
      k.cyl('trim', 0.8, 0.8, 0.12, x, 1, 4.2, 14).cyl('rail', 0.08, 0.08, 1, x, 0, 4.2, 6);
      k.cyl('awningCyan', 0.05, 1.1, 0.6, x, 2.4, 4.2, 10).cyl(
        'rail',
        0.05,
        0.05,
        1.4,
        x,
        1.1,
        4.2,
        6
      );
    }
    return k;
  },
  grocery() {
    const k = new Kit();
    k.rounded('wall', 7.6, 5, 4.8, 0, 0, 0).box('trim', 8, 0.35, 5.2, 0, 4.9, 0);
    k.box('window', 6, 1.8, 0.12, 0, 0.2, 2.4).windows(3, 0.9, 1.3, 4.6, 3.4, 2.4);
    awning(k, 'awningCyan', 2.7, 2.4, 7.6);
    const produce: MaterialName[] = ['awningPink', 'cyan', 'garden'];
    [-2.2, 0, 2.2].forEach((x, i) => {
      k.box('wood', 1.6, 0.8, 1, x, 0, 3.4);
      for (const dx of [-0.45, 0, 0.45]) k.sphere(produce[i], 0.26, x + dx, 0.95, 3.4);
    });
    return k;
  },
  company() {
    const k = new Kit();
    k.rounded('wall', 11, 1.4, 6, 0, 0, 0);
    k.cyl('glass', 3.2, 3.5, 11, -1.6, 1.4, 0, 32).dome('glass', 3.2, -1.6, 12.4, 0, 0.6);
    for (let y = 4.6; y < 12; y += 3.4) k.cyl('trim', 3.5, 3.5, 0.16, -1.6, y, 0, 32);
    k.fins(18, 3.38, 11, -1.6, 1.4, 0).cyl('trim', 3.55, 3.55, 0.3, -1.6, 12.2, 0, 32);
    k.box('cyan', 3, 0.14, 1.6, -1.6, 2.6, 3.6);
    k.rounded('glass', 3.4, 7, 4, 3.4, 1.4, 0).box('cyan', 3.6, 0.3, 4.2, 3.4, 8.4, 0);
    for (let y = 3; y < 8; y += 1.6) k.box('trim', 3.5, 0.14, 4.1, 3.4, y, 0);
    k.cyl('cyan', 0.08, 0.08, 2.6, -1.6, 14.3, 0, 8).windows(5, 0.9, 1.1, 8.4, 0.1, 3);
    return k;
  },
  office() {
    const k = new Kit();
    k.cyl('wall', 3.6, 3.6, 0.6, 0, 0, 0, 28);
    k.cyl('glass', 3.3, 3.3, 9, 0, 0, 0, 28).dome('glass', 3.3, 0, 9, 0, 0.55);
    for (const y of [2.9, 6, 8.9]) k.cyl('trim', 3.5, 3.5, 0.26, 0, y, 0, 28);
    k.fins(16, 3.36, 8.4, 0, 0.6, 0).cyl('cyan', 0.06, 0.06, 1.8, 0, 10.7, 0, 8);
    k.ring(12, 0.6, 0.9, 3.34, 3.8)
      .ring(12, 0.6, 0.9, 3.34, 6.9)
      .arch('door', 1.8, 2.4, 0, 0, 3.62);
    return k;
  },
  university() {
    const k = new Kit();
    k.box('stone', 12.4, 0.5, 6.8, 0, 0, 0);
    k.rounded('wall', 11.4, 4.6, 5, 0, 0.5, -0.4).box('trim', 11.8, 0.35, 5.4, 0, 5, -0.4);
    for (let i = 0; i < 6; i++) k.cyl('trim', 0.3, 0.34, 3.9, -3.25 + i * 1.3, 0.5, 2.7, 12);
    k.box('trim', 7.6, 0.45, 1.6, 0, 4.4, 2.6);
    const s = new THREE.Shape();
    s.moveTo(-3.8, 0);
    s.lineTo(3.8, 0);
    s.lineTo(0, 1.8);
    s.closePath();
    k.add(new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: false }), 'trim', 0, 4.85, 1.9);
    k.cyl('wall', 2.3, 2.3, 2.4, 0, 5.3, -0.6).ring(10, 0.55, 1.3, 2.32, 5.8, 0, -0.6);
    k.dome('dome', 2.5, 0, 7.7, -0.6, 1.1)
      .cyl('trim', 0.08, 0.12, 1.8, 0, 10.3, -0.6, 8)
      .sphere('cyan', 0.28, 0, 12.2, -0.6);
    for (const x of [-4.7, 4.7]) k.arch('window', 1.1, 2.4, x, 1.4, 2.1);
    for (const x of [-4.2, -2.1, 0, 2.1, 4.2]) k.arch('window', 1, 2.2, x, 1.6, -2.9, Math.PI);
    k.sides(2, 0.9, 2, 2.4, 1.6, 5.7).arch('door', 1.8, 2.8, 0, 0.5, 2.1);
    return k;
  },
  hospital() {
    const k = new Kit();
    k.rounded('wall', 11, 6.4, 5.4, 0, 0, 0).box('trim', 11.4, 0.35, 5.8, 0, 6.3, 0);
    k.rounded('wall', 5, 3, 4, 0, 6.6, 0).dome('dome', 2.2, 0, 9.6, 0, 0.9);
    for (const [z, face] of [
      [2.05, 1],
      [-2.05, -1],
    ]) {
      k.box('awningPink', 0.55, 1.9, 0.14, 0, 7.15, z).box(
        'awningPink',
        1.9,
        0.55,
        0.14,
        0,
        7.82,
        z + face * 0.01
      );
    }
    for (const x of [-4.3, -2.6, 2.6, 4.3]) {
      for (const y of [1, 3.8])
        k.arch('window', 0.9, 1.5, x, y, 2.7).arch('window', 0.9, 1.5, x, y, -2.7, Math.PI);
    }
    k.sides(3, 0.9, 1.5, 3.4, 3.8, 5.5)
      .arch('door', 2.2, 3, 0, 0, 2.7)
      .box('trim', 3.6, 0.3, 1.4, 0, 3.2, 3.2);
    return k;
  },
  /** White round tower with window rings. */
  tower() {
    const k = new Kit();
    k.cyl('wall', 1.7, 2, 9, 0, 0, 0).cyl('trim', 2.15, 2.15, 0.35, 0, 9, 0);
    k.cyl('wallShade', 1.35, 1.35, 2, 0, 9.3, 0).cyl('trim', 1.7, 1.7, 0.25, 0, 11.3, 0);
    k.dome('roofBlue', 1.55, 0, 11.5, 0, 1.15).cyl('trim', 0.05, 0.08, 1.4, 0, 13.2, 0, 8);
    k.ring(9, 0.5, 1.1, 1.93, 1.4)
      .ring(9, 0.5, 1.1, 1.82, 4.2)
      .ring(9, 0.45, 1, 1.72, 6.8)
      .ring(8, 0.4, 0.9, 1.37, 9.8);
    return k;
  },
  pavilion() {
    const k = new Kit();
    k.rounded('wall', 9, 3.2, 4, 0, 0, 0).box('trim', 9.6, 0.35, 4.6, 0, 3.1, 0);
    k.windows(5, 1.1, 2.4, 6.8, 0.2, 2);
    k.cyl('wall', 1.6, 1.6, 1.6, 0, 3.4, 0, 18).dome('dome', 1.75, 0, 5, 0, 0.7);
    return k;
  },
  /** The central glass tower. */
  spire() {
    const k = new Kit();
    k.cyl('wall', 3.4, 3.9, 3, 0, 0, 0).ring(16, 0.6, 1.6, 3.65, 0.7);
    k.cyl('glass', 1.55, 2.4, 19, 0, 3, 0, 14);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      k.cyl('trim', 0.12, 0.3, 20, Math.sin(a) * 2.15, 3, Math.cos(a) * 2.15, 8);
    }
    for (const y of [8, 13, 18]) k.cyl('trim', 2.4 - y * 0.035, 2.4 - y * 0.035, 0.3, 0, y, 0, 24);
    k.cyl('cyan', 2.5, 2.5, 0.18, 0, 21.7, 0, 32);
    k.cyl('trim', 2.1, 2.1, 0.5, 0, 22, 0).cyl('glass', 0.8, 1.35, 3.6, 0, 22.5, 0, 14);
    k.cyl('glass', 0, 0.8, 3.2, 0, 26.1, 0, 14).cyl('cyan', 0.04, 0.09, 2.6, 0, 29.2, 0, 8);
    return k;
  },
  /** Colonnade carrying the glass observatory dome. */
  observatory() {
    const k = new Kit();
    k.cyl('wall', 4.2, 4.4, 3, 0, 0, 0)
      .ring(16, 0.7, 1.9, 4.34, 0.5)
      .cyl('trim', 4.8, 4.8, 0.45, 0, 3, 0);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      k.cyl('trim', 0.22, 0.26, 3, Math.sin(a) * 3.6, 3.45, Math.cos(a) * 3.6, 8);
    }
    k.cyl('wallShade', 2.4, 2.4, 3, 0, 3.45, 0).cyl('trim', 4.3, 4, 0.55, 0, 6.45, 0, 32);
    k.dome('dome', 3.5, 0, 7, 0, 1.05);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.TorusGeometry(3.52, 0.07, 5, 24, Math.PI);
      rib.scale(1, 1.05, 1);
      k.add(rib, 'trim', 0, 7, 0, (i / 6) * Math.PI);
    }
    k.cyl('trim', 0.1, 0.25, 2, 0, 10.6, 0, 8).sphere('cyan', 0.28, 0, 12.8, 0);
    return k;
  },
};

export type BuildingType = keyof typeof BUILDINGS;
