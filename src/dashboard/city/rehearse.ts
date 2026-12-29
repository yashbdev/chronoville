/**
 * Prepares a finished scene for its first real frame. Left alone, that frame would have to wait for
 * every shader and then carry every mesh and picture to the graphics card at once. Here the shaders
 * are asked for together, so the driver can work on them side by side, and the rest goes over a
 * little per step, into a corner of a canvas nobody can see yet.
 */
import * as THREE from 'three';
import type { Steps } from '../steps';

/** A layer of its own, so that a step draws only what it has just added. */
const STAGE = 31;
/** Geometry handed over per step, in bytes. */
const LOAD = 2_500_000;
const PATIENCE = 8000;

type Drawn = THREE.Mesh | THREE.Points | THREE.LineSegments | THREE.Sprite;
const materialsOf = (o: Drawn) => [o.material].flat() as THREE.Material[];

/** Settles once the driver has finished every shader asked for so far. */
const compiled = (gl: THREE.WebGLRenderer) =>
  new Promise<void>((resolve) => {
    const started = performance.now();
    const look = () => {
      const programs = (gl.info.programs ?? []) as unknown as Array<{ isReady: () => boolean }>;
      const late = performance.now() - started > PATIENCE;
      if (late || programs.every((p) => p.isReady())) resolve();
      else setTimeout(look, 12);
    };
    look();
  });

const sizeOf = (o: Drawn) => {
  let bytes = 0;
  const { index, attributes } = o.geometry as THREE.BufferGeometry;
  for (const a of [index, ...Object.values(attributes)])
    if (a && 'array' in a) bytes += (a.array as Float32Array).byteLength;
  return bytes;
};

export function* rehearse(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  sun: THREE.DirectionalLight
): Steps {
  const drawn: Drawn[] = [];
  const lights: THREE.Light[] = [];
  const undo: Array<() => void> = [];
  const visit = (o: THREE.Object3D) => {
    if (o.userData.rare) return;
    // Things that are hidden just now, such as rain, will be wanted without a pause later.
    if (!o.visible) {
      o.visible = true;
      undo.push(() => (o.visible = false));
    }
    if ((o as THREE.Light).isLight) lights.push(o as THREE.Light);
    if ('material' in o) {
      drawn.push(o as Drawn);
      if (o.frustumCulled) {
        o.frustumCulled = false;
        undo.push(() => (o.frustumCulled = true));
      }
    }
    o.children.forEach(visit);
  };
  visit(scene);

  // One of each kind is enough to have its shader made.
  const asked = new Set<string>();
  const pictures = new Set<THREE.Texture>();
  for (const o of drawn) {
    for (const m of materialsOf(o)) {
      const { isInstancedMesh, instanceColor } = o as THREE.InstancedMesh;
      const kind = [m.uuid, isInstancedMesh, !!instanceColor, 'isSkinnedMesh' in o, o.type].join();
      if (asked.has(kind)) continue;
      asked.add(kind);
      for (const value of Object.values(m))
        if ((value as THREE.Texture | null)?.isTexture) pictures.add(value as THREE.Texture);
      gl.compile(o, camera, scene);
      yield;
    }
  }
  for (const picture of pictures) {
    gl.initTexture(picture);
    yield;
  }
  yield compiled(gl);

  const { mask } = camera.layers;
  const view = gl.getViewport(new THREE.Vector4());
  lights.forEach((l) => l.layers.enable(STAGE));
  camera.layers.set(STAGE);
  gl.setViewport(0, 0, 4, 4);
  let batch: Drawn[] = [];
  let load = 0;
  const seen = new Set<THREE.BufferGeometry>();
  for (const [i, o] of drawn.entries()) {
    o.layers.enable(STAGE);
    batch.push(o);
    const geometry = o.geometry as THREE.BufferGeometry;
    if (!seen.has(geometry)) load += sizeOf(o);
    seen.add(geometry);
    if (load < LOAD && batch.length < 24 && i < drawn.length - 1) continue;
    sun.shadow.needsUpdate = true;
    gl.render(scene, camera);
    batch.forEach((b) => b.layers.disable(STAGE));
    batch = [];
    load = 0;
    yield;
  }
  lights.forEach((l) => l.layers.disable(STAGE));
  camera.layers.mask = mask;
  gl.setViewport(view);
  undo.forEach((back) => back());
  sun.shadow.needsUpdate = true;
}
