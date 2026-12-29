/** The island, its gardens, water, mountains and the elevated railway. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS, Kit, buildStatic } from './architecture';
import { material } from './materials';
import {
  ISLAND_RADIUS,
  PLACES,
  PLAZA_HEIGHT,
  PLAZA_RADIUS,
  RAIL_HEIGHT,
  RAIL_RADIUS,
  ROAD_RADIUS,
  SCENERY,
  polar,
} from './layout';

/** Stable pseudo-random numbers, so the city is the same on every visit. */
export function random(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export const WATERFALL_ANGLES = [-40, 63, 162];

export function ring(inner: number, outer: number, y: number) {
  const g = new THREE.RingGeometry(inner, outer, 120, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

export function rock() {
  const rnd = random(9);
  const g = new THREE.CylinderGeometry(1, 0.12, 1, 56, 8, true);
  const p = g.attributes.position;
  const noise = new Map<string, [number, number]>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    const h = p.getY(i) + 0.5; // 0 at the tip, 1 under the city
    let n = noise.get(key);
    if (!n) noise.set(key, (n = [0.74 + rnd() * 0.4, (rnd() - 0.5) * 0.14]));
    const [push, drop] = h > 0.98 ? [1, 0] : n;
    p.setXYZ(
      i,
      p.getX(i) * ISLAND_RADIUS * push,
      -1.4 + (p.getY(i) - 0.5 + drop) * 30,
      p.getZ(i) * ISLAND_RADIUS * push
    );
  }
  g.computeVertexNormals();
  return g;
}

/** Every static surface and building, merged by material. */
export function buildCity() {
  const kit = new Kit();

  kit.cyl('grass', ISLAND_RADIUS, ISLAND_RADIUS - 0.6, 1.4, 0, -1.4, 0, 96);
  kit.add(rock(), 'rock');
  kit.cyl('stone', PLAZA_RADIUS, PLAZA_RADIUS + 0.5, PLAZA_HEIGHT, 0, 0, 0, 72);
  kit.add(ring(0, PLAZA_RADIUS - 0.5, PLAZA_HEIGHT + 0.03), 'garden');
  kit.add(ring(12.8, 14.6, PLAZA_HEIGHT + 0.06), 'walk');
  kit.add(ring(3.9, 6, PLAZA_HEIGHT + 0.07), 'walk');

  kit.add(ring(ROAD_RADIUS - 3.6, ROAD_RADIUS - 2, 0.14), 'walk');
  kit.add(ring(ROAD_RADIUS - 2, ROAD_RADIUS + 2, 0.08), 'road');
  kit.add(ring(ROAD_RADIUS + 2, ROAD_RADIUS + 3.6, 0.14), 'walk');
  for (let a = 0; a < 360; a += 8) {
    const [x, z] = polar(a, ROAD_RADIUS);
    kit.box('trim', 1.5, 0.03, 0.18, x, 0.09, z, (a * Math.PI) / 180);
  }
  // Paths from the plaza, and short walks to each front door.
  for (const a of [0, 90, 180, 270]) {
    const [x, z] = polar(a, (PLAZA_RADIUS + ROAD_RADIUS - 3.6) / 2);
    kit.box('walk', 2.4, 0.12, ROAD_RADIUS - 3.6 - PLAZA_RADIUS + 1, x, 0, z, (a * Math.PI) / 180);
    // Steps up to the plaza.
    for (let i = 0; i < 4; i++) {
      const [sx, sz] = polar(a, PLAZA_RADIUS + 1.5 - i * 0.35);
      kit.box('stone', 3.2, 0.4 * (i + 1), 0.4, sx, 0, sz, (a * Math.PI) / 180);
    }
  }

  for (const angle of WATERFALL_ANGLES) {
    const ry = (angle * Math.PI) / 180;
    const [x, z] = polar(angle, ISLAND_RADIUS - 4.4);
    kit.box('water', 3, 0.1, 9, x, 0, z, ry);
    const [px, pz] = polar(angle, ISLAND_RADIUS - 9);
    kit
      .cyl('water', 3, 3, 0.12, px, 0, pz, 28)
      .add(ring(3, 3.5, 0.16).translate(px, 0, pz), 'stone');
  }

  for (const b of [...PLACES.flatMap((p) => p.buildings), ...SCENERY]) {
    kit.place(BUILDINGS[b.type](), b.x, b.y, b.z, b.ry, b.scale);
  }
  return buildStatic(kit);
}

export type Spot = { x: number; y: number; z: number; s: number };
const dummy = new THREE.Object3D();

export function instanced(
  geometry: THREE.BufferGeometry,
  mat: THREE.Material,
  spots: Spot[],
  colors?: string[]
) {
  const mesh = new THREE.InstancedMesh(geometry, mat, spots.length);
  const color = new THREE.Color();
  spots.forEach(({ x, y, z, s }, i) => {
    dummy.position.set(x, y, z);
    dummy.scale.setScalar(s);
    dummy.rotation.set(0, i * 2.4, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (colors) mesh.setColorAt(i, color.set(colors[(i * 7) % colors.length]));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Trees, flower beds and street lamps. Returns the lamp material so it can light up at night. */
export function buildGardens() {
  const rnd = random(1201);
  const cypress: Spot[] = [];
  const blossom: Spot[] = [];
  const flowers: Spot[] = [];
  const buildings = [...PLACES.flatMap((p) => p.buildings), ...SCENERY];
  const clear = (x: number, z: number, gap: number) =>
    buildings.every((b) => Math.hypot(b.x - x, b.z - z) > gap);
  const nearWater = (angle: number) =>
    WATERFALL_ANGLES.some((w) => Math.abs(((angle - w + 540) % 360) - 180) < 9);

  const band = (count: number, from: number, to: number, y: number, gap: number) => {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * 360 + rnd() * 7;
      const [x, z] = polar(angle, from + rnd() * (to - from));
      const s = 0.6 + rnd() * 0.55;
      const offPath = Math.abs(((angle + 45) % 90) - 45) > 6;
      if (!offPath || !clear(x, z, gap) || nearWater(angle)) continue;
      (rnd() > 0.55 ? cypress : blossom).push({ x, y, z, s });
    }
  };
  band(46, 15.9, 17.6, 0, 5); // between plaza and road
  band(70, 26.4, 27.6, 0, 5.2); // behind the buildings
  band(120, 34.5, 39, 0, 7.2); // outer gardens, in the gaps
  band(20, 8, 11.8, PLAZA_HEIGHT, 4.6);
  for (let i = 0; i < 420; i++) {
    const onPlaza = i % 3 === 0;
    const [x, z] = polar(rnd() * 360, onPlaza ? 6.4 + rnd() * 6 : 15.8 + rnd() * 2.2);
    if (clear(x, z, 4.2))
      flowers.push({ x, y: (onPlaza ? PLAZA_HEIGHT : 0) + 0.18, z, s: 0.6 + rnd() * 0.8 });
  }

  const group = new THREE.Group();
  const leaf = new THREE.MeshStandardMaterial({ roughness: 1 });
  const cone = new THREE.ConeGeometry(0.75, 4.2, 9);
  cone.translate(0, 2.4, 0);
  group.add(instanced(cone, leaf, cypress, ['#2f7078', '#27636f', '#3b7f79']));

  const puffs = [
    [0, 2.1, 0, 1],
    [-0.7, 1.6, 0.2, 0.75],
    [0.7, 1.7, -0.1, 0.8],
    [0.1, 1.5, 0.6, 0.7],
  ].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z));
  group.add(
    instanced(mergeGeometries(puffs), leaf, blossom, ['#d96fe0', '#9b5cf0', '#ef8fc8', '#7f8cf0'])
  );
  puffs.forEach((g) => g.dispose());
  const trunk = new THREE.CylinderGeometry(0.14, 0.2, 1.4, 6).translate(0, 0.7, 0);
  group.add(instanced(trunk, material('wood'), blossom));
  group.add(
    instanced(new THREE.IcosahedronGeometry(0.26, 0), leaf, flowers, [
      '#ff96d5',
      '#00e5ff',
      '#ffffff',
      '#b49aff',
    ])
  );

  const posts: Spot[] = [];
  for (let a = 5; a < 360; a += 15) {
    const [x, z] = polar(a, ROAD_RADIUS + 3.3);
    posts.push({ x, y: 0, z, s: 1 });
  }
  const lamp = new THREE.MeshStandardMaterial({ color: '#dffaff', emissive: '#7feeff' });
  group.add(
    instanced(
      new THREE.CylinderGeometry(0.07, 0.1, 2.6, 6).translate(0, 1.3, 0),
      material('rail'),
      posts
    )
  );
  group.add(instanced(new THREE.SphereGeometry(0.24, 10, 8).translate(0, 2.75, 0), lamp, posts));
  return { group, lamp };
}

/** Distant craggy ranges, with vertex colours fading from violet to pale tips. */
export function buildMountains() {
  const rnd = random(88);
  const low = new THREE.Color('#564797');
  const high = new THREE.Color('#e6dcff');
  const color = new THREE.Color();
  const peaks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 46; i++) {
    const height = 34 + rnd() * 44;
    const g = new THREE.ConeGeometry(34 + rnd() * 30, height, 11, 7).toNonIndexed();
    const p = g.attributes.position;
    const colors = new Float32Array(p.count * 3);
    // Vertices that share a position must move together, or the faces split apart.
    const offsets = new Map<string, [number, number, number]>();
    for (let v = 0; v < p.count; v++) {
      const key = `${p.getX(v).toFixed(2)},${p.getY(v).toFixed(2)},${p.getZ(v).toFixed(2)}`;
      let o = offsets.get(key);
      if (!o)
        offsets.set(
          key,
          (o = [0.68 + rnd() * 0.66, (rnd() - 0.5) * height * 0.13, 0.68 + rnd() * 0.66])
        );
      const h = p.getY(v) / height + 0.5;
      color
        .copy(low)
        .lerp(high, Math.max(0, (h - 0.45) / 0.55))
        .toArray(colors, v * 3);
      p.setXYZ(
        v,
        p.getX(v) * o[0],
        p.getY(v) + (h > 0.02 && h < 0.98 ? o[1] : 0),
        p.getZ(v) * o[2]
      );
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const [x, z] = polar((i / 46) * 360 + rnd() * 7, 250 + rnd() * 90);
    g.translate(x, -105 + height / 2, z);
    g.computeVertexNormals();
    peaks.push(g);
  }
  const mesh = new THREE.Mesh(
    mergeGeometries(peaks),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
  );
  peaks.forEach((g) => g.dispose());
  return mesh;
}

function streakTexture() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const g = c.getContext('2d')!;
  const rnd = random(5);
  g.fillStyle = 'rgba(160,226,255,0.6)';
  g.fillRect(0, 0, 32, 128);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
    g.fillRect(rnd() * 30, rnd() * 128, 1 + rnd() * 2, 8 + rnd() * 26);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildWaterfalls(angles: ReadonlyArray<number> = WATERFALL_ANGLES) {
  const group = new THREE.Group();
  const texture = streakTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const angle of angles) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 24), mat);
    const [x, z] = polar(angle, ISLAND_RADIUS + 0.2);
    mesh.position.set(x, -12, z);
    mesh.rotation.y = (angle * Math.PI) / 180;
    group.add(mesh);
  }
  return { group, texture, material: mat };
}

const railPoint = (t: number) => {
  const a = t * Math.PI * 2;
  return new THREE.Vector3(Math.sin(a) * RAIL_RADIUS, RAIL_HEIGHT, Math.cos(a) * RAIL_RADIUS);
};

/** A circular elevated line: deck, two rails and instanced pillars. */
export function buildRailway() {
  const group = new THREE.Group();
  const kit = new Kit();
  const segments = 120;
  for (let i = 0; i < segments; i++) {
    const p = railPoint(i / segments);
    const q = railPoint((i + 1) / segments);
    const mid = p.clone().lerp(q, 0.5);
    kit.box(
      'deck',
      p.distanceTo(q) * 1.04,
      0.45,
      2.1,
      mid.x,
      RAIL_HEIGHT - 0.45,
      mid.z,
      ((i + 0.5) / segments) * Math.PI * 2
    );
  }
  for (const offset of [-0.7, 0.7]) {
    const rail = new THREE.TorusGeometry(RAIL_RADIUS + offset, 0.07, 5, 240);
    rail.rotateX(Math.PI / 2);
    kit.add(rail, 'rail', 0, RAIL_HEIGHT + 0.06, 0);
  }
  group.add(buildStatic(kit));
  const pillars: Spot[] = [];
  for (let i = 0; i < 36; i++) {
    const p = railPoint((i + 0.5) / 36);
    pillars.push({ x: p.x, y: 0, z: p.z, s: 1 });
  }
  const h = RAIL_HEIGHT - 0.45;
  group.add(
    instanced(
      new THREE.CylinderGeometry(0.28, 0.45, h, 8).translate(0, h / 2, 0),
      material('deck'),
      pillars
    )
  );
  return group;
}

/** A four-car maglev. `update(distance)` places each car along the loop. */
export function buildTrain(cars = 5) {
  const group = new THREE.Group();
  const units = Array.from({ length: cars }, (_, i) => {
    const kit = new Kit();
    const end = i === 0 ? -1 : i === cars - 1 ? 1 : 0;
    kit.rounded('trim', 3.7, 1.35, 1.35, 0, 0.18, 0);
    kit.box('window', 3.1, 0.42, 1.4, 0, 0.9, 0).box('banner', 3.65, 0.2, 1.39, 0, 0.45, 0);
    kit.box('cyan', 3.5, 0.08, 1.2, 0, 0.12, 0);
    if (end) {
      // Head car leads towards +x, tail car mirrors it.
      const nose = new THREE.SphereGeometry(0.66, 16, 12);
      nose.scale(1.8, 0.98, 1);
      kit.add(nose, 'trim', -end * 1.7, 0.85, 0).sphere('cyan', 0.15, -end * 2.9, 0.78, 0);
    }
    const unit = buildStatic(kit);
    group.add(unit);
    return unit;
  });
  const circumference = Math.PI * 2 * RAIL_RADIUS;
  return {
    group,
    update(distance: number) {
      units.forEach((unit, i) => {
        const t = ((((distance - i * 3.9) / circumference) % 1) + 1) % 1;
        unit.position.copy(railPoint(t)).y += 0.1;
        unit.rotation.y = t * Math.PI * 2;
      });
    },
  };
}

/** Releases geometry and any textures or materials owned by `object`. */
export function disposeObject(object: THREE.Object3D) {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    for (const m of ([] as THREE.Material[]).concat(mesh.material ?? [])) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
}
