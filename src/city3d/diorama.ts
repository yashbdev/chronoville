/** The city as one object: built once, animated per frame, relit between day and night. */
import * as THREE from 'three';
import { buildBirds, buildClouds, buildSky } from './atmosphere';
import {
  buildCity,
  buildGardens,
  buildMountains,
  buildRailway,
  buildTrain,
  buildWaterfalls,
  disposeObject,
} from './landscape';
import { disposeMaterials, setGlow } from './materials';

const DAY = {
  skyTop: '#8a93ee',
  horizon: '#ffc1da',
  fog: '#e9b9e4',
  hemiSky: '#dcd6ff',
  hemiGround: '#8d6cac',
  sun: '#ffcdb4',
  cloud: '#ffe6f4',
};
const NIGHT: typeof DAY = {
  skyTop: '#040924',
  horizon: '#1d1a5c',
  fog: '#141650',
  hemiSky: '#6675c8',
  hemiGround: '#1a1446',
  sun: '#a9bcff',
  cloud: '#6d6fc0',
};

export type Lights = {
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  fog: THREE.Fog;
  spire: THREE.PointLight;
  plaza: THREE.PointLight;
};

export function createDiorama(small: boolean) {
  const sky = buildSky();
  const clouds = buildClouds(small);
  const birds = buildBirds();
  const gardens = buildGardens();
  const waterfalls = buildWaterfalls();
  const train = buildTrain();
  const objects: THREE.Object3D[] = [
    sky.group,
    buildMountains(),
    clouds.group,
    buildCity(),
    gardens.group,
    waterfalls.group,
    buildRailway(),
    train.group,
    birds.group,
  ];
  const scratch = new THREE.Color();

  return {
    objects,
    /** Moves everything that moves. `night` runs from 0 to 1. */
    tick(t: number, night: number, closeUp: boolean) {
      train.update(20 + t * 7);
      birds.update(t);
      // Birds would fly straight past the lens in a close-up.
      birds.group.visible = !closeUp && night < 0.7;
      clouds.group.rotation.y = t * 0.008;
      waterfalls.texture.offset.y = (t * 0.9) % 1;
    },
    relight(n: number, lights: Lights) {
      const mix = (color: THREE.Color, key: keyof typeof DAY) =>
        color.set(DAY[key]).lerp(scratch.set(NIGHT[key]), n);
      const lerp = THREE.MathUtils.lerp;
      mix(sky.uniforms.top.value, 'skyTop');
      mix(sky.uniforms.horizon.value, 'horizon');
      mix(lights.fog.color, 'fog');
      mix(lights.hemi.color, 'hemiSky');
      mix(lights.hemi.groundColor, 'hemiGround');
      mix(lights.sun.color, 'sun');
      mix(clouds.material.color, 'cloud');
      clouds.material.opacity = lerp(0.85, 0.4, n);
      lights.hemi.intensity = lerp(1.45, 0.75, n);
      lights.sun.intensity = lerp(2.3, 0.8, n);
      // Low pink sunset light by day, high moonlight at night.
      lights.sun.position.set(lerp(-60, 40, n), lerp(46, 75, n), lerp(55, 35, n));
      lights.spire.intensity = n * 500;
      lights.plaza.intensity = n * 260;
      sky.stars.opacity = n;
      gardens.lamp.emissiveIntensity = lerp(0.15, 2.4, n);
      waterfalls.material.color.set('#ffffff').lerp(scratch.set('#6f83d8'), n);
      setGlow(n);
    },
    dispose() {
      objects.forEach(disposeObject);
      disposeMaterials();
    },
  };
}
