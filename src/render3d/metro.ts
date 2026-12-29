/**
 * The hero's maglev: a small 3D scene registered to the painting.
 *
 * The painted deck is treated as a horizontal plane seen through a camera whose
 * horizon sits at HORIZON in art space. Every traced point on the deck is
 * un-projected onto that plane, so the train runs on the painted curve, turns
 * with its tangent and shrinks with distance exactly as the artwork does.
 */
import * as THREE from 'three';
import { ART } from '../data/environment';
import { environmentMap } from './studio';

/** Art-space rectangle the train canvas covers. */
export const METRO_BOX = { x: 790, y: 396, w: 462, h: 148 } as const;

const HORIZON = 340;
const FOCAL = 1400;
/** Camera height above the deck: makes one world unit one art unit at y = 497. */
const EYE = 157;

/** The line the train runs on, traced along the deck. It starts and ends out of sight. */
const DECK: ReadonlyArray<readonly [number, number]> = [
  [570, 560],
  [700, 541],
  [847, 519],
  [917, 508],
  [987, 499],
  [1045, 493],
  [1101, 488],
  [1163, 482],
  [1196, 477],
  [1213, 470],
  [1211, 463],
  [1197, 458],
  [1163, 452],
  [1130, 449],
  [1097, 447],
  [1073, 446],
  [1020, 445],
  [940, 444],
  [860, 443],
];

/** Painted things in front of the deck (art space). The train is cut away behind them. */
export const OCCLUDERS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // Left-hand buildings and the gold tree the near track emerges from.
  [
    [500, 400],
    [822, 400],
    [826, 494],
    [838, 493],
    [846, 500],
    [854, 505],
    [864, 511],
    [861, 517],
    [852, 522],
    [855, 580],
    [500, 580],
  ],
  // The cypresses the far track disappears behind.
  [
    [800, 370],
    [1086, 370],
    [1089, 418],
    [1093, 434],
    [1096, 445],
    [1099, 462],
    [800, 462],
  ],
];

const toWorld = ([u, v]: readonly [number, number]) => {
  const depth = (FOCAL * EYE) / (v - HORIZON);
  return new THREE.Vector3(((u - ART.w / 2) * depth) / FOCAL, -EYE, -depth);
};

const CAR = { length: 42, height: 16, width: 12, gap: 2.4 };
const CARS = 4;
const SPEED = 52;

/** Window band, doors and stripes, painted once. u runs along the car, v around it. */
function livery() {
  const w = 1024;
  const h = 512;
  const paint = document.createElement('canvas');
  const glow = document.createElement('canvas');
  for (const c of [paint, glow]) {
    c.width = w;
    c.height = h;
  }
  const p = paint.getContext('2d')!;
  const g = glow.getContext('2d')!;
  p.fillStyle = '#eef1fa';
  p.fillRect(0, 0, w, h);
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  // Both sides: v measured from the roof seam, mirrored for the far side.
  const band = (v0: number, v1: number, draw: (y: number, height: number) => void) => {
    draw(v0 * h, (v1 - v0) * h);
    draw((1 - v1) * h, (v1 - v0) * h);
  };
  band(0, 0.07, (y, bh) => {
    p.fillStyle = '#c3cadd';
    p.fillRect(0, y, w, bh);
  });
  band(0.145, 0.245, (y, bh) => {
    p.fillStyle = '#0c1440';
    p.fillRect(30, y, w - 60, bh);
    for (let x = 52; x < w - 90; x += 92) {
      const sky = p.createLinearGradient(x, y, x + 60, y + bh);
      sky.addColorStop(0, '#3c5296');
      sky.addColorStop(0.5, '#141f55');
      sky.addColorStop(1, '#2a3872');
      p.fillStyle = sky;
      p.fillRect(x, y + 4, 74, bh - 8);
      g.fillStyle = '#4a3520';
      g.fillRect(x + 6, y + 10, 62, bh - 20);
    }
  });
  // Two pairs of sliding doors.
  band(0.125, 0.37, (y, bh) => {
    for (const x of [196, 748]) {
      p.fillStyle = '#d5dbec';
      p.fillRect(x, y, 84, bh);
      p.strokeStyle = '#5b6690';
      p.lineWidth = 4;
      p.strokeRect(x, y, 84, bh);
      p.beginPath();
      p.moveTo(x + 42, y);
      p.lineTo(x + 42, y + bh);
      p.stroke();
      p.fillStyle = '#17225c';
      p.fillRect(x + 9, y + bh * 0.14, 26, bh * 0.38);
      p.fillRect(x + 49, y + bh * 0.14, 26, bh * 0.38);
    }
  });
  band(0.285, 0.31, (y, bh) => {
    p.fillStyle = '#00c9e6';
    p.fillRect(0, y, w, bh);
    g.fillStyle = '#00a8c8';
    g.fillRect(0, y, w, bh);
  });
  band(0.37, 0.5, (y, bh) => {
    p.fillStyle = '#7b83a6';
    p.fillRect(0, y, w, bh);
  });
  const texture = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: texture(paint), emissiveMap: texture(glow) };
}

/**
 * A lofted car body: superellipse cross-sections along x. `nose` shapes an
 * aerodynamic end at +x.
 */
function body(nose: boolean) {
  const { length, height, width } = CAR;
  const rings = 48;
  const around = 40;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    const x = (u - 0.5) * length;
    let w = width / 2;
    let top = height;
    let bottom = 1.2;
    const start = 0.56;
    if (nose && u > start) {
      const k = (u - start) / (1 - start);
      w *= Math.sqrt(Math.max(0, 1 - Math.pow(k, 2.4))) * 0.94 + 0.06;
      top = height - (height - 5) * Math.pow(k, 1.55);
      bottom = 1.2 + 1.6 * k * k;
    }
    // Rounded ends where cars meet.
    const edge = Math.min(u, nose ? 1 : 1 - u);
    const soften = edge < 0.03 ? 0.93 + (edge / 0.03) * 0.07 : 1;
    const cy = (top + bottom) / 2;
    const ry = ((top - bottom) / 2) * soften;
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      pos.push(
        x,
        cy + Math.sign(c) * Math.pow(Math.abs(c), 0.55) * ry,
        Math.sign(s) * Math.pow(Math.abs(s), 0.5) * w * soften
      );
      uv.push(u, j / around);
    }
  }
  const row = around + 1;
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < around; j++) {
      const a = i * row + j;
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  // End caps.
  for (const end of [0, rings]) {
    const centre = pos.length / 3;
    const base = end * row;
    let cy = 0;
    for (let j = 0; j < around; j++) cy += pos[(base + j) * 3 + 1] / around;
    pos.push(pos[base * 3], cy, 0);
    uv.push(end / rings, 0);
    for (let j = 0; j < around; j++)
      index.push(...(end ? [centre, base + j + 1, base + j] : [centre, base + j, base + j + 1]));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function radial(inner: string, outer: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const fill = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  fill.addColorStop(0, inner);
  fill.addColorStop(1, outer);
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createMetro() {
  const scene = new THREE.Scene();
  scene.environment = environmentMap();
  scene.environmentIntensity = 0.75;
  // Sunset from the right, lavender sky above, rose bounce below.
  scene.add(new THREE.HemisphereLight('#d9ccff', '#c77fb8', 1.1));
  const sun = new THREE.DirectionalLight('#ffd0b0', 2.2);
  sun.position.set(0.8, 0.6, 0.7);
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera();
  const near = 10;
  const k = near / FOCAL;
  camera.projectionMatrix.makePerspective(
    (METRO_BOX.x - ART.w / 2) * k,
    (METRO_BOX.x + METRO_BOX.w - ART.w / 2) * k,
    (HORIZON - METRO_BOX.y) * k,
    (HORIZON - METRO_BOX.y - METRO_BOX.h) * k,
    near,
    6000
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

  const { map, emissiveMap } = livery();
  const shell = new THREE.MeshStandardMaterial({
    map,
    emissiveMap,
    emissive: '#ffffff',
    emissiveIntensity: 0.9,
    metalness: 0.55,
    roughness: 0.3,
  });
  const nose = body(true);
  const coach = body(false);
  const glass = new THREE.MeshStandardMaterial({
    color: '#0b1238',
    metalness: 0.7,
    roughness: 0.08,
  });
  const under = new THREE.MeshStandardMaterial({
    color: '#2c3054',
    metalness: 0.5,
    roughness: 0.6,
  });
  const headlight = new THREE.MeshBasicMaterial({ color: '#f2ffff', toneMapped: false });
  const tail = new THREE.MeshBasicMaterial({ color: '#ff4668', toneMapped: false });
  const shadowMap = radial('rgba(20,10,60,0.55)', 'rgba(20,10,60,0)');
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    depthWrite: false,
  });
  const shadow = new THREE.PlaneGeometry(CAR.length * 1.15, CAR.width * 2.2);
  const glow = new THREE.SpriteMaterial({
    map: radial('rgba(215,252,255,0.95)', 'rgba(125,233,255,0)'),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lamp = new THREE.SphereGeometry(0.9, 10, 8);
  const gangway = new THREE.BoxGeometry(CAR.gap + 1.6, CAR.height - 5, CAR.width - 3);
  const bogie = new THREE.BoxGeometry(10, 2.2, CAR.width - 2.5);
  // Windscreen: a glossy wedge laid into the top of the nose.
  const screen = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);

  const cars = Array.from({ length: CARS }, (_, i) => {
    const car = new THREE.Group();
    const end = i === 0 || i === CARS - 1;
    const hull = new THREE.Mesh(end ? nose : coach, shell);
    car.add(hull);
    if (end) {
      const wind = new THREE.Mesh(screen, glass);
      wind.scale.set(8.4, 2.6, 4.3);
      wind.position.set(CAR.length * 0.245, CAR.height - 4.4, 0);
      wind.rotation.z = -0.36;
      car.add(wind);
      for (const z of [-2.1, 2.1]) {
        const light = new THREE.Mesh(lamp, i === 0 ? headlight : tail);
        light.position.set(CAR.length / 2 - 0.9, 4.2, z);
        car.add(light);
      }
      if (i === 0) {
        const halo = new THREE.Sprite(glow);
        halo.scale.set(20, 13, 1);
        halo.position.set(CAR.length / 2 + 1.5, 4.2, 4);
        car.add(halo);
      }
    } else {
      // Nothing extra: the livery carries the windows and doors.
    }
    for (const x of [-13, 13]) {
      const b = new THREE.Mesh(bogie, under);
      b.position.set(x, 1.1, 0);
      car.add(b);
    }
    const ground = new THREE.Mesh(shadow, shadowMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.2;
    car.add(ground);
    scene.add(car);
    return car;
  });
  const joints = Array.from({ length: CARS - 1 }, () => {
    const m = new THREE.Mesh(gangway, under);
    scene.add(m);
    return m;
  });

  const curve = new THREE.CatmullRomCurve3(DECK.map(toWorld), false, 'centripetal');
  curve.arcLengthDivisions = 600;
  const total = curve.getLength();
  const step = CAR.length + CAR.gap;
  const trainLength = step * CARS;
  // The path's ends are hidden, so the loop restarts where nobody can see it.
  const cycle = total + trainLength;
  // Open with the train on the near deck.
  let head = total * 0.43;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const at = (distance: number, out: THREE.Vector3) =>
    curve.getPointAt(Math.min(1, Math.max(0, distance / total)), out);

  const place = () => {
    cars.forEach((car, i) => {
      const centre = head - i * step - CAR.length / 2;
      at(centre + CAR.length * 0.36, a);
      at(centre - CAR.length * 0.36, b);
      car.visible = centre > CAR.length * 0.36 && centre < total - CAR.length * 0.36;
      car.position.copy(a).add(b).multiplyScalar(0.5);
      // Heading only: the deck is level, so cars never pitch or roll.
      car.rotation.set(0, Math.atan2(-(a.z - b.z), a.x - b.x), 0);
      // The tail car is a second nose, facing backwards.
      if (i === CARS - 1) car.rotateOnAxis(Y, Math.PI);
    });
    joints.forEach((joint, i) => {
      const s = head - (i + 1) * step + CAR.gap / 2;
      at(s + 2, a);
      at(s - 2, b);
      joint.visible = cars[i].visible && cars[i + 1].visible;
      joint.position.copy(a).add(b).multiplyScalar(0.5);
      joint.position.y += CAR.height / 2 - 0.6;
      joint.quaternion.setFromUnitVectors(X, a.sub(b).normalize());
    });
  };
  place();

  return {
    scene,
    camera,
    advance(dt: number) {
      head = (head + SPEED * dt) % cycle;
      place();
    },
    /** Distance of the nose along the track, for tests and debugging. */
    get head() {
      return head;
    },
  };
}
