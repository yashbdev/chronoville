import * as THREE from 'three';

type Def = THREE.MeshStandardMaterialParameters;

const DEFS = {
  wall: { color: '#f7f2fd', roughness: 0.8 },
  wallShade: { color: '#ddd3f0', roughness: 0.85 },
  trim: { color: '#fffaf6', roughness: 0.65 },
  roofBlue: { color: '#3f6ee6', roughness: 0.4, metalness: 0.2 },
  roofViolet: { color: '#8650f7', roughness: 0.5, metalness: 0.1 },
  dome: { color: '#4f95f0', roughness: 0.18, metalness: 0.5 },
  glass: { color: '#7fd9ff', roughness: 0.12, metalness: 0.4, emissive: '#1f9fd8' },
  window: { color: '#46609f', roughness: 0.25, metalness: 0.3, emissive: '#ffbd66' },
  door: { color: '#2c2266', roughness: 0.6 },
  awningPink: { color: '#ff96d5', roughness: 0.8 },
  awningCyan: { color: '#00c9e6', roughness: 0.7 },
  cyan: { color: '#00e5ff', roughness: 0.4, emissive: '#00a7c4' },
  banner: { color: '#2d4fd6', roughness: 0.7 },
  wood: { color: '#8a5f55', roughness: 0.9 },
  stone: { color: '#cabfe4', roughness: 0.95 },
  rock: { color: '#75639c', roughness: 1, flatShading: true },
  grass: { color: '#5f8d86', roughness: 1 },
  garden: { color: '#76a595', roughness: 1 },
  road: { color: '#322c6e', roughness: 0.95 },
  walk: { color: '#e4d9f2', roughness: 0.95 },
  water: { color: '#59d6f2', roughness: 0.08, metalness: 0.35, emissive: '#0d6f9a' },
  deck: { color: '#efe9fa', roughness: 0.75 },
  rail: { color: '#8a80bd', roughness: 0.35, metalness: 0.65 },
  // Textured surfaces of the simulation's city block; maps are added by dashboard/city.
  curtain: { color: '#ffffff', roughness: 0.14, metalness: 0.45 },
  lawn: { color: '#ffffff', roughness: 1 },
  tileBlue: { color: '#ffffff', roughness: 0.55 },
  tileViolet: { color: '#ffffff', roughness: 0.55 },
  sign: { color: '#ffffff', roughness: 0.45 },
  interior: { color: '#ffffff', roughness: 0.12, metalness: 0.08 },
  plasterPeach: { color: '#ffe6d8', roughness: 0.85 },
  plasterSky: { color: '#dfeafd', roughness: 0.85 },
  plasterLilac: { color: '#e9dffc', roughness: 0.85 },
  hedge: { color: '#5cab70', roughness: 1 },
  turf: { color: '#6c9f51', roughness: 1, side: THREE.DoubleSide },
  villa: { color: '#f8f1e4', roughness: 0.8 },
  // The simulation's plaza: photographed stone from dashboard/city/assets.ts, plus its joinery.
  flagstone: { color: '#ffffff', roughness: 0.82 },
  setts: { color: '#ffffff', roughness: 0.9 },
  ashlar: { color: '#ffffff', roughness: 0.88 },
  crag: { color: '#ffffff', roughness: 1 },
  soil: { color: '#5d4a3a', roughness: 1 },
  linen: { color: '#ece0cb', roughness: 0.95, side: THREE.DoubleSide },
  teak: { color: '#a8713f', roughness: 0.75 },
  slate: { color: '#23262b', roughness: 0.7 },
  iron: { color: '#2b2f38', roughness: 0.45, metalness: 0.6 },
  lantern: { color: '#ffe2ab', roughness: 0.4, emissive: '#ffb95e' },
  pennant: { color: '#5b3f9e', roughness: 0.85, side: THREE.DoubleSide },
  gilt: { color: '#e2bd62', roughness: 0.38, metalness: 0.65 },
  track: { color: '#8f929c', roughness: 0.75 },
  guide: { color: '#b9b8bb', roughness: 0.6 },
  coach: { color: '#fbfcff', roughness: 0.22, metalness: 0.08 },
  coachGlass: { color: '#141d33', roughness: 0.06, metalness: 0.7 },
} satisfies Record<string, Def>;

export type MaterialName = keyof typeof DEFS;

const cache = new Map<MaterialName, THREE.MeshStandardMaterial>();

/** One shared material per name, so the city can be batched and relit cheaply. */
export function material(name: MaterialName) {
  let m = cache.get(name);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ ...DEFS[name] });
    m.name = name;
    cache.set(name, m);
  }
  return m;
}

/** Lit windows and glowing glass, from 0 (day) to 1 (night). */
export function setGlow(night: number) {
  material('window').emissiveIntensity = night * 1.7;
  material('glass').emissiveIntensity = 0.12 + night * 0.75;
  material('cyan').emissiveIntensity = 0.35 + night * 1.4;
  material('water').emissiveIntensity = 0.35 + night * 0.35;
  material('lantern').emissiveIntensity = 0.55 + night * 2;
}

/** Forgets every material, so the next scene starts from the plain ones above. */
export function disposeMaterials() {
  cache.forEach((m) => m.dispose());
  cache.clear();
}
