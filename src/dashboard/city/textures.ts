/** Surface textures drawn in code: curtain walls, roof tiles, shop windows, signs and ground. */
import * as THREE from 'three';
import { random } from '../../city3d/landscape';
import { material } from '../../city3d/materials';
import type { Assets } from './assets';
import type { Steps } from '../steps';
import { dressStone } from './surfaces';

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

/** A texture drawn on a canvas. */
export function paint(w: number, h: number, draw: Draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const speckle = (
  g: CanvasRenderingContext2D,
  s: number,
  seed: number,
  colours: string[],
  n: number,
  r: number
) => {
  const rnd = random(seed);
  for (let i = 0; i < n; i++) {
    g.fillStyle = colours[Math.floor(rnd() * colours.length)];
    g.globalAlpha = 0.25 + rnd() * 0.4;
    g.fillRect(rnd() * s, rnd() * s, r * (0.5 + rnd()), r * (0.5 + rnd()));
  }
  g.globalAlpha = 1;
};

/** Eight by eight panes; `lit` draws only the windows that glow after dark. */
const curtain = (lit: boolean) =>
  paint(512, 512, (g, s) => {
    const rnd = random(404);
    const cell = s / 8;
    g.fillStyle = lit ? '#000' : '#eef5ff';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const n = rnd();
        const on = rnd() > 0.52;
        if (lit) {
          if (!on) continue;
          g.fillStyle = n > 0.3 ? '#ffd79a' : '#9fe4ff';
          g.globalAlpha = 0.55 + n * 0.45;
          g.fillRect(x * cell + 5, y * cell + 7, cell - 10, cell - 14);
          g.globalAlpha = 1;
          continue;
        }
        const pane = g.createLinearGradient(0, y * cell, 0, (y + 1) * cell);
        pane.addColorStop(0, n > 0.7 ? '#a9dcec' : '#7fc0de');
        pane.addColorStop(1, n > 0.4 ? '#4d8db8' : '#5fa6cc');
        g.fillStyle = pane;
        g.fillRect(x * cell + 3, y * cell + 5, cell - 6, cell - 10);
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.fillRect(x * cell + 3, y * cell + 5, (cell - 6) * 0.4, cell - 10);
      }
  });

/** Rounded roof tiles in overlapping rows, two metres to a side. */
const tiles = (base: string) =>
  paint(256, 256, (g, s) => {
    const rnd = random(88);
    const colour = new THREE.Color();
    const rows = 7;
    const across = 6;
    const [w, h] = [s / across, s / rows];
    colour.set(base).multiplyScalar(0.45);
    g.fillStyle = colour.getStyle();
    g.fillRect(0, 0, s, s);
    // Upper rows lie over lower ones, so draw from the eaves up.
    for (let r = rows; r >= -1; r--)
      for (let c = -1; c <= across; c++) {
        const x = (c + (r % 2 ? 0.5 : 0)) * w;
        const y = r * h;
        colour.set(base).offsetHSL((rnd() - 0.5) * 0.012, 0, (rnd() - 0.5) * 0.07);
        g.fillStyle = 'rgba(12,8,60,0.35)';
        g.beginPath();
        g.roundRect(x + 1, y - h * 0.3, w - 2, h * 1.38, [0, 0, w / 2, w / 2]);
        g.fill();
        g.fillStyle = colour.getStyle();
        g.beginPath();
        g.roundRect(x + 1.5, y - h * 0.3, w - 3, h * 1.26, [0, 0, w / 2, w / 2]);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.14)';
        g.fillRect(x + w * 0.24, y + h * 0.15, w * 0.14, h * 0.5);
      }
  });

const lawn = () =>
  paint(512, 512, (g, s) => {
    g.fillStyle = '#7f9c62';
    g.fillRect(0, 0, s, s);
    speckle(g, s, 21, ['#6d8c54', '#93ab72', '#61804b', '#a6b880', '#8a8f5e'], 9000, 6);
  });

/** Close-clipped leaves, for hedges and topiary. */
const hedge = () =>
  paint(256, 256, (g, s) => {
    const rnd = random(52);
    g.fillStyle = '#2c4a24';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const [x, y, r] = [rnd() * s, rnd() * s, 3 + rnd() * 5];
      g.fillStyle = `hsl(${92 + rnd() * 22} ${32 + rnd() * 16}% ${16 + (i / 2600) * 24 + rnd() * 8}%)`;
      const turn = rnd() * 6;
      // Drawn again across the edges, so the sheet repeats without a seam.
      for (const dx of [0, x < 9 ? s : x > s - 9 ? -s : 0])
        for (const dy of [0, y < 9 ? s : y > s - 9 ? -s : 0]) {
          g.beginPath();
          g.ellipse(x + dx, y + dy, r, r * 0.45, turn, 0, 7);
          g.fill();
        }
    }
  });

/* ---------------------------------- Signs --------------------------------- */

const NAVY = '#141f63';
const SIGNS = {
  cafe: ['CORNER COFFEE', '#7a3f5e'],
  grocery: ['GREEN BASKET', '#1f6b57'],
  university: ['CHRONOVILLE UNIVERSITY', NAVY],
  office: ['CIVIC OFFICES', NAVY],
  tower: ['SKYLINE TOWER', NAVY],
  hospital: ['LAKESIDE HOSPITAL', '#c23f78'],
  northstar: ['NORTHSTAR LABS', '#4a2fb0'],
  skylight: ['SKYLIGHT UNIVERSITY', '#4a2fb0'],
  lotus: ['LOTUS HOSPITAL', '#c23f78'],
  station: ['FALLS GARDEN', NAVY],
  plot: ['OPEN PLOT', NAVY],
} as const;
export type SignName = keyof typeof SIGNS;
const SIGN_ROWS = 16;

const drawSigns: Draw = (g, w, h) => {
  const row = h / SIGN_ROWS;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  Object.values(SIGNS).forEach(([text, plate], i) => {
    g.fillStyle = plate;
    g.fillRect(0, i * row, w, row);
    g.fillStyle = '#fff';
    let size = row * 0.56;
    do g.font = `800 ${size}px Manrope, sans-serif`;
    while (g.measureText(text).width > w * 0.88 && (size -= 1) > 8);
    g.fillText(text, w / 2, (i + 0.54) * row);
  });
};

/** A flat sign eight times as wide as it is tall, facing +z. */
export function signPlane(name: SignName, width: number) {
  const g = new THREE.PlaneGeometry(width, width / 8);
  const i = Object.keys(SIGNS).indexOf(name);
  const uv = g.attributes.uv;
  for (let v = 0; v < 4; v++) uv.setY(v, 1 - (i + 1 - uv.getY(v)) / SIGN_ROWS);
  return g;
}

/* ------------------------------ Shop interiors ----------------------------- */

const ROOMS = ['cafe', 'shop', 'lobby', 'class', 'home'] as const;
export type Room = (typeof ROOMS)[number];
const GOODS = ['#ff8f6b', '#ffd36e', '#7fd48a', '#ff96b8', '#7fc8f5', '#b49aff'];

const drawRooms: Draw = (g, w, h) => {
  const s = w / ROOMS.length;
  const rnd = random(63);
  ROOMS.forEach((room, i) => {
    g.save();
    g.beginPath();
    g.rect(i * s, 0, s, h);
    g.clip();
    g.translate(i * s, 0);
    const wall = g.createLinearGradient(0, 0, 0, h);
    const [top, low] = {
      cafe: ['#fff0cf', '#f0bd84'],
      shop: ['#f3fbe8', '#a9d8c0'],
      lobby: ['#e6f3ff', '#9fbfe6'],
      class: ['#f3e9ff', '#b9a4e6'],
      home: ['#fff0d6', '#e8b99b'],
    }[room];
    wall.addColorStop(0, top);
    wall.addColorStop(1, low);
    g.fillStyle = wall;
    g.fillRect(0, 0, s, h);
    const shelf = (y: number, x0: number, x1: number, size: number) => {
      for (let x = x0; x < x1; x += size * 1.15) {
        g.fillStyle = GOODS[Math.floor(rnd() * GOODS.length)];
        const tall = size * (0.7 + rnd() * 0.6);
        if (rnd() > 0.45) g.fillRect(x, y - tall, size * 0.86, tall);
        else {
          g.beginPath();
          g.arc(x + size / 2, y - size / 2, size / 2, 0, 7);
          g.fill();
        }
      }
      g.fillStyle = '#7a4f45';
      g.fillRect(x0 - 6, y, x1 - x0 + 8, 6);
    };
    if (room === 'cafe') {
      shelf(h * 0.42, s * 0.08, s * 0.92, 13);
      shelf(h * 0.6, s * 0.08, s * 0.92, 13);
      g.fillStyle = '#8a5548';
      g.fillRect(0, h * 0.8, s, h * 0.2);
      g.fillStyle = '#fff3df';
      g.fillRect(0, h * 0.77, s, h * 0.04);
    } else if (room === 'shop') {
      for (const y of [0.3, 0.49, 0.68, 0.87]) shelf(h * y, s * 0.06, s * 0.93, 22);
    } else if (room === 'lobby') {
      g.fillStyle = '#ffffff';
      g.fillRect(s * 0.28, h * 0.6, s * 0.46, h * 0.24);
      g.fillStyle = '#00c9e6';
      g.fillRect(s * 0.28, h * 0.6, s * 0.46, h * 0.03);
      for (const x of [0.12, 0.88]) {
        g.fillStyle = '#4f9a6c';
        g.beginPath();
        g.ellipse(s * x, h * 0.56, s * 0.07, h * 0.15, 0, 0, 7);
        g.fill();
        g.fillStyle = '#fff';
        g.fillRect(s * x - 12, h * 0.7, 24, h * 0.13);
      }
    } else if (room === 'home') {
      // A picture, a sofa with cushions, a plant and curtains.
      g.fillStyle = '#fff';
      g.fillRect(s * 0.36, h * 0.24, s * 0.28, h * 0.2);
      g.fillStyle = '#7fc8f5';
      g.fillRect(s * 0.38, h * 0.26, s * 0.24, h * 0.16);
      g.fillStyle = '#6fbf8a';
      g.fillRect(s * 0.38, h * 0.35, s * 0.24, h * 0.07);
      g.fillStyle = '#5b78d6';
      g.beginPath();
      g.roundRect(s * 0.24, h * 0.58, s * 0.52, h * 0.26, 16);
      g.fill();
      g.fillStyle = '#7391ea';
      g.fillRect(s * 0.3, h * 0.7, s * 0.4, h * 0.09);
      g.fillStyle = '#ff96b8';
      g.fillRect(s * 0.33, h * 0.62, s * 0.1, h * 0.1);
      g.fillStyle = '#ffd36e';
      g.fillRect(s * 0.57, h * 0.62, s * 0.1, h * 0.1);
      g.fillStyle = 'rgba(255,255,255,0.92)';
      for (const x of [0, 0.86]) g.fillRect(s * x, 0, s * 0.14, h);
      g.fillStyle = 'rgba(200,180,230,0.5)';
      for (const x of [0.03, 0.08, 0.89, 0.94]) g.fillRect(s * x, 0, s * 0.02, h);
    } else {
      g.fillStyle = '#2f5d5a';
      g.fillRect(s * 0.16, h * 0.2, s * 0.68, h * 0.32);
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = 4;
      for (const y of [0.28, 0.36, 0.43]) {
        g.beginPath();
        g.moveTo(s * 0.22, h * y);
        g.lineTo(s * (0.5 + rnd() * 0.25), h * y);
        g.stroke();
      }
      g.fillStyle = '#8a5548';
      for (const x of [0.1, 0.42, 0.74]) g.fillRect(s * x, h * 0.72, s * 0.18, h * 0.05);
    }
    // Pendant lamps, then the sheen of the glass in front of it all.
    for (const x of [0.2, 0.5, 0.8]) {
      const glow = g.createRadialGradient(s * x, h * 0.14, 0, s * x, h * 0.14, 46);
      glow.addColorStop(0, 'rgba(255,248,214,1)');
      glow.addColorStop(0.2, 'rgba(255,238,180,0.7)');
      glow.addColorStop(1, 'rgba(255,230,160,0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, s, h * 0.5);
    }
    g.fillStyle = 'rgba(255,255,255,0.2)';
    g.beginPath();
    g.moveTo(s * 0.08, 0);
    g.lineTo(s * 0.36, 0);
    g.lineTo(s * 0.02, h);
    g.lineTo(-s * 0.26, h);
    g.fill();
    g.restore();
  });
};

/** A window onto a furnished room, facing +z. */
export function roomPlane(room: Room, w: number, h: number) {
  const g = new THREE.PlaneGeometry(w, h);
  const i = ROOMS.indexOf(room);
  const uv = g.attributes.uv;
  // Show the room at its own proportions and crop what does not fit.
  const across = Math.min(1, w / h) * 0.98;
  const up = Math.min(1, h / w) * 0.98;
  for (let v = 0; v < 4; v++)
    uv.setXY(v, (i + 0.5 + (uv.getX(v) - 0.5) * across) / ROOMS.length, 0.01 + uv.getY(v) * up);
  return g;
}

/** The same room behind an arched window standing on y = 0. */
export function roomArch(room: Room, w: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 10);
  const i = ROOMS.indexOf(room);
  const p = g.attributes.position;
  for (let v = 0; v < p.count; v++)
    g.attributes.uv.setXY(
      v,
      (i + 0.5 + (p.getX(v) / h) * 0.98) / ROOMS.length,
      0.01 + (p.getY(v) / h) * 0.98
    );
  return g;
}

/* ---------------------------------- Setup --------------------------------- */

/** Adds maps and colours to a fresh set of shared materials. */
export function* dressMaterials(assets: Assets): Steps {
  const glow = (
    name: 'curtain' | 'sign' | 'interior',
    map: THREE.Texture,
    lit: THREE.Texture = map
  ) => {
    const m = material(name);
    m.map = map;
    m.emissive.set('#ffffff');
    m.emissiveMap = lit;
    m.emissiveIntensity = 0;
  };
  const panes = curtain(false);
  yield;
  glow('curtain', panes, curtain(true));
  yield;
  glow('interior', paint(ROOMS.length * 256, 256, drawRooms));
  yield;
  const signs = paint(1024, 2048, drawSigns);
  glow('sign', signs);
  // Letters are drawn again if the page's typeface was still on its way.
  void document.fonts?.load('800 40px Manrope').then(() => {
    const c = signs.image as HTMLCanvasElement;
    drawSigns(c.getContext('2d')!, c.width, c.height);
    signs.needsUpdate = true;
  });
  yield;
  // Sunlit limestone, slate and clay: quieter than the city preview's colours.
  const tone = {
    wallShade: '#e6dccd',
    trim: '#f7f1e6',
    deck: '#e9e1d4',
    roofBlue: '#5b7f9c',
    roofViolet: '#83709c',
    awningPink: '#e59ac3',
    awningCyan: '#74bcc4',
    banner: '#4a5fa8',
    garden: '#62964f',
    dome: '#6fa3cf',
    wood: '#8a6350',
    window: '#51707f',
    lawn: '#c8d3a4',
    turf: '#7f9a5c',
    door: '#3b3350',
  } as const;
  for (const [name, color] of Object.entries(tone))
    material(name as keyof typeof tone).color.set(color);
  material('lawn').map = lawn();
  yield;
  material('hedge').map = hedge();
  yield;
  material('hedge').color.set('#ffffff');
  material('tileBlue').map = tiles('#7f93a8');
  material('tileViolet').map = tiles('#b48a78');
  dressStone(assets);
}

/** Light behind the windows and signs, from 0 (day) to 1 (night). */
export function lightWindows(night: number) {
  material('curtain').emissiveIntensity = Math.max(0, night - 0.15) * 1.15;
  material('interior').emissiveIntensity = 0.22 + night * 0.85;
  material('sign').emissiveIntensity = 0.1 + night * 0.8;
}

/** A rectangle that fades out towards its edges, for the shade where a building meets the ground. */
export const softPatch = () =>
  paint(128, 128, (g, s) => {
    const image = g.createImageData(s, s);
    const fade = (n: number) => Math.min(1, (0.5 - Math.abs(n / (s - 1) - 0.5)) / 0.2);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const v = fade(x) * fade(y);
        image.data.set([255, 255, 255, 255 * v * v * (3 - 2 * v)], (y * s + x) * 4);
      }
    g.putImageData(image, 0, 0);
  });

/** Lays a texture flat over the ground, repeating every `size` metres. */
export function planar(g: THREE.BufferGeometry, size: number) {
  const p = g.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / size;
    uv[i * 2 + 1] = p.getZ(i) / size;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
