/** Cached pictures of the 3D scenes, sprites and portraits for the small previews. */
import * as THREE from 'three';
import { setGlow } from '../city3d/materials';
import type { Light } from '../components/art/CityWorld';
import type { DecisionId } from '../data/decisions';
import type { ResidentId } from '../data/residents';
import { contactShadow } from './characters';
import {
  buildDevelopment,
  buildNeighbourhood,
  lightNeighbourhood,
  stillCamera,
  type Variant,
} from './neighbourhood';
import { environmentMap, lightStage, renderInto } from './studio';

const cache = new Map<string, Promise<string>>();
const once = (key: string, make: () => Promise<string>) => {
  let hit = cache.get(key);
  if (!hit) {
    hit = make();
    cache.set(key, hit);
  }
  return hit;
};

const toURL = (canvas: HTMLCanvasElement) =>
  new Promise<string>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('No image'))),
      'image/webp',
      0.93
    )
  );

function copy(
  scene: THREE.Scene,
  camera: THREE.Camera,
  w: number,
  h: number,
  into: CanvasRenderingContext2D,
  x = 0
) {
  const shot = renderInto(scene, camera, w, h);
  into.drawImage(shot.canvas, shot.sx, shot.sy, w, h, x, 0, w, h);
}

const sheet = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

const release = (root: THREE.Object3D) =>
  root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());

const W = 1600;
const H = 800;

function still(variant: Variant, light: Light, content: (scene: THREE.Scene) => void) {
  const scene = new THREE.Scene();
  scene.environment = environmentMap();
  lightNeighbourhood(scene, light);
  content(scene);
  const out = sheet(W, H);
  copy(scene, stillCamera(variant), W, H, out.getContext('2d')!);
  release(scene);
  setGlow(0);
  return toURL(out);
}

export const backdropURL = (variant: Variant, light: Light, plot: boolean) =>
  once(`bg:${variant}:${light}:${plot}`, () =>
    still(variant, light, (s) => s.add(buildNeighbourhood(variant, plot)))
  );

/** The new building alone on a transparent frame, so it can rise into place. */
export const developmentURL = (id: DecisionId, light: Light, ghost: boolean) =>
  once(`dev:${id}:${light}:${ghost}`, () =>
    still('lot', light, (s) => s.add(buildDevelopment(id, ghost)))
  );

const WALKS = import.meta.glob<string>('../assets/walks/*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});
/** One stride of the resident's own model, facing right, as a horizontal strip of twenty-four pictures. */
export const walkURL = (id: ResidentId) => WALKS[`../assets/walks/${id}.webp`];

export type Vehicle = 'car' | 'shuttle' | 'ambulance';

/** A side view of a small electric vehicle, facing right. */
export function buildVehicle(kind: Vehicle, color: string) {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.25 });
  const glass = new THREE.MeshStandardMaterial({
    color: '#1b2a66',
    metalness: 0.7,
    roughness: 0.08,
  });
  const tyre = new THREE.MeshStandardMaterial({ color: '#171430', roughness: 0.8 });
  const hub = new THREE.MeshStandardMaterial({ color: '#cfd8f2', metalness: 0.7, roughness: 0.3 });
  const long = kind === 'shuttle' ? 4.4 : 3;
  const pill = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number) => {
    const g = new THREE.CapsuleGeometry(h / 2, w - h, 8, 20);
    g.rotateZ(Math.PI / 2);
    g.scale(1, 1, d / h);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, 0);
    group.add(mesh);
  };
  pill(long, 0.8, 1.4, paint, 0, 0.68);
  if (kind === 'shuttle') {
    pill(long - 0.5, 0.95, 1.36, paint, 0, 1.2);
    pill(long - 0.9, 0.52, 1.42, glass, 0.05, 1.32);
  } else {
    pill(long * 0.62, 0.78, 1.22, glass, -0.15, 1.13);
    pill(long * 0.3, 0.16, 1.26, paint, -0.2, 1.52);
  }
  if (kind === 'ambulance')
    for (const [w, h] of [
      [0.52, 0.17],
      [0.17, 0.52],
    ]) {
      const cross = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 0.05),
        new THREE.MeshBasicMaterial({ color: '#ff4668' })
      );
      cross.position.set(0.1, 0.7, 0.72);
      group.add(cross);
    }
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 8),
    new THREE.MeshBasicMaterial({ color: '#f2ffff' })
  );
  lamp.position.set(long / 2 - 0.08, 0.7, 0.45);
  group.add(lamp);
  for (const x of [-long * 0.3, long * 0.3])
    for (const z of [-0.68, 0.68]) {
      for (const [r, d, m] of [
        [0.36, 0.26, tyre],
        [0.18, 0.28, hub],
      ] as const) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 24), m);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(x, 0.36, z);
        group.add(wheel);
      }
    }
  group.add(contactShadow(long * 1.2, 2, 0.5));
  return group;
}

export const vehicleURL = (kind: Vehicle, color: string) =>
  once(`car:${kind}:${color}`, () => {
    const scene = new THREE.Scene();
    lightStage(scene);
    scene.add(buildVehicle(kind, color));
    const camera = new THREE.OrthographicCamera(-2.4, 2.4, 1.9, -0.5, 0.1, 30);
    camera.position.set(0, 1.6, 8);
    camera.lookAt(0, 0.7, 0);
    camera.updateMatrixWorld();
    const out = sheet(320, 160);
    copy(scene, camera, 320, 160, out.getContext('2d')!);
    release(scene);
    return toURL(out);
  });

/** A single development, tightly framed, for the decision cards. */
export const buildingURL = (id: DecisionId) =>
  once(`card:${id}`, () => {
    const scene = new THREE.Scene();
    scene.environment = environmentMap();
    lightNeighbourhood(scene, 'day');
    scene.fog = null;
    const building = buildDevelopment(id);
    building.rotation.y = -0.32;
    scene.add(building);
    const camera = new THREE.PerspectiveCamera(22, 4 / 3, 1, 200);
    camera.position.set(0, 12, 34);
    camera.lookAt(0, 5.1, 0);
    const out = sheet(640, 480);
    copy(scene, camera, 640, 480, out.getContext('2d')!);
    release(scene);
    setGlow(0);
    return toURL(out);
  });
