/**
 * The neighbourhood every landing page scene is made of: the prototype city's
 * buildings plus streets, gardens, lamps and a hazy skyline. One builder, so
 * the showcase and every preview are visibly the same place.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS, Kit, buildStatic, type BuildingType } from '../city3d/architecture';
import { setGlow } from '../city3d/materials';
import type { Light } from '../components/art/CityWorld';
import type { DecisionId } from '../data/decisions';
import { contactShadow } from './characters';

export type Variant = 'street' | 'lot';

export const LIGHTS: Record<
  Light,
  {
    fog: string;
    sky: string;
    ground: string;
    sun: string;
    sunPower: number;
    fill: number;
    sunAt: [number, number, number];
    glow: number;
  }
> = {
  day: {
    fog: '#dfd6ff',
    sky: '#e6e2ff',
    ground: '#9a78b8',
    sun: '#fff0de',
    sunPower: 2.1,
    fill: 1.25,
    sunAt: [-26, 38, 30],
    glow: 0.05,
  },
  afternoon: {
    fog: '#ffd9c4',
    sky: '#ffe1d6',
    ground: '#9c6aa6',
    sun: '#ffc08a',
    sunPower: 2.4,
    fill: 1.1,
    sunAt: [-42, 24, 24],
    glow: 0.2,
  },
  dusk: {
    fog: '#d98fd0',
    sky: '#c7a9ff',
    ground: '#4f3a86',
    sun: '#ff9ec8',
    sunPower: 1.7,
    fill: 0.85,
    sunAt: [-46, 14, 20],
    glow: 0.65,
  },
  night: {
    fog: '#27286e',
    sky: '#7f8ce0',
    ground: '#1d1748',
    sun: '#a9bcff',
    sunPower: 0.8,
    fill: 0.62,
    sunAt: [24, 40, 22],
    glow: 1,
  },
};

const DEVELOPMENT: Record<DecisionId, { type: BuildingType; scale: number }> = {
  company: { type: 'company', scale: 0.86 },
  university: { type: 'university', scale: 0.92 },
  hospital: { type: 'hospital', scale: 0.96 },
};

/** [building, x, scale] along the street's building line. */
const ROW: Record<Variant, ReadonlyArray<readonly [BuildingType, number, number]>> = {
  lot: [
    ['house', -20.5, 0.9],
    ['grocery', -11.6, 0.94],
    ['coffee', 11.6, 0.94],
    ['houseViolet', 20.5, 0.9],
  ],
  street: [
    ['house', -29, 0.82],
    ['coffee', -21.5, 0.82],
    ['hospital', -11.5, 0.8],
    ['university', 1.5, 0.82],
    ['grocery', 13.5, 0.82],
    ['office', 22.5, 0.86],
    ['houseViolet', 30, 0.82],
  ],
};

/** Where people walk and vehicles drive (world z). */
export const PAVEMENT_Z = { back: 5, front: 12.4 };
export const LANE_Z = { back: 7.6, front: 9.8 };

const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

function tinted(g: THREE.BufferGeometry, color: string) {
  const out = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color);
  const colors = new Float32Array(out.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.deleteAttribute('uv');
  return out;
}

/** Repeatable scatter. */
const noise = (i: number) => {
  const s = Math.sin(i * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Layered cypresses, blossom crowns, shrubs and flowers, merged into one mesh. */
function planting(variant: Variant) {
  const parts: THREE.BufferGeometry[] = [];
  const puff = (r: number, x: number, y: number, z: number, color: string) =>
    parts.push(tinted(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), color));
  const trunk = (x: number, z: number, h: number) =>
    parts.push(
      tinted(new THREE.CylinderGeometry(0.14, 0.22, h, 7).translate(x, h / 2, z), '#7a5260')
    );
  const cypress = (x: number, z: number, s: number) => {
    trunk(x, z, 0.8);
    for (let i = 0; i < 4; i++)
      parts.push(
        tinted(
          new THREE.ConeGeometry((0.95 - i * 0.14) * s, 2.1 * s, 10).translate(
            x,
            (1.3 + i * 0.95) * s,
            z
          ),
          ['#245e6c', '#2b6b74', '#33797b', '#3e8a82'][i]
        )
      );
  };
  const blossom = (x: number, z: number, s: number, colors: string[]) => {
    trunk(x, z, 1.9 * s);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 26) * 1.35 * s;
      puff(
        (0.42 + noise(i + x) * 0.3) * s,
        x + Math.cos(a) * r,
        (2.6 + (1 - i / 26) * 0.9 + noise(i * 3 + x) * 0.35) * s,
        z + Math.sin(a) * r * 0.7,
        colors[i % colors.length]
      );
    }
  };
  const between =
    variant === 'lot'
      ? [-25, -16, -7.6, 7.6, 16, 25]
      : [-34, -25.5, -16.8, -4.8, 8, 18.5, 26.5, 34];
  between.forEach((x, i) => {
    if (i % 2)
      blossom(
        x,
        0.6,
        0.95,
        i % 4 === 1 ? ['#e27ad8', '#f29bd4', '#c563e6'] : ['#9a63f0', '#b98cff', '#7f6ee8']
      );
    else cypress(x, -0.4, 1 + noise(i) * 0.25);
    cypress(x + 1.6, -5 - noise(i + 7) * 3, 1.15);
  });
  // Front verge: low shrubs and flower clumps.
  for (let i = 0; i < 90; i++) {
    const x = -36 + i * 0.82 + noise(i) * 0.5;
    puff(
      0.22 + noise(i + 3) * 0.24,
      x,
      0.18,
      14.6 + noise(i + 9) * 1.3,
      i % 5 === 0 ? '#ff96d5' : i % 7 === 0 ? '#b49aff' : '#4f8f78'
    );
  }
  // Trees in front only at the ends, where they frame the street and hide nobody.
  for (const x of [-31, -27, 27, 31]) blossom(x, 16.4, 0.62, ['#d96fe0', '#9b5cf0', '#ef8fc8']);
  const mesh = new THREE.Mesh(mergeGeometries(parts), leaf);
  parts.forEach((g) => g.dispose());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Ground, road, pavements, lamps, benches, the empty plot and the far skyline. */
function streets(variant: Variant, plot: boolean) {
  const kit = new Kit();
  kit.box('grass', 130, 0.4, 70, 0, -0.45, -10);
  kit.box('walk', 90, 0.16, 2.8, 0, -0.05, 4.8);
  kit.box('road', 90, 0.08, 5, 0, -0.03, 8.7);
  kit.box('walk', 90, 0.16, 2.4, 0, -0.05, 12.4);
  for (const z of [6.2, 11.2]) kit.box('trim', 90, 0.22, 0.18, 0, -0.05, z);
  for (let x = -40; x <= 40; x += 3.4) kit.box('trim', 1.7, 0.02, 0.16, x, 0.055, 8.7);
  for (let x = -36; x <= 36; x += 9) {
    kit.cyl('rail', 0.07, 0.12, 3.6, x, 0, 3.7, 8).cyl('rail', 0.2, 0.2, 0.12, x, 3.6, 3.7, 10);
    kit.sphere('cyan', 0.26, x, 3.95, 3.7);
  }
  for (const x of [-16.5, 16.5]) {
    kit.box('wood', 2.2, 0.18, 0.6, x, 0.55, 3.5).box('wood', 2.2, 0.7, 0.12, x, 0.8, 3.2);
    for (const dx of [-0.9, 0.9]) kit.box('rail', 0.12, 0.55, 0.5, x + dx, 0, 3.45);
  }
  if (variant === 'lot') {
    kit.box('stone', 12.6, 0.12, 6.6, 0, -0.02, 0);
    if (plot) {
      for (let x = -6; x <= 6; x += 0.8) kit.box('trim', 0.14, 1, 0.14, x, 0.1, 3.1);
      kit.box('trim', 12.2, 0.14, 0.1, 0, 0.85, 3.1);
      kit.box('wood', 0.18, 1.8, 0.18, 0, 0.1, 1).box('banner', 3.2, 1.1, 0.14, 0, 1.6, 1);
    }
  }
  // Distant district, washed out by the fog.
  for (let i = 0; i < 16; i++) {
    const x = -46 + i * 6.2 + noise(i + 20) * 2;
    const type: BuildingType = (['tower', 'villa', 'pavilion', 'tower'] as const)[i % 4];
    kit.place(BUILDINGS[type](), x, 0, -24 - noise(i + 40) * 9, 0, 0.62 + noise(i + 60) * 0.3);
  }
  const group = buildStatic(kit);
  const hill = new THREE.MeshStandardMaterial({ color: '#6f63ad', roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const h = 6 + noise(i + 80) * 5;
    const m = new THREE.Mesh(new THREE.SphereGeometry(13, 24, 12), hill);
    m.scale.set(1, h / 13, 0.6);
    m.position.set(-52 + i * 13, -2, -52 - (i % 3) * 6);
    group.add(m);
  }
  return group;
}

export function lightNeighbourhood(scene: THREE.Scene, light: Light) {
  const l = LIGHTS[light];
  scene.fog = new THREE.Fog(l.fog, 66, 132);
  scene.environmentIntensity = light === 'night' ? 0.12 : 0.25;
  scene.add(new THREE.HemisphereLight(l.sky, l.ground, l.fill));
  const sun = new THREE.DirectionalLight(l.sun, l.sunPower);
  sun.position.set(...l.sunAt);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -42,
    right: 42,
    top: 30,
    bottom: -26,
    near: 1,
    far: 130,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  setGlow(l.glow);
}

/** The buildings, streets and gardens, without any new development. */
export function buildNeighbourhood(variant: Variant, plot = false) {
  const group = new THREE.Group();
  const kit = new Kit();
  for (const [type, x, scale] of ROW[variant]) kit.place(BUILDINGS[type](), x, 0, -0.5, 0, scale);
  group.add(buildStatic(kit), streets(variant, plot), planting(variant));
  return group;
}

const ghost = new THREE.MeshStandardMaterial({
  color: '#cfe9ff',
  emissive: '#3f9fd8',
  emissiveIntensity: 0.5,
  transparent: true,
  opacity: 0.38,
  depthWrite: false,
});

export function buildDevelopment(id: DecisionId, asGhost = false) {
  const { type, scale } = DEVELOPMENT[id];
  const kit = new Kit();
  kit.place(BUILDINGS[type](), 0, 0, -0.6, 0, scale);
  const group = buildStatic(kit);
  if (asGhost)
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.material = ghost;
    });
  else group.add(contactShadow(16, 9, 0.35));
  return group;
}

/** The fixed viewpoint of every still. Frames are 2:1 and cropped by CSS. */
export function stillCamera(variant: Variant) {
  const camera = new THREE.PerspectiveCamera(24, 2, 1, 300);
  const d = variant === 'lot' ? 62 : 78;
  camera.position.set(0, 4.4 + d * 0.24, d);
  camera.lookAt(0, 5.6, 0);
  camera.updateMatrixWorld();
  return camera;
}
