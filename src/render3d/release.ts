/**
 * Lets a closed 3D view go. Three.js shares a few objects between all views on a page, the shape of
 * every sprite and one lighting table among them, and each view leaves a listener on them. Without
 * this those listeners would keep every view ever opened, with its shapes and shaders, in memory.
 * Views still open simply fetch the shared objects again when they next draw.
 */
import * as THREE from 'three';

export function releaseView(gl: THREE.WebGLRenderer, scene: THREE.Object3D) {
  const shared = new Set<{ dispose: () => void }>([new THREE.Sprite().geometry]);
  const textures = (o: object) => {
    for (const v of Object.values(o)) if ((v as THREE.Texture | null)?.isTexture) shared.add(v);
  };
  scene.traverse((o) => {
    for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
      const uniforms = (gl.properties.get(m) as { uniforms?: Record<string, THREE.IUniform> })
        .uniforms;
      const table = uniforms?.dfgLUT?.value as THREE.Texture | undefined;
      if (table) shared.add(table);
      shared.add(m);
      textures(m);
    }
  });
  const release = () => shared.forEach((s) => s.dispose());
  release();
  // A last frame may still be drawn while the page changes.
  setTimeout(release, 1500);
}
