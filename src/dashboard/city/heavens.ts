/** What surrounds the block: clouds, floating islets, waterfalls, the sun and the moon. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit } from '../../city3d/architecture';
import { random, rock } from '../../city3d/landscape';
import { ISLAND_RADIUS } from '../../city3d/layout';
import type { Foliage, Plant } from './foliage';
import { polar } from './map';
import { boxed } from './surfaces';
import type { Steps } from '../steps';
import { raise } from './raise';
import { paint, planar } from './textures';

const rad = (deg: number) => (deg * Math.PI) / 180;

/* --------------------------------- Clouds --------------------------------- */

/** Four cumulus shapes on one sheet, white above and shaded below. */
const cloudSheet = () =>
  paint(512, 512, (g, s) => {
    const rnd = random(47);
    const size = s / 2;
    for (let n = 0; n < 4; n++) {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const p = c.getContext('2d')!;
      for (let i = 0; i < 46; i++) {
        const along = rnd() * 2 - 1;
        const r = size * (0.07 + rnd() * 0.11) * (1.15 - Math.abs(along) * 0.6);
        const x = size / 2 + along * size * 0.33;
        const y = size * 0.62 - rnd() * size * 0.27 * (1 - along * along);
        const fill = p.createRadialGradient(x, y, 0, x, y, r);
        fill.addColorStop(0, 'rgba(255,255,255,0.95)');
        fill.addColorStop(0.55, 'rgba(255,255,255,0.6)');
        fill.addColorStop(1, 'rgba(255,255,255,0)');
        p.fillStyle = fill;
        p.fillRect(0, 0, size, size);
      }
      p.globalCompositeOperation = 'source-atop';
      const shade = p.createLinearGradient(0, size * 0.3, 0, size * 0.78);
      shade.addColorStop(0, 'rgba(255,255,255,0)');
      shade.addColorStop(1, 'rgba(176,186,238,0.75)');
      p.fillStyle = shade;
      p.fillRect(0, 0, size, size);
      g.drawImage(c, (n % 2) * size, Math.floor(n / 2) * size);
    }
  });

type Puff = [x: number, y: number, z: number, size: number];

/** Every cloud in one draw call: cards that always face the camera. */
export function buildClouds(small: boolean, mist: ReadonlyArray<Puff>) {
  const rnd = random(77);
  const at: number[] = [];
  const shape: number[] = [];
  const add = (x: number, y: number, z: number, size: number) => {
    at.push(x, y, z);
    shape.push(size * 1.9, size * 1.3, Math.floor(rnd() * 4));
  };
  const bank = (
    count: number,
    from: number,
    to: number,
    y: number,
    spread: number,
    size: number
  ) => {
    for (let i = 0; i < count; i++) {
      const a = rnd() * 360;
      const [x, z] = polar(a, from + rnd() * (to - from));
      add(x, y + (rnd() - 0.5) * spread, z, size * (0.6 + rnd() * 0.8));
    }
  };
  bank(small ? 60 : 110, 40, 230, -38, 12, 34);
  bank(small ? 16 : 30, 66, 150, -14, 12, 20);
  bank(small ? 16 : 34, 150, 250, 44, 34, 34);
  mist.forEach((p) => add(...p));

  const plane = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = plane.index;
  g.setAttribute('position', plane.attributes.position);
  g.setAttribute('uv', plane.attributes.uv);
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 3));
  g.setAttribute('shape', new THREE.InstancedBufferAttribute(new Float32Array(shape), 3));
  const uniforms = {
    map: { value: cloudSheet() },
    tint: { value: new THREE.Color() },
    haze: { value: new THREE.Color() },
    opacity: { value: 0.9 },
  };
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec3 at; attribute vec3 shape; varying vec2 vUv; varying float vDepth;
        void main() {
          vUv = (uv + vec2(mod(shape.z, 2.0), floor(shape.z / 2.0))) * 0.5;
          vec4 p = modelViewMatrix * vec4(at, 1.0);
          p.xy += position.xy * shape.xy;
          vDepth = -p.z;
          gl_Position = projectionMatrix * p;
        }`,
      // Clouds melt into the haze far away, and thin out right in front of the camera.
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; uniform vec3 haze;
        uniform float opacity; varying vec2 vUv; varying float vDepth;
        void main() {
          vec4 c = texture2D(map, vUv);
          vec3 colour = mix(c.rgb * tint, haze, smoothstep(150.0, 430.0, vDepth) * 0.7);
          gl_FragColor = vec4(colour, c.a * opacity * smoothstep(8.0, 40.0, vDepth));
          #include <colorspace_fragment>
        }`,
    })
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/* ------------------------------- Waterfalls ------------------------------- */

type Fall = { x: number; y: number; z: number; ry: number; width: number; drop: number };

const streaks = () =>
  paint(128, 512, (g, w, h) => {
    const rnd = random(5);
    g.fillStyle = 'rgba(120,208,246,0.72)';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      const [x, y, long] = [rnd() * w, rnd() * h, 40 + rnd() * 170];
      const wide = 1 + rnd() * 5;
      // Drawn twice, so the pattern meets itself where it repeats.
      for (const top of [y, y - h]) {
        const fill = g.createLinearGradient(0, top, 0, top + long);
        fill.addColorStop(0, 'rgba(255,255,255,0)');
        fill.addColorStop(0.5, `rgba(255,255,255,${0.35 + rnd() * 0.6})`);
        fill.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = fill;
        g.fillRect(x, top, wide, long);
      }
    }
  });

/** Thin sheets of water spilling from the fountain's bowl into its pool. */
const curtains = () =>
  ([[2.5, 3.84, 3.15, 0.86, 6]] as const).map(([r1, y1, r2, y2, repeat]) => {
    const profile = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return new THREE.Vector2(r1 + (r2 - r1) * Math.sqrt(t), y1 + (y2 - y1) * t);
    });
    const g = new THREE.LatheGeometry(profile, 48);
    const uv = g.attributes.uv;
    const colours = new Float32Array(uv.count * 4);
    for (let i = 0; i < uv.count; i++) {
      const t = uv.getY(i);
      uv.setXY(i, uv.getX(i) * repeat, 1 - (t * (y1 - y2)) / 6);
      colours.set([1, 1, 1, 0.5 - t * 0.2], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colours, 4));
    return g;
  });

/** The white column that rises from the middle of the bowl. */
function plume() {
  const g = new THREE.LatheGeometry(
    [
      [0.02, 6.3],
      [0.1, 6.05],
      [0.2, 5.4],
      [0.3, 4.6],
      [0.44, 3.76],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    16
  );
  const uv = g.attributes.uv;
  const colours = new Float32Array(uv.count * 4);
  for (let i = 0; i < uv.count; i++) {
    const t = uv.getY(i);
    uv.setY(i, 1 - t * 0.4);
    colours.set([1, 1, 1, 0.55 + 0.3 * Math.sin(t * Math.PI)], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  return g;
}

/** Water that leaves the edge at speed, bends over and thins into mist. */
function buildFalls(falls: ReadonlyArray<Fall>) {
  const texture = streaks();
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ribbons = falls.flatMap(({ x, y, z, ry, width, drop }) =>
    [0, 1].map((layer) => {
      const g = new THREE.PlaneGeometry(width, drop, 6, 18);
      const p = g.attributes.position;
      const uv = g.attributes.uv;
      const colours = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) {
        const t = 1 - uv.getY(i);
        const spread = 1 - 0.16 * Math.sin(t * Math.PI) + layer * 0.12;
        p.setXYZ(
          i,
          p.getX(i) * spread,
          -drop * t + 0.06,
          Math.sqrt(t) * (1.5 + drop * 0.05) - layer * 0.22 * Math.min(1, t * 5) - 0.2
        );
        uv.setXY(i, uv.getX(i) * (width / 4) + layer * 0.37, 1 - (t * drop) / 14 + layer * 0.3);
        const edge = Math.min(1, t * 9 + 0.3) * (1 - THREE.MathUtils.smoothstep(t, 0.55, 1));
        colours.set([1, 1, 1, edge], i * 4);
      }
      g.setAttribute('color', new THREE.BufferAttribute(colours, 4));
      return g.rotateY(ry).translate(x, y, z);
    })
  );
  const sheets = [...ribbons, ...curtains(), plume()];
  const mesh = new THREE.Mesh(mergeGeometries(sheets), material);
  sheets.forEach((g) => g.dispose());
  mesh.renderOrder = 1;
  return { mesh, texture, material };
}

/* --------------------------------- Islets --------------------------------- */

type Islet = {
  at: readonly [number, number, number];
  radius: number;
  /** What stands on it. */
  top: 'rotunda' | 'grove';
  /** Degrees; which way its water falls. */
  falls: number[];
};
const ISLETS: Islet[] = [
  { at: [-84, 2, -84], radius: 15, top: 'rotunda', falls: [28] },
  { at: [80, 7, -86], radius: 16, top: 'rotunda', falls: [-24] },
  { at: [-128, 14, -128], radius: 19, top: 'rotunda', falls: [36] },
  { at: [22, -2, -142], radius: 13, top: 'grove', falls: [4] },
  { at: [142, 4, -30], radius: 13, top: 'rotunda', falls: [-62] },
  { at: [-138, -4, -8], radius: 11, top: 'grove', falls: [70] },
  { at: [-52, 10, -178], radius: 15, top: 'rotunda', falls: [14] },
];

function rotunda(s: number) {
  const k = new Kit();
  k.cyl('stone', s * 0.46, s * 0.5, 0.7, 0, 0, 0, 32);
  for (let i = 0; i < 10; i++) {
    const [x, z] = polar(i * 36, s * 0.36);
    k.cyl('trim', 0.26, 0.32, s * 0.42, x, 0.6, z, 10);
  }
  k.cyl('glass', s * 0.24, s * 0.24, s * 0.4, 0, 0.6, 0, 24);
  k.cyl('trim', s * 0.44, s * 0.42, 0.6, 0, 0.5 + s * 0.42, 0, 32);
  k.dome('dome', s * 0.38, 0, 1 + s * 0.42, 0, 0.92);
  return k.cyl('trim', 0.08, 0.16, s * 0.2, 0, s * 0.79 + 0.8, 0, 8);
}

/** Small floating islands beyond the city, each with a waterfall of its own. */
export function* buildIslets(
  cityFalls: ReadonlyArray<number>,
  foliage: Foliage
): Steps<{ group: THREE.Group; water: ReturnType<typeof buildFalls>; mist: Puff[] }> {
  const k = new Kit();
  const violet: Plant[] = [];
  const green: Plant[] = [];
  const rnd = random(613);
  const falls: Fall[] = cityFalls.map((a) => {
    const [x, z] = polar(a, ISLAND_RADIUS + 0.1);
    return { x, y: 0.05, z, ry: rad(a), width: 3.1, drop: 28 };
  });
  for (const { at, radius, top, falls: turns } of ISLETS) {
    const [x, y, z] = at;
    const scale = radius / ISLAND_RADIUS;
    const base = rock();
    base.scale(scale, scale * 1.7, scale);
    const cliff = new Kit();
    cliff.add(base, 'crag', x, y, z, rnd() * 6);
    k.place(boxed(cliff), 0, 0, 0);
    const lawn = new THREE.CylinderGeometry(radius, radius * 0.97, 0.9, 40);
    k.add(planar(lawn, 9), 'lawn', x, y - 0.45, z);
    if (top === 'rotunda') k.place(rotunda(radius), x, y, z - radius * 0.12);
    const count = top === 'grove' ? 17 : 11;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 360 + rnd() * 14;
      if (turns.some((f) => Math.abs(((a - f + 540) % 360) - 180) < 24)) continue;
      const [tx, tz] = polar(a, radius * (top === 'grove' ? 0.3 + rnd() * 0.55 : 0.74));
      const s = 0.9 + rnd() * 0.8;
      (rnd() > 0.6 ? violet : green).push({ x: x + tx, y, z: z + tz, s: s * 0.8 });
    }
    for (const a of turns) {
      const [px, pz] = polar(a, radius * 0.66);
      k.cyl('water', radius * 0.2, radius * 0.2, 0.1, x + px, y + 0.02, z + pz, 24);
      const [cx, cz] = polar(a, radius * 0.86);
      k.box('water', radius * 0.2, 0.1, radius * 0.32, x + cx, y + 0.03, z + cz, rad(a));
      const [ex, ez] = polar(a, radius);
      falls.push({
        x: x + ex,
        y: y + 0.08,
        z: z + ez,
        ry: rad(a),
        width: radius * 0.2,
        drop: radius * 1.9,
      });
    }
    yield;
  }
  const group = new THREE.Group();
  group.add(...(yield* raise(k)).children, foliage.plant('farViolet', violet, false));
  yield;
  group.add(foliage.plant('farGreen', green, false));
  // Too far away to need shadows of their own.
  group.children.forEach((o) => (o.castShadow = o.receiveShadow = false));
  const water = buildFalls(falls);
  // A little mist where each fall breaks up.
  const mist = falls.flatMap(({ x, y, z, ry, width, drop }): Puff[] =>
    [0, 1, 2].map((i) => [
      x + Math.sin(ry) * (2 + i) + (i - 1) * width * 0.6,
      y - drop * (0.86 + i * 0.05),
      z + Math.cos(ry) * (2 + i),
      width * (1.9 + i * 0.5),
    ])
  );
  return { group, water, mist };
}

/* ------------------------------ Sun and moon ------------------------------ */

const lightSprite = (size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) => {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: paint(256, 256, draw),
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  sprite.scale.setScalar(size);
  return sprite;
};
const halo = (g: CanvasRenderingContext2D, s: number, stops: Array<[number, string]>) => {
  const fill = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  stops.forEach(([at, colour]) => fill.addColorStop(at, colour));
  g.fillStyle = fill;
  g.fillRect(0, 0, s, s);
};

export function buildLuminaries() {
  const sun = lightSprite(190, (g, s) =>
    halo(g, s, [
      [0, 'rgba(255,255,255,1)'],
      [0.1, 'rgba(255,253,240,1)'],
      [0.16, 'rgba(255,240,200,0.55)'],
      [0.5, 'rgba(255,224,190,0.14)'],
      [1, 'rgba(255,220,190,0)'],
    ])
  );
  const moon = lightSprite(150, (g, s) => {
    halo(g, s, [
      [0, 'rgba(196,212,255,0.75)'],
      [0.3, 'rgba(170,190,255,0.28)'],
      [1, 'rgba(150,170,255,0)'],
    ]);
    const r = s * 0.17;
    const disc = g.createRadialGradient(s * 0.45, s * 0.44, 0, s / 2, s / 2, r);
    disc.addColorStop(0, '#ffffff');
    disc.addColorStop(1, '#d9e0ff');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(s / 2, s / 2, r, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(150,165,225,0.35)';
    for (const [x, y, c] of [
      [0.45, 0.45, 0.035],
      [0.55, 0.52, 0.05],
      [0.47, 0.58, 0.028],
      [0.56, 0.42, 0.02],
    ]) {
      g.beginPath();
      g.arc(s * x, s * y, s * c, 0, 7);
      g.fill();
    }
  });
  moon.position.set(-0.34, 0.3, -0.89).multiplyScalar(470);
  return { sun, moon };
}
