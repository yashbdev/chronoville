/**
 * The buildings a visitor can put up: a residence, a library and a clinic. Each is made to fit the
 * plot it goes on, with its front wall where that plot's doorway is, so that people reach the door
 * by the same path whatever stands there.
 */
import * as THREE from 'three';
import { Kit } from '../../city3d/architecture';
import { material } from '../../city3d/materials';
import type { Model } from '../sim/growth';
import { Face, balustrade, chimney, cross, dormer, gable, glassBox, topiary } from './buildings';
import { DOORWAYS, cutDoorway, type Doorway } from './doorways';
import type { PlaceId } from './map';
import { paint, type Room } from './textures';

type Own = {
  height: number;
  room: Room;
  plate: string;
  /** Width, height and distance in front of the wall of the board with the visitor's name for it. */
  sign: readonly [number, number, number];
  build: (front: number, edge: number) => Kit;
};

/** The plinth, whose front edge is where the plot's step begins. */
const plinth = (k: Kit, w: number, edge: number) => k.box('stone', w, 0.24, edge * 2, 0, 0, 0);

/** A slab over the door for the name to stand on. */
function porch(k: Kit, front: number, w: number, reach: number) {
  k.rounded('trim', w, 0.28, reach, 0, 3.3, front + reach / 2 - 0.1);
  k.box('cyan', w - 0.2, 0.05, 0.06, 0, 3.27, front + reach - 0.1);
}

/** Three floors of flats under a tiled roof, with balconies on the square. */
function residence(front: number, edge: number) {
  const k = new Kit();
  const [w, d] = [10.4, front * 2];
  plinth(k, 11.2, edge);
  k.rounded('villa', w, 3.5, d, 0, 0.1, 0).box('trim', w + 0.3, 0.22, d + 0.3, 0, 3.5, 0);
  k.rounded('plasterPeach', w, 5.6, d, 0, 3.7, 0);
  k.box('trim', w + 0.2, 0.16, d + 0.2, 0, 6.35, 0).box('trim', w + 0.4, 0.26, d + 0.4, 0, 9.2, 0);
  const face = new Face(k, 0, front);
  for (const x of [-3.5, 3.5]) face.glazing('home', x, 0.7, 2.7, 2.2, 2, 'teak');
  for (const y of [4.1, 6.9]) {
    face.window(0, y + 0.25, 1.3, 1.5, { box: true });
    for (const x of [-3.4, 3.4]) {
      // A glazed door onto the balcony, and a rail with flowers along it.
      face.glazing('home', x, y, 2.3, 1.95, 1);
      face.box('trim', 3.2, 0.14, 1, x, y - 0.24, 0.5);
      face.box('rail', 3.1, 0.06, 0.06, x, y + 0.66, 0.95);
      for (let i = 0; i <= 8; i++)
        face.box('rail', 0.04, 0.78, 0.04, x - 1.52 + i * 0.38, y - 0.1, 0.95);
      for (const side of [-1, 1])
        face.box('rail', 0.05, 0.06, 0.95, x + side * 1.52, y + 0.66, 0.5);
      face.box('wood', 2.2, 0.24, 0.3, x, y - 0.1, 0.76);
      for (let i = 0; i < 6; i++)
        face.add(
          new THREE.SphereGeometry(0.17, 8, 6),
          i % 2 ? 'awningPink' : 'hedge',
          x - 0.95 + i * 0.38,
          y + 0.22,
          0.76
        );
    }
  }
  for (const side of [-1, 1]) {
    const wall = new Face(k, (side * Math.PI) / 2, w / 2);
    for (const x of [-1.4, 1.4]) {
      wall.window(x, 1, 1, 1.7);
      for (const y of [4.4, 7.15]) wall.window(x, y, 0.95, 1.5, { shutters: 'roofBlue' });
    }
  }
  const back = new Face(k, Math.PI, front);
  for (const x of [-3.6, -1.2, 1.2, 3.6])
    for (const y of [1.1, 4.4, 7.15]) back.window(x, y, 1, 1.5);
  k.place(gable({ w, d, h: 2.3, tile: 'tileBlue', wall: 'plasterPeach', over: 0.4 }), 0, 9.4, 0);
  for (const x of [-2.9, 0, 2.9])
    k.place(dormer('tileBlue', 'plasterPeach'), x, 9.75, front - 1.35, 0, 0.82);
  chimney(k, -4, 10.4, -0.9, 2.2);
  chimney(k, 4, 10.4, -0.9, 2.2);
  porch(k, front, 4.2, 1.5);
  for (const x of [-2, 2]) topiary(k, x, front + 1.15, 0, 0.8);
  return k;
}

/** Reading rooms on either side of a portico, under a dome with a lantern on top. */
function library(front: number, edge: number) {
  const k = new Kit();
  const [w, d] = [10.6, front * 2];
  plinth(k, 11.2, edge);
  k.box('ashlar', w + 0.2, 0.6, d + 0.1, 0, 0.1, 0);
  k.rounded('villa', w, 5.3, d, 0, 0.1, 0);
  k.box('trim', w + 0.3, 0.2, d + 0.3, 0, 4.7, 0).box('trim', w + 0.5, 0.28, d + 0.5, 0, 5.25, 0);
  balustrade(k, w - 0.1, d - 0.1, 5.5);
  const face = new Face(k, 0, front);
  for (const x of [-4, 4]) {
    face.archway('class', x, 0.95, 1.7, 3.2, 'teak');
    face.box('gilt', 1.5, 0.07, 0.1, x, 4.42, 0.06);
  }
  for (const side of [-1, 1]) {
    const wall = new Face(k, (side * Math.PI) / 2, w / 2);
    for (const x of [-1.5, 1.5]) wall.archway('class', x, 0.95, 1.3, 3);
  }
  const back = new Face(k, Math.PI, front);
  for (const x of [-4, -2, 0, 2, 4]) back.window(x, 1.4, 1.1, 2.6, { arch: true });
  // The portico: a pediment on four columns, clear of the doorway.
  const out = front + 1.35;
  for (const x of [-2.35, -1.75, 1.75, 2.35]) {
    k.cyl('trim', 0.17, 0.21, 3.15, x, 0.24, out, 16);
    k.box('trim', 0.5, 0.16, 0.5, x, 0.1, out).box('trim', 0.46, 0.14, 0.46, x, 3.34, out);
  }
  k.box('trim', 5.4, 0.86, 1.9, 0, 3.46, front + 0.8);
  const pediment = new THREE.Shape([
    new THREE.Vector2(-2.95, 0),
    new THREE.Vector2(2.95, 0),
    new THREE.Vector2(0, 1.25),
  ]);
  k.add(
    new THREE.ExtrudeGeometry(pediment, { depth: 2, bevelEnabled: false }),
    'trim',
    0,
    4.32,
    front - 0.15
  );
  k.cyl('gilt', 0.3, 0.3, 0.05, 0, 0, 0, 20);
  const seal = new THREE.CylinderGeometry(0.3, 0.3, 0.06, 24).rotateX(Math.PI / 2);
  k.add(seal, 'gilt', 0, 4.78, front + 1.88);
  // The round reading room above.
  k.cyl('villa', 2.35, 2.45, 1.9, 0, 5.4, 0, 40).cyl('trim', 2.65, 2.65, 0.24, 0, 7.2, 0, 40);
  for (let i = 0; i < 12; i++)
    new Face(k, (i / 12) * Math.PI * 2, 2.38).window(0, 5.95, 0.62, 1, { arch: true, plain: true });
  k.dome('dome', 2.4, 0, 7.4, 0, 0.82);
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.TorusGeometry(2.42, 0.05, 6, 28, Math.PI).scale(1, 0.82, 1);
    k.add(rib, 'trim', 0, 7.4, 0, (i / 6) * Math.PI);
  }
  k.cyl('trim', 0.5, 0.6, 0.22, 0, 9.28, 0, 20).cyl('lantern', 0.34, 0.34, 0.7, 0, 9.5, 0, 14);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.cyl('trim', 0.05, 0.05, 0.72, Math.sin(a) * 0.42, 9.5, Math.cos(a) * 0.42, 6);
  }
  k.dome('dome', 0.52, 0, 10.2, 0, 0.9).cyl('gilt', 0.03, 0.05, 0.6, 0, 10.6, 0, 8);
  for (const x of [-3, 3]) topiary(k, x, front + 1.1, 0, 0.75);
  return k;
}

/** Light consulting rooms round a glazed waiting hall, with a garden on the roof. */
function clinic(front: number, edge: number) {
  const k = new Kit();
  const [w, d] = [10.6, front * 2];
  plinth(k, 11.2, edge);
  k.rounded('wall', w, 3.6, d, 0, 0.1, 0).rounded('trim', w + 0.4, 0.3, d + 0.4, 0, 3.6, 0);
  k.box('awningCyan', w + 0.42, 0.1, d + 0.42, 0, 3.62, 0);
  const face = new Face(k, 0, front);
  face.glazing('lobby', -3.5, 0.7, 2.9, 2.3, 3).glazing('lobby', 3.5, 0.7, 2.9, 2.3, 3);
  // Consulting rooms upstairs on one side, a tall glazed hall on the other.
  const [ux, uw, ud] = [-1.75, 6.6, d - 0.9];
  k.rounded('plasterSky', uw, 3, ud, ux, 3.9, -0.3).rounded(
    'trim',
    uw + 0.4,
    0.3,
    ud + 0.4,
    ux,
    6.85,
    -0.3
  );
  const upper = new Face(k, 0, ud / 2, ux, -0.3);
  for (const x of [-2.2, 0, 2.2]) upper.window(x, 4.65, 1.4, 1.45);
  const west = new Face(k, -Math.PI / 2, uw / 2, ux, -0.3);
  for (const x of [-1.2, 1.2]) west.window(x, 4.65, 1.1, 1.45);
  glassBox(k, 3.1, 5, d - 1.3, 3.3, 3.9, -0.3);
  for (const y of [5.5, 7.15]) k.box('trim', 3.24, 0.14, d - 1.16, 3.3, y, -0.3);
  k.rounded('trim', 3.5, 0.32, d - 0.9, 3.3, 8.85, -0.3);
  cross(new Face(k, 0, (d - 1.3) / 2, 3.3, -0.3), 1.5, 0, 6.5, 0.16);
  cross(new Face(k, Math.PI / 2, 1.55, 3.3, -0.3), 1.5, 0, 6.5, 0.16);
  // The roof garden.
  k.box('hedge', uw - 0.5, 0.14, ud - 0.5, ux, 7.1, -0.3);
  for (const [x, z, r] of [
    [-4, -1.2, 0.55],
    [-3.2, 0.7, 0.42],
    [-1.2, -0.9, 0.5],
    [0.4, 0.6, 0.46],
  ])
    k.add(new THREE.SphereGeometry(r, 12, 9), 'hedge', x, 7.45, z);
  k.box('teak', 1.5, 0.12, 0.45, -1.7, 7.5, 0.9);
  porch(k, front, 4.4, 1.7);
  for (const x of [-1.95, 1.95]) k.cyl('trim', 0.1, 0.12, 3.2, x, 0.1, front + 1.35, 12);
  for (const x of [-2.9, 2.9]) topiary(k, x, front + 1, 0, 0.85);
  return k;
}

const OWN: Record<Model, Own> = {
  residence: {
    height: 12.4,
    room: 'home',
    plate: '#7a4a3a',
    sign: [3.9, 3.62, 1.4],
    build: residence,
  },
  library: {
    height: 10.8,
    room: 'class',
    plate: '#141f63',
    sign: [4.6, 3.6, 1.76],
    build: library,
  },
  clinic: { height: 9.4, room: 'lobby', plate: '#1f7f8c', sign: [4.1, 3.62, 1.6], build: clinic },
};
export const ownHeight = (model: Model) => OWN[model].height;

/** Such a building's doorway stands on a flat wall, whatever was planned for the plot. */
const doorwayOf = (plot: PlaceId, model: Model): Doorway => ({
  ...DOORWAYS[plot]!,
  room: OWN[model].room,
  round: undefined,
});

export function ownKit(plot: PlaceId, model: Model) {
  const door = doorwayOf(plot, model);
  return cutDoorway(OWN[model].build(door.z, door.rise[1] + 0.05), door);
}

/** A board with the visitor's own name for the building, over the door. */
export function nameSign(plot: PlaceId, model: Model, name: string) {
  const { sign, plate } = OWN[model];
  const [w, y, out] = sign;
  const board = paint(1024, 128, (g, cw, ch) => {
    g.fillStyle = plate;
    g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = ch * 0.56;
    const text = name.toUpperCase();
    do g.font = `800 ${size}px Manrope, sans-serif`;
    while (g.measureText(text).width > cw * 0.9 && (size -= 1) > 8);
    g.fillText(text, cw / 2, ch * 0.54);
  });
  const paper = material('sign').clone();
  paper.map = paper.emissiveMap = board;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 8), paper);
  mesh.position.set(0, y + w / 16, DOORWAYS[plot]!.z + out + 0.02);
  return {
    mesh,
    /** As bright at night as the other signs. */
    light: () => (paper.emissiveIntensity = material('sign').emissiveIntensity),
    dispose() {
      board.dispose();
      paper.dispose();
    },
  };
}
