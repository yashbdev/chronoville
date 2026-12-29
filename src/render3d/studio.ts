/**
 * One WebGL renderer shared by everything on the landing page that is not the
 * residents' showcase: the metro, portraits, sprites and scene stills. Each
 * consumer draws into the shared canvas and copies the result to its own 2D
 * canvas or image, so the page never holds a context per component.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

let renderer: THREE.WebGLRenderer | null = null;
let environment: THREE.Texture | null = null;

function studio() {
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(1);
    renderer.setSize(1024, 512, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
  }
  return renderer;
}

/** Soft studio reflections, generated locally. */
export function environmentMap() {
  if (!environment) {
    const pmrem = new THREE.PMREMGenerator(studio());
    const room = new RoomEnvironment();
    environment = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
  }
  return environment;
}

/** Lights for a single small subject: a resident, a vehicle. */
export function lightStage(scene: THREE.Scene) {
  scene.environment = environmentMap();
  scene.environmentIntensity = 0.38;
  scene.add(new THREE.HemisphereLight('#e4dcff', '#b06a9a', 1.05));
  const key = new THREE.DirectionalLight('#ffe2cc', 1.9);
  key.position.set(2, 3, 3);
  const rim = new THREE.DirectionalLight('#8fdcff', 1.7);
  rim.position.set(-3, 2, -2);
  scene.add(key, rim);
}

/** Renders at `w` x `h` device pixels and returns the source rectangle to copy. */
export function renderInto(scene: THREE.Scene, camera: THREE.Camera, w: number, h: number) {
  const r = studio();
  const canvas = r.domElement;
  if (w > canvas.width || h > canvas.height)
    r.setSize(Math.max(w, canvas.width), Math.max(h, canvas.height), false);
  r.setViewport(0, 0, w, h);
  r.setScissor(0, 0, w, h);
  r.setScissorTest(true);
  r.render(scene, camera);
  return { canvas, sx: 0, sy: canvas.height - h, w, h };
}

/** Draws a render over the whole of a 2D canvas. */
export function blit(
  ctx: CanvasRenderingContext2D,
  scene: THREE.Scene,
  camera: THREE.Camera
): void {
  const { width, height } = ctx.canvas;
  if (!width || !height) return;
  const s = renderInto(scene, camera, width, height);
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(s.canvas, s.sx, s.sy, s.w, s.h, 0, 0, width, height);
}

/** Matches a canvas's backing store to its displayed size. */
export function fitCanvas(canvas: HTMLCanvasElement, maxDpr = 2, supersample = 1) {
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr) * supersample;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (w && h && (canvas.width !== w || canvas.height !== h)) {
    canvas.width = w;
    canvas.height = h;
  }
}

/** `all` also releases materials and their pictures, for scenes that share them with nobody. */
export function disposeScene(root: THREE.Object3D, all = false) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    if (!all) return;
    for (const m of [mesh.material ?? []].flat()) {
      for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture) v.dispose();
      m.dispose();
    }
  });
}
