import * as THREE from 'three';
import { buildBatch, type Kit } from '../../city3d/architecture';
import type { Steps } from '../steps';

/** Merges a kit into one mesh per material, pausing between them. */
export function* raise(kit: Kit): Steps<THREE.Group> {
  const group = new THREE.Group();
  for (const [name, list] of kit.parts) {
    group.add(buildBatch(name, list));
    yield;
  }
  return group;
}
