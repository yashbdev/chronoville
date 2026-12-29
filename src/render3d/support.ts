let supported: boolean | null = null;

/** Whether 3D can be drawn here. Kept apart from three.js so it costs nothing to ask. */
export function hasWebGL() {
  if (supported === null) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      supported = !!gl && !location.search.includes('nowebgl');
    } catch {
      supported = false;
    }
  }
  return supported;
}
