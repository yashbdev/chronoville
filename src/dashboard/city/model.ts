/**
 * Loads a model. The published build carries a packed copy of each, about 40% smaller and the same
 * byte for byte once unpacked; most hosts do not pack model files themselves.
 */
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { note } from '../../utils/report';
import { unpacked } from '../../utils/gzip';

export async function loadModel(url: string): Promise<GLTF> {
  if (import.meta.env.PROD && typeof DecompressionStream === 'function') {
    try {
      const response = await fetch(`${url}.gz`);
      if (response.ok) {
        const data = await unpacked(await response.arrayBuffer());
        // Everything a model needs is inside it, so it has no folder to look in.
        return await new GLTFLoader().parseAsync(data, '');
      }
    } catch (error) {
      note('packed model not read', error);
    }
  }
  return new GLTFLoader().loadAsync(url);
}
