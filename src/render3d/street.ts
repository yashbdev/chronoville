/** The residents' street: who stands where, how they stroll and where the camera looks. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RESIDENTS, type ResidentId } from '../data/residents';
import { createCitizen, type Citizen } from './citizens';
import { LANE_Z, PAVEMENT_Z, buildNeighbourhood, lightNeighbourhood } from './neighbourhood';
import { buildVehicle } from './stills';
import { disposeScene } from './studio';

const SCALE = 2;
/** A stroll: so many seconds each way, so many of rest, and the distance walked. */
const WALK = 4.6;
const REST = 4.4;
const FAR = 6;
/** Sets off and stops gently, and keeps an even pace in between. */
const along = (t: number) => {
  const soft = 0.16;
  const top = 1 / (1 - soft);
  if (t < soft) return (top * t * t) / (2 * soft);
  if (t > 1 - soft) return 1 - (top * (1 - t) * (1 - t)) / (2 * soft);
  return top * (t - soft / 2);
};
/** Home position on the pavements, in the same order as RESIDENTS. */
const HOMES: ReadonlyArray<readonly [number, number]> = [
  [-17.5, PAVEMENT_Z.front],
  [-13.5, PAVEMENT_Z.back],
  [-9, PAVEMENT_Z.front],
  [-4.6, PAVEMENT_Z.back],
  [-0.5, PAVEMENT_Z.front],
  [4.2, PAVEMENT_Z.back],
  [8.4, PAVEMENT_Z.front],
  [12.8, PAVEMENT_Z.back],
  [17.2, PAVEMENT_Z.front],
  [20.5, PAVEMENT_Z.back],
];

export const OVERVIEW = { eye: new THREE.Vector3(0, 15.5, 50), look: new THREE.Vector3(0, 3.6, 3) };

/** Lights the given scene for the showcase and returns the clean-up. */
export function lightStreet(scene: THREE.Scene, gl: THREE.WebGLRenderer) {
  const before = scene.children.length;
  const pmrem = new THREE.PMREMGenerator(gl);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  lightNeighbourhood(scene, 'day');
  const lights = scene.children.slice(before);
  return () => {
    lights.forEach((l) => scene.remove(l));
    scene.environment = null;
    env.dispose();
    pmrem.dispose();
  };
}

export type Frame = {
  delta: number;
  /** Motion is paused: hold everything and cut straight to the target. */
  still: boolean;
  camera: THREE.Camera;
  width: number;
  height: number;
  active: ResidentId | null;
  selected: ResidentId | null;
  hovered: ResidentId | null;
  markers: ReadonlyArray<HTMLElement | null>;
};

export function createStreet() {
  const town = buildNeighbourhood('street');
  const people = RESIDENTS.map((r, i) => {
    const holder = new THREE.Group();
    const citizen: Citizen = createCitizen(r.id, SCALE);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.045, 8, 56),
      new THREE.MeshBasicMaterial({ color: '#00e5ff', toneMapped: false })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.16;
    ring.visible = false;
    // Simple and unseen, and there from the start, whether or not their pictures have arrived.
    const hit = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.75, 2.2, 3, 8).translate(0, 1.85, 0),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    holder.add(citizen.mesh, hit, ring);
    holder.position.set(HOMES[i][0], 0.1, HOMES[i][1]);
    return {
      id: r.id,
      citizen,
      holder,
      ring,
      // Stagger where each one is in their stroll.
      clock: i * 2.7,
      walked: i,
      waved: -10,
    };
  });
  let invited = false;
  /** Their pictures wait until somebody is on the way here, which leaves the first screen light. */
  const invite = () => {
    if (invited) return;
    invited = true;
    for (const p of people) p.citizen.fetch(() => onArrival?.());
  };
  let onArrival: (() => void) | null = null;

  const traffic = (
    [
      ['car', '#3269ed', LANE_Z.back, 1, 3.4, 0],
      ['shuttle', '#ffb13d', LANE_Z.front, -1, 2.6, 24],
      ['car', '#ff96d5', LANE_Z.front, -1, 2.6, -8],
    ] as const
  ).map(([kind, color, z, way, speed, x]) => {
    const mesh = buildVehicle(kind, color);
    mesh.position.set(x, 0.05, z);
    mesh.rotation.y = way > 0 ? 0 : Math.PI;
    return { mesh, way, speed };
  });

  const look = OVERVIEW.look.clone();
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const point = new THREE.Vector3();
  let t = 0;

  const tick = ({
    delta,
    still,
    camera,
    width,
    height: viewHeight,
    active,
    selected,
    hovered,
    markers,
  }: Frame) => {
    const dt = still ? 0 : Math.min(delta, 0.05);
    t += dt;

    for (const v of traffic) {
      v.mesh.position.x += v.way * v.speed * dt;
      if (v.mesh.position.x * v.way > 34) v.mesh.position.x = -34 * v.way;
    }

    people.forEach((p, i) => {
      const chosen = active === p.id;
      const held = chosen || hovered === p.id;
      if (!held) p.clock += dt;
      // Stroll out and back, resting at each end.
      const phase = p.clock % (2 * (WALK + REST));
      const back = phase >= WALK + REST;
      const leg = Math.min(1, (back ? phase - WALK - REST : phase) / WALK);
      const walking = !held && leg < 1;
      const x = HOMES[i][0] + (back ? 1 - along(leg) : along(leg)) * FAR;
      p.walked += Math.abs(x - p.holder.position.x);
      p.holder.position.x = x;
      if (chosen && p.waved < 0) p.waved = t;
      if (!chosen) p.waved = -10;
      p.citizen.face(camera);
      if (chosen) p.citizen.greet(still ? 0 : t - p.waved);
      else if (walking) p.citizen.walk(p.walked, back);
      else p.citizen.stand(held ? 'front' : back ? 'left' : 'right');
      p.ring.visible = hovered === p.id || selected === p.id;
    });

    // Ease towards the chosen resident, or back out to the whole street.
    const focus = people.find((p) => p.id === active);
    const narrow = Math.max(1, 2.5 / (width / viewHeight));
    if (focus) {
      const { x, z } = focus.holder.position;
      aim.set(x, 2.2, z);
      eye.set(x, 4.6, z + 14);
    } else {
      aim.copy(OVERVIEW.look);
      eye.copy(OVERVIEW.eye).sub(OVERVIEW.look).multiplyScalar(narrow).add(OVERVIEW.look);
    }
    const k = still ? 1 : 1 - Math.exp(-3.2 * Math.min(delta, 0.05));
    camera.position.lerp(eye, k);
    look.lerp(aim, k);
    camera.lookAt(look);
    camera.updateMatrixWorld();

    // Keep each button over its resident.
    people.forEach((p, i) => {
      const button = markers[i];
      if (!button) return;
      point.copy(p.holder.position).project(camera);
      const feet = (1 - point.y) * 0.5 * viewHeight;
      const x = (point.x + 1) * 0.5 * width;
      point
        .copy(p.holder.position)
        .setY(1.75 * SCALE)
        .project(camera);
      const head = (1 - point.y) * 0.5 * viewHeight;
      const tall = Math.max(44, feet - head);
      button.style.transform = `translate(${(x - 22).toFixed(1)}px, ${(feet - tall).toFixed(1)}px)`;
      button.style.height = `${tall.toFixed(1)}px`;
      button.style.zIndex = String(p.holder.position.z > 8 ? 3 : 2);
    });
  };

  return {
    town,
    people,
    traffic,
    tick,
    invite,
    /** What to call when someone new is there to be drawn. */
    whenArrived(arrival: () => void) {
      onArrival = arrival;
    },
    dispose() {
      onArrival = null;
      disposeScene(town);
      people.forEach((p) => {
        p.citizen.dispose();
        disposeScene(p.holder);
      });
      traffic.forEach((v) => disposeScene(v.mesh));
    },
  };
}
