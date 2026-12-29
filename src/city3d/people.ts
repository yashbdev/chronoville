/** Ten low-poly residents and the routes they walk. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Look, ResidentId } from '@/data/residents';
import { PLAZA_HEIGHT, polar } from './layout';

/** Walk back and forth along an arc. Angles in degrees, speed in units per second. */
export type Route = {
  radius: number;
  from: number;
  to: number;
  speed: number;
  start: number;
  y: number;
};

const sidewalk = (radius: number, from: number, to: number, start: number, speed = 1.4): Route => ({
  radius,
  from,
  to,
  start,
  speed,
  y: 0.14,
});
const plaza = (from: number, to: number, start: number): Route => ({
  radius: 13.7,
  from,
  to,
  start,
  speed: 1.2,
  y: PLAZA_HEIGHT + 0.06,
});

const INNER = 19.2;
const OUTER = 24.8;

export const ROUTES: Record<ResidentId, Route> = {
  aarav: sidewalk(OUTER, -34, 2, 0.3), // past the coffee shop
  meera: sidewalk(OUTER, 128, 158, 0.6), // outside the hospital
  kabir: sidewalk(OUTER, 0, 30, 0.1), // by the grocery
  anaya: sidewalk(INNER, 30, 66, 0.5), // near the university
  arjun: sidewalk(INNER, 68, 104, 0.2), // by the company
  riya: sidewalk(OUTER, 164, 198, 0.4), // at the market pavilion
  vikram: sidewalk(INNER, -30, 24, 0.8, 1.7),
  ishaan: plaza(20, 130, 0.35),
  tara: plaza(-80, 8, 0.65),
  dev: sidewalk(OUTER, 244, 292, 0.5, 1), // along Lantern Row
};

/** Position and heading after `t` seconds. */
export function pose(route: Route, t: number, out: THREE.Vector3) {
  const length = (Math.abs(route.to - route.from) * Math.PI * route.radius) / 180;
  const phase = (route.start * 2 + (t * route.speed) / length) % 2;
  const forward = phase < 1;
  const angle = route.from + (route.to - route.from) * (forward ? phase : 2 - phase);
  const [x, z] = polar(angle, route.radius);
  out.set(x, route.y, z);
  // Facing along the arc; +z is the figure's front.
  return (angle * Math.PI) / 180 + (forward ? Math.PI / 2 : -Math.PI / 2);
}

const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });

function painted(geometry: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function mesh(parts: THREE.BufferGeometry[]) {
  const m = new THREE.Mesh(mergeGeometries(parts), paint);
  parts.forEach((g) => g.dispose());
  m.castShadow = true;
  return m;
}

/** A figure about 3.3 units tall with legs that can swing. */
export function buildFigure(look: Look) {
  const parts = [
    painted(new THREE.CapsuleGeometry(0.45, 0.6, 4, 10), look.top, 0, 1.55),
    painted(new THREE.CapsuleGeometry(0.12, 0.7, 3, 6), look.top, -0.55, 1.6),
    painted(new THREE.CapsuleGeometry(0.12, 0.7, 3, 6), look.top, 0.55, 1.6),
    painted(new THREE.SphereGeometry(0.42, 14, 10), look.skin, 0, 2.62),
    painted(
      new THREE.SphereGeometry(0.45, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
      look.hair,
      0,
      2.66
    ),
    painted(new THREE.SphereGeometry(0.055, 6, 4), '#141033', -0.15, 2.65, 0.4),
    painted(new THREE.SphereGeometry(0.055, 6, 4), '#141033', 0.15, 2.65, 0.4),
  ];
  if (look.style === 'long')
    parts.push(painted(new THREE.BoxGeometry(0.8, 0.85, 0.28), look.hair, 0, 2.35, -0.3));
  if (look.style === 'bun')
    parts.push(painted(new THREE.SphereGeometry(0.2, 8, 6), look.hair, 0, 3.15, -0.1));
  if (look.style === 'curly')
    for (const x of [-0.32, 0, 0.32])
      parts.push(
        painted(new THREE.SphereGeometry(0.22, 8, 6), look.hair, x, 2.98 - Math.abs(x) * 0.4)
      );
  if (look.extra === 'cap')
    parts.push(painted(new THREE.CylinderGeometry(0.34, 0.3, 0.45, 12), '#ffffff', 0, 3.15));

  const group = new THREE.Group();
  group.add(mesh(parts));
  const legs = [-0.22, 0.22].map((x) => {
    const leg = mesh([painted(new THREE.CylinderGeometry(0.15, 0.13, 1, 8), '#27245a', 0, -0.5)]);
    leg.position.set(x, 1, 0);
    group.add(leg);
    return leg;
  });
  return { group, legs };
}
