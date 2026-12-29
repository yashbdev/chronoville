/** Colours and strength of the light through the day, blended between key hours. */
import * as THREE from 'three';
import type { Weather } from '../sim/calendar';

type Key = {
  hour: number;
  top: string;
  horizon: string;
  fog: string;
  hemiSky: string;
  hemiGround: string;
  sun: string;
  cloud: string;
  hemi: number;
  power: number;
  night: number;
};

const NIGHT = {
  top: '#050a2a',
  horizon: '#2a2370',
  fog: '#1b1a58',
  hemiSky: '#7f8ce0',
  hemiGround: '#2a2160',
  sun: '#a9bcff',
  cloud: '#5f64b8',
  hemi: 0.85,
  power: 0.7,
  night: 1,
};
const DAY = {
  top: '#3f86e4',
  horizon: '#cfe0fa',
  fog: '#b7cbeb',
  hemiSky: '#cfe0ff',
  hemiGround: '#bba48c',
  sun: '#fff0d6',
  cloud: '#fff8f2',
  hemi: 0.72,
  power: 3.7,
  night: 0,
};
const KEYS: Key[] = [
  { hour: 0, ...NIGHT },
  { hour: 5, ...NIGHT },
  {
    hour: 6.4,
    top: '#7d93ee',
    horizon: '#fbcbe0',
    fog: '#dfc3ec',
    hemiSky: '#e3d8ff',
    hemiGround: '#9a7cb4',
    sun: '#ffc6a4',
    cloud: '#ffdcec',
    hemi: 1.15,
    power: 1.5,
    night: 0.25,
  },
  { hour: 8.5, ...DAY },
  { hour: 15.5, ...DAY },
  {
    hour: 18.2,
    top: '#6f74e0',
    horizon: '#f9bcd2',
    fog: '#dfb0dc',
    hemiSky: '#e6d2ff',
    hemiGround: '#96709f',
    sun: '#ffab78',
    cloud: '#ffd0d6',
    hemi: 1.15,
    power: 2,
    night: 0.3,
  },
  { hour: 20, ...NIGHT },
  { hour: 24, ...NIGHT },
];

const COLOURS = ['top', 'horizon', 'fog', 'hemiSky', 'hemiGround', 'sun', 'cloud'] as const;
const GREY = new THREE.Color('#8f97b8');

export function createDaylight() {
  const scratch = new THREE.Color();
  const light = {
    ...(Object.fromEntries(COLOURS.map((c) => [c, new THREE.Color()])) as Record<
      (typeof COLOURS)[number],
      THREE.Color
    >),
    hemi: 1,
    power: 1,
    night: 0,
    sunAt: new THREE.Vector3(),
  };
  return {
    light,
    /** `gloom` runs from 0 in clear weather to 1 in rain. */
    set(hour: number, gloom: number) {
      let i = KEYS.findIndex((k) => k.hour > hour);
      if (i < 1) i = KEYS.length - 1;
      const [a, b] = [KEYS[i - 1], KEYS[i]];
      const raw = (hour - a.hour) / (b.hour - a.hour);
      const t = raw * raw * (3 - 2 * raw);
      for (const c of COLOURS) {
        light[c].set(a[c]).lerp(scratch.set(b[c]), t);
        if (c !== 'hemiGround') {
          const dull = scratch
            .copy(GREY)
            .multiplyScalar(0.35 + 0.65 * light[c].getHSL({ h: 0, s: 0, l: 0 }).l);
          light[c].lerp(dull, gloom * (c === 'cloud' ? 0.25 : 0.5));
        }
      }
      const mix = (k: 'hemi' | 'power' | 'night') => a[k] + (b[k] - a[k]) * t;
      light.night = Math.min(1, mix('night') + gloom * 0.25);
      light.hemi = mix('hemi');
      // The light source changes from sun to moon around dawn and dusk, while it is weakest.
      const day = hour > 5.4 && hour < 19.4;
      const edge = Math.min(Math.abs(hour - 5.4), Math.abs(hour - 19.4));
      light.power = mix('power') * Math.min(1, 0.12 + edge) * (1 - gloom * 0.6);
      if (day) {
        const p = (hour - 5.4) / 14;
        // It crosses from the left of the opening view to the right, always a little in front.
        light.sunAt.set(-84 + p * 168, 16 + Math.sin(p * Math.PI) * 54, 34);
      } else light.sunAt.set(-40, 74, 40);
      return light;
    },
  };
}

export const GLOOM: Record<Weather, number> = { clear: 0, cloudy: 0.5, rain: 1 };
