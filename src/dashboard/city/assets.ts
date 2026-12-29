/**
 * Files the plaza is built from: photographed stone and one tree's timber. The residents' files are
 * in figures.ts. Everything ships with the app; sources and licences are in public/CREDITS.md, which
 * ships with the build. A file that cannot be read is simply left out, and the scene falls back to
 * what it can draw in code.
 */
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { loadModel } from './model';
import jacarandaFile from '../../assets/models/jacaranda.glb?url';
import ashlar from '../../assets/stone/ashlar.webp';
import ashlarNormal from '../../assets/stone/ashlar-normal.webp';
import cliff from '../../assets/stone/cliff.webp';
import cliffNormal from '../../assets/stone/cliff-normal.webp';
import paving from '../../assets/stone/paving.webp';
import pavingNormal from '../../assets/stone/paving-normal.webp';
import setts from '../../assets/stone/setts.webp';
import settsNormal from '../../assets/stone/setts-normal.webp';

const STONE = {
  paving: [paving, pavingNormal],
  setts: [setts, settsNormal],
  cliff: [cliff, cliffNormal],
  ashlar: [ashlar, ashlarNormal],
} as const;
export type StoneName = keyof typeof STONE;
export type Stone = { map: THREE.Texture; normal: THREE.Texture };
export type Assets = {
  stone: Partial<Record<StoneName, Stone>>;
  jacaranda: GLTF | null;
};

/** Reads a picture and unpacks it away from the main thread, so that using it causes no pause. */
export async function picture(url: string, colour: boolean, flip = true) {
  let t: THREE.Texture;
  if (typeof createImageBitmap === 'function') {
    const image = await new THREE.ImageBitmapLoader()
      .setOptions({
        imageOrientation: flip ? 'flipY' : 'none',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
      })
      .loadAsync(url);
    t = new THREE.Texture(image);
    t.flipY = false;
    t.needsUpdate = true;
  } else {
    t = await new THREE.TextureLoader().loadAsync(url);
    t.flipY = flip;
  }
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let scenery: Promise<Assets> | null = null;
export function loadAssets() {
  scenery ??= (async () => {
    const stone: Assets['stone'] = {};
    const [jacaranda] = await Promise.all([
      loadModel(jacarandaFile).catch(() => null),
      ...Object.entries(STONE).map(async ([name, [map, normal]]) => {
        try {
          const [m, n] = await Promise.all([picture(map, true), picture(normal, false)]);
          stone[name as StoneName] = { map: m, normal: n };
        } catch {
          // Plain colour is used instead.
        }
      }),
    ]);
    return { stone, jacaranda };
  })();
  return scenery;
}
