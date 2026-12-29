/**
 * The residents as the homepage shows them: pictures taken from the very models that live in the
 * simulation, standing in the street like cut-outs that turn to the visitor. A walk is a strip of
 * twenty-four moments and a greeting one of sixteen, each melting into the next, so the page never has
 * to load a model. The pictures are made by v420/CHRONOVILLE-test-tools/residents.
 */
import * as THREE from 'three';
import type { ResidentId } from '../data/residents';
import { walkURL } from './stills';

const urls = (files: Record<string, string>) => (id: ResidentId) =>
  Object.entries(files).find(([name]) => name.endsWith(`/${id}.webp`))![1];
const standURL = urls(
  import.meta.glob<string>('../assets/stands/*.webp', {
    query: '?url',
    import: 'default',
    eager: true,
  })
);
const waveURL = urls(
  import.meta.glob<string>('../assets/waves/*.webp', {
    query: '?url',
    import: 'default',
    eager: true,
  })
);

/** What the camera that took the pictures saw at the models' own size, and how high it aimed. */
const SEEN = { high: 1.951, wide: 1.115, middle: 0.882 };
/** Ground covered by one full pair of steps, at the same size. */
const CYCLE = 1.37;
/** Moments of a greeting per second. */
const BEAT = 6.2;

const vertex = /* glsl */ `
  varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    // A step nearer than it stands, so that the pavement does not cut off the shadow at its feet.
    vec4 nearer = projectionMatrix * (mvPosition + vec4(0.0, 0.0, 0.7, 0.0));
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
    #include <fog_vertex>
  }`;
const fragment = /* glsl */ `
  uniform sampler2D strip;
  uniform float count, now, next, melt, flip;
  varying vec2 vUv;
  #include <fog_pars_fragment>
  vec4 moment(float n) {
    // A hair's breadth inside the frame, so that its neighbour never shows.
    float x = clamp(flip > 0.5 ? 1.0 - vUv.x : vUv.x, 0.004, 0.996);
    vec4 c = texture2D(strip, vec2((n + x) / count, vUv.y));
    return vec4(c.rgb * c.a, c.a);
  }
  void main() {
    vec4 c = mix(moment(now), moment(next), melt);
    if (c.a < 0.02) discard;
    gl_FragColor = vec4(c.rgb / c.a, c.a);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

const loader = new THREE.TextureLoader();
/** Null when a picture cannot be had; the street does without it then. */
const fetchStrip = (url: string) =>
  loader
    .loadAsync(url)
    .then((t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })
    .catch(() => null);

export function createCitizen(id: ResidentId, scale: number) {
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    strip: { value: null as THREE.Texture | null },
    count: { value: 1 },
    now: { value: 0 },
    next: { value: 0 },
    melt: { value: 0 },
    flip: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    fog: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(SEEN.wide * scale, SEEN.high * scale).translate(
      0,
      SEEN.middle * scale,
      0
    ),
    material
  );
  mesh.visible = false;
  mesh.raycast = () => undefined;
  const strips: Partial<Record<'walk' | 'stand' | 'wave', THREE.Texture | null>> = {};
  let over = false;
  let asked = false;
  let arrived = () => {};
  const get = async (kind: keyof typeof strips, url: string) => {
    const t = await fetchStrip(url);
    if (over) return t?.dispose();
    strips[kind] = t;
    arrived();
  };
  /** Shows moment `at` of a strip, on its way into the following one. */
  const show = (kind: keyof typeof strips, count: number, at: number, flip = false) => {
    const strip = strips[kind];
    if (!strip) return false;
    mesh.visible = true;
    const n = Math.floor(at);
    uniforms.strip.value = strip;
    uniforms.count.value = count;
    uniforms.now.value = n % count;
    uniforms.next.value = (n + 1) % count;
    // Mostly one or the other: two pictures at once show for no longer than it takes to change.
    uniforms.melt.value = THREE.MathUtils.smoothstep(at - n, 0.25, 0.75);
    uniforms.flip.value = +flip;
    return true;
  };
  const stand = (way: 'left' | 'right' | 'front') =>
    show('stand', 3, ['left', 'right', 'front'].indexOf(way));

  return {
    mesh,
    /** Their walk and rest. The greeting is fetched when somebody first asks for them. */
    fetch(then: () => void) {
      arrived = then;
      void get('walk', walkURL(id));
      void get('stand', standURL(id));
    },
    /** Upright, and square to whoever looks. */
    face(camera: THREE.Camera) {
      const at = mesh.parent!.position;
      mesh.rotation.y = Math.atan2(camera.position.x - at.x, camera.position.z - at.z);
    },
    walk: (ground: number, left: boolean) =>
      show('walk', 24, ((ground / (CYCLE * scale)) % 1) * 24, left),
    stand,
    /** Looks up and waves, `t` seconds after being chosen. */
    greet(t: number) {
      if (!asked) {
        asked = true;
        void get('wave', waveURL(id));
      }
      const at = Math.max(0, t) * BEAT;
      if (!show('wave', 16, at < 15 ? at : 0)) stand('front');
    },
    dispose() {
      over = true;
      Object.values(strips).forEach((t) => t?.dispose());
      material.dispose();
    },
  };
}
export type Citizen = ReturnType<typeof createCitizen>;
