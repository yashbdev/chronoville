/** The living block as one object: built once, in steps, then drawn each frame from the simulation's state. */
import { onThePhone } from './calling';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildBirds, buildSky } from '../../city3d/atmosphere';
import { buildMountains, disposeObject } from '../../city3d/landscape';
import { disposeMaterials, setGlow } from '../../city3d/materials';
import { DECISION_IDS } from '../../data/decisions';
import { PEOPLE, RESIDENTS, numberOf, type PersonId } from '../../data/people';
import { disposeScene } from '../../render3d/studio';
import { minuteOfDay, weatherAt } from '../sim/calendar';
import { agentOf, progressOf } from '../sim/engine';
import { builtAt, growthOf } from '../sim/growth';
import type { Simulation } from '../sim/simulation';
import type { Assets } from './assets';
import { FALLS, buildBlock, buildPlants } from './block';
import { GLOOM, createDaylight } from './daylight';
import {
  FIGURE_SCALE,
  createCloseups,
  createFigure,
  loadFigure,
  type Figure,
  type FigureFile,
  type Manner,
} from './figures';
import { buildDoors } from './doorways';
import { createFoliage } from './foliage';
import { buildClouds, buildIslets, buildLuminaries } from './heavens';
import { dressMaterials, lightWindows, softPatch } from './textures';
import { buildScenery } from './scenery';
import { DEVELOPMENT_AT, SEAT_FACING, SITES, placeById, polar, type PlaceId } from './map';
import { moodOf } from '../sim/bonds';
import { CHAT, makeRoom, type Standing } from './manners';
import { buildMetro } from './metro';
import { rehearse } from './rehearse';
import { quickenMaterials, quickenShaders } from './shading';
import { createSight, hitsBall } from './sight';
import { lineOf } from './speech';
import type { Steps } from '../steps';
import { survey } from './walk';
import { createOwnWorks, createWorks } from './works';

export type Pick = { kind: 'resident'; id: PersonId } | { kind: 'place'; id: PlaceId } | null;

function buildSpray(small: boolean) {
  const count = small ? 120 : 420;
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.05, 5, 4),
    new THREE.MeshBasicMaterial({ color: '#e8fbff', transparent: true, opacity: 0.85 }),
    count
  );
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  return {
    mesh,
    update(t: number) {
      for (let i = 0; i < count; i++) {
        const jet = i % 3;
        const chance = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
        const life = (t * (0.52 + chance * 0.16) + chance * 7) % 1;
        const a = i * 2.39996;
        // A tall plume, a crown of arcs into the bowl, and jets from the rim of the pool.
        const [from, reach, base, lift, drop] = [
          [0, 0.55, 4, 9.4, 0.3],
          [0.2, 1.85, 4, 6, 0.3],
          [3.9, -2.2, 0.9, 6.4, -2.6],
        ][jet];
        const r = from + reach * life * (0.75 + chance * 0.45);
        dummy.position.set(
          Math.sin(a) * r,
          base + lift * (0.86 + chance * 0.2) * life - (lift + drop) * life * life,
          Math.cos(a) * r
        );
        dummy.scale.setScalar(1.15 - life * 0.5);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function buildRain(small: boolean) {
  const n = small ? 350 : 900;
  const points: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = Math.sin(i * 12.9898) * 43758.5453;
    const z = Math.sin(i * 78.233) * 43758.5453;
    const y = (i * 0.618 * 60) % 60;
    const px = (x - Math.floor(x)) * 100 - 50;
    const pz = (z - Math.floor(z)) * 100 - 50;
    points.push(px, y, pz, px + 0.1, y + 1.5, pz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  const make = () =>
    new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.42 })
    );
  const group = new THREE.Group();
  const layers = [make(), make()];
  group.add(...layers);
  return {
    group,
    update(t: number) {
      layers.forEach((l, i) => (l.position.y = 60 * i - ((t * 46) % 60)));
    },
  };
}

/** Seconds it takes to come to a new place or direction, and the most that is covered per second. */
const STEPPING = { time: 0.24, most: 2 };
/** Making way for somebody on the path has to be quicker than that. */
const PASSING = { time: 0.1, most: 8 };
const TURNING = { time: 0.17, most: 6.5 };
/**
 * The most that legs move on in a second, in stride units; a pair of steps is about 3.9. High enough
 * for feet to stay put up to 5x. At 10x, where they would have to whirl past what can be seen, they
 * cover half the ground.
 */
const CADENCE = 24;
/** Moves a value towards nothing with a gentle start and end. Gives the new value and its speed. */
function glide(value: number, speed: number, { time, most }: typeof STEPPING, dt: number) {
  if (dt <= 0) return [value, speed] as const;
  const omega = 2 / time;
  const x = omega * dt;
  const fade = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = Math.max(-most * time, Math.min(most * time, value));
  const temp = (speed + omega * change) * dt;
  const next = value - change + (change + temp) * fade;
  // Never past the goal.
  if (value > 0 === next < 0) return [0, 0] as const;
  return [next, (speed - omega * temp) * fade] as const;
}
/** How far someone turns their head to look at somebody, and from how near a face can be read. */
const NECK = 1;
const FACES = 26;

/** Beyond this distance a figure's shadow is a plain silhouette. */
const NEAR = 46;
/** Friends who sit this close together stay in their seats to talk. */
const TABLE = 4.5;
/** Within this distance a figure's clothes and skin are worth a finer picture. */
const CLOSE = 17;
/** One simple standing shape per resident that only casts shadows, all in a single draw. */
function buildSilhouettes() {
  const body = new THREE.CapsuleGeometry(0.3, 0.75, 3, 8).scale(1, 1, 0.7).translate(0, 1.5, 0);
  const legs = new THREE.CapsuleGeometry(0.17, 0.9, 2, 7).scale(1.2, 1, 1).translate(0, 0.6, 0);
  const head = new THREE.SphereGeometry(0.33, 9, 7).translate(0, 2.22, 0);
  const mesh = new THREE.InstancedMesh(
    mergeGeometries([body, legs, head]),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    PEOPLE.length
  );
  [body, legs, head].forEach((g) => g.dispose());
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

type Person = {
  id: PersonId;
  figure: Figure;
  group: THREE.Group;
  casters: THREE.Object3D[];
  /** Close enough to cast a shadow of their own shape. */
  near: boolean;
  /** Distance from the camera. */
  away: number;
  /** Frames since they last moved a limb. */
  rested: number;
  stride: number;
  x: number;
  y: number;
  z: number;
  /** How far they keep from the middle of the path, or step towards a friend. */
  asideX: number;
  asideZ: number;
  /** How fast they are moving to the side, and turning. */
  speedX: number;
  speedZ: number;
  spin: number;
  turn: number;
  /** Standing or sitting rather than on their way. */
  staying: boolean;
};

/** Sky-coloured reflections, so glass has something to mirror. */
function reflections(gl: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 d; void main(){ d = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 d; void main(){
        vec3 sky = mix(vec3(1.0, .82, .9), vec3(.36, .58, .95), smoothstep(0.0, .55, d.y));
        sky += vec3(1.0, .95, .9) * smoothstep(.72, .95, sin(d.x * 5.0 + d.y * 4.0)) * .35;
        vec3 ground = vec3(.5, .46, .66);
        gl_FragColor = vec4(mix(ground, sky, smoothstep(-.08, .02, d.y)), 1.0); }`,
    })
  );
  scene.add(dome);
  const pmrem = new THREE.PMREMGenerator(gl);
  const target = pmrem.fromScene(scene, 0.02);
  pmrem.dispose();
  disposeObject(dome);
  return target;
}

export type CityScene = {
  /** Whether a building, a tree or somebody standing about hides `target` from `eye`. */
  blocked: (eye: THREE.Vector3, target: THREE.Vector3) => boolean;
  /** `every`: how many frames each drawing of the shadows serves. */
  setShadows: (on: boolean, size: number, every: number) => void;
  /** The height of whatever stands on a development plot, or 0. */
  standing: (id: PlaceId) => number;
  /** Ground position of a resident as drawn. */
  where: (id: PersonId, out: THREE.Vector3) => THREE.Vector3;
  /** Whether a resident can be seen, rather than being indoors. */
  outdoors: (id: PersonId) => boolean;
  /** The way a resident is turned, as an angle about the vertical. */
  facing: (id: PersonId) => number;
  update: (sim: Simulation, picked: Pick, t: number, delta: number, camera: THREE.Camera) => void;
  /** Draws everything once, out of sight, so that the first frames shown are ordinary ones. */
  rehearse: (camera: THREE.Camera) => Steps;
  dispose: () => void;
};

export function* createScene(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  small: boolean,
  assets: Assets,
  files: ReadonlyArray<FigureFile | null>
): Steps<CityScene> {
  quickenShaders();
  yield* dressMaterials(assets);
  yield;
  const environment = reflections(gl);
  yield;
  const foliage = yield* createFoliage(assets.jacaranda, small);
  yield;

  const sky = buildSky();
  const islets = yield* buildIslets(FALLS, foliage);
  yield;
  const clouds = buildClouds(small, islets.mist);
  yield;
  const { sun: disc, moon } = buildLuminaries();
  const birds = buildBirds();
  (birds.group.children as THREE.Mesh[]).forEach((wings) =>
    (wings.material as THREE.MeshBasicMaterial).color.set('#ffffff')
  );
  // Distant ranges are seen through miles of cool air.
  const mountains = buildMountains();
  mountains.material.color.set('#a9c6e2');
  yield;
  const block = yield* buildBlock();
  yield;
  const plants = yield* buildPlants(foliage, small);
  yield;
  const scenery = yield* buildScenery(foliage, small);
  yield;
  const metro = yield* buildMetro();
  yield;
  const sight = createSight([...plants.crowns, ...metro.beads]);
  const spray = buildSpray(small);
  const rain = buildRain(small);
  const works = yield* createWorks();
  const doors = buildDoors();
  yield;
  /** Development plots that have something on them, and its height. */
  const started = new Map<PlaceId, number>();
  const root = new THREE.Group();
  const ownWorks = createOwnWorks(root);
  root.add(
    sky.group,
    disc,
    moon,
    mountains,
    islets.group,
    islets.water.mesh,
    clouds.mesh,
    block,
    scenery.group,
    plants.group,
    metro.group,
    birds.group,
    spray.mesh,
    rain.group,
    doors.group,
    ...[...works.values()].map((w) => w.group)
  );

  quickenMaterials(root);

  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  Object.assign(sun.shadow.camera, {
    left: -50,
    right: 50,
    top: 50,
    bottom: -50,
    near: 1,
    far: 230,
  });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.35;
  const lamps = (
    [
      ['#ffc98a', [0, 9, 3], 46],
      ['#6fe6ff', [0, 24, -26], 60],
      ['#c49bff', [0, 8, 27], 42],
    ] as const
  ).map(([color, at, distance]) => {
    const l = new THREE.PointLight(color, 0, distance);
    l.position.fromArray(at);
    return l;
  });
  const fog = new THREE.Fog('#ffffff', 78, 350);
  root.add(hemi, sun, ...lamps);

  // Residents, each with a little soft shade where they stand.
  const shade = new THREE.MeshBasicMaterial({
    color: '#2c2530',
    map: softPatch(),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const footShade = () => {
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.25).rotateX(-Math.PI / 2), shade);
    patch.position.y = 0.014;
    return patch;
  };
  const people: Person[] = [];
  const personOf = new Map<PersonId, Person>();
  const figures = new Map<PersonId, Figure>();
  const join = (id: PersonId, file: FigureFile | null) => {
    const figure = createFigure(id, file);
    const group = new THREE.Group();
    group.visible = false;
    figure.group.scale.multiplyScalar(FIGURE_SCALE);
    group.add(figure.group, footShade());
    root.add(group);
    const casters: THREE.Object3D[] = [];
    figure.group.traverse((o) => o.castShadow && casters.push(o));
    const person: Person = {
      id,
      figure,
      group,
      casters,
      near: true,
      away: 0,
      rested: 0,
      stride: numberOf(id),
      x: 0,
      y: 0,
      z: 0,
      asideX: 0,
      asideZ: 0,
      speedX: 0,
      speedZ: 0,
      spin: 0,
      staying: false,
      turn: 0,
    };
    people.push(person);
    personOf.set(id, person);
    figures.set(id, figure);
  };
  for (const [i, r] of RESIDENTS.entries()) {
    yield;
    join(r.id, files[i] ?? null);
  }
  /** Newcomers whose files are on their way. */
  const coming = new Set<PersonId>();
  let over = false;
  const fetchFigure = (id: PersonId) => {
    coming.add(id);
    void loadFigure(id).then((file) => {
      if (!over) join(id, file);
    });
  };
  /** Everyone keeps to the same side of the path, so that people who meet pass each other. */
  const laneOf = (id: PersonId) => -0.38 - (numberOf(id) % 4) * 0.1;
  const closeups = createCloseups(gl, figures);
  /** What the camera takes in, with room for someone's reach. */
  const inView = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const reach = new THREE.Sphere(new THREE.Vector3(), 3.2);
  const silhouettes = buildSilhouettes();
  const nowhere = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < PEOPLE.length; i++) silhouettes.setMatrixAt(i, nowhere);
  root.add(silhouettes);

  // Selection markers.
  const cyan = new THREE.MeshBasicMaterial({
    color: '#00e5ff',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    toneMapped: false,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.02, 48).rotateX(-Math.PI / 2), cyan);
  const wave = new THREE.Mesh(halo.geometry, cyan.clone());
  const outline = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 72).rotateX(-Math.PI / 2), cyan);
  root.add(halo, wave, outline);

  scene.add(root);
  scene.fog = fog;
  scene.environment = environment.texture;

  const daylight = createDaylight();
  let gloom = 0;
  let lit = -1;
  let jumps = -1;
  let frames = 0;
  // Every other frame is plenty for shadows, and nearly halves their cost.
  let serves = 2;
  sun.shadow.autoUpdate = false;

  const relight = (hour: number) => {
    const l = daylight.set(hour, gloom);
    sky.uniforms.top.value.copy(l.top);
    sky.uniforms.horizon.value.copy(l.horizon);
    fog.color.copy(l.fog);
    hemi.color.copy(l.hemiSky);
    hemi.groundColor.copy(l.hemiGround);
    hemi.intensity = l.hemi;
    sun.color.copy(l.sun);
    sun.intensity = l.power;
    sun.position.copy(l.sunAt);
    clouds.uniforms.tint.value.copy(l.cloud);
    clouds.uniforms.haze.value.copy(l.fog);
    clouds.uniforms.opacity.value = 0.94 - l.night * 0.4;
    disc.position.copy(l.sunAt).setLength(470);
    disc.material.opacity = (1 - Math.min(1, l.night * 1.4)) * (1 - gloom * 0.85);
    moon.material.opacity = Math.max(0, l.night - 0.3) * 1.4 * (1 - gloom * 0.8);
    sky.stars.opacity = Math.max(0, l.night - 0.35) * 1.5 * (1 - gloom);
    scene.environmentIntensity = 0.5 - l.night * 0.34;
    lamps[0].intensity = l.night * 260;
    lamps[1].intensity = l.night * 420;
    lamps[2].intensity = l.night * 200;
    plants.lamp.emissiveIntensity = 0.1 + l.night * 2.4;
    plants.pool.opacity = l.night * 0.34;
    islets.water.material.color.copy(l.cloud);
    setGlow(l.night);
    lightWindows(l.night);
  };

  const heightOf = (id: PlaceId) => started.get(id) ?? 0;

  return {
    blocked: (eye, target) =>
      sight.blocked(eye, target, heightOf) ||
      // Passers-by are gone in a moment, so only people who stay count.
      people.some(
        (p) =>
          p.staying &&
          p.group.visible &&
          Math.hypot(p.x - target.x, p.z - target.z) > 0.7 &&
          (hitsBall(eye, target, p.x, p.y + 1.3, p.z, 0.62) ||
            hitsBall(eye, target, p.x, p.y + 2.4, p.z, 0.5))
      ),
    setShadows(on: boolean, size: number, every: number) {
      sun.castShadow = on;
      serves = every;
      if (sun.shadow.mapSize.x === size) return;
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
    standing: heightOf,
    where(id: PersonId, out: THREE.Vector3) {
      const p = personOf.get(id);
      return p ? out.set(p.x, 0, p.z) : out.setY(0);
    },
    outdoors: (id: PersonId) => !!personOf.get(id)?.group.visible,
    facing: (id: PersonId) => personOf.get(id)?.turn ?? 0,
    update(sim, picked, t, delta, camera) {
      const { state } = sim;
      const eye = camera.position;
      const minute = state.minute + sim.fraction;
      const jumped = jumps !== sim.jumps;
      jumps = sim.jumps;

      // Weather changes gradually, unless time itself jumped.
      const goal = GLOOM[weatherAt(state.seed, state.minute)];
      gloom = jumped
        ? goal
        : gloom + Math.sign(goal - gloom) * Math.min(Math.abs(goal - gloom), delta * 0.4);
      const hour = minuteOfDay(minute) / 60;
      const key = Math.round(hour * 240) + gloom;
      if (key !== lit) {
        lit = key;
        relight(hour);
      }
      rain.group.visible = gloom > 0.7;
      if (rain.group.visible) rain.update(t);

      metro.update(minute);
      birds.update(t);
      birds.group.visible =
        daylight.light.night < 0.6 && gloom < 0.7 && picked?.kind !== 'resident';
      clouds.mesh.rotation.y = t * 0.004;
      islets.water.texture.offset.y = (t * 0.55) % 1;
      scenery.texture.offset.y = (t * 0.7) % 1;
      scenery.update(eye);
      spray.update(t);
      ownWorks.update(state, sim.fraction, minute * 0.4);
      for (const id of DECISION_IDS) {
        const site = SITES[id];
        const work = works.get(id)!;
        const own = ownWorks.height(site);
        // The plot stays as it was until the visitor's own building is ready to be drawn.
        work.group.visible = !own;
        work.show(progressOf(state, id, sim.fraction), minute * 0.4);
        started.set(site, own || (state.projects[id] ? work.height : 0));
      }

      const now = survey(state, sim.fraction, laneOf);
      const isOwn = (id: PlaceId) => !!builtAt(state, id);
      doors.update((id) => {
        const site = DEVELOPMENT_AT.get(id);
        if (!site) return now.door(id);
        const up = isOwn(id)
          ? ownWorks.height(id) && growthOf(state, id, sim.fraction)
          : progressOf(state, site, sim.fraction);
        return up < 1 ? -1 : now.door(id);
      }, isOwn);
      for (const a of state.agents) if (!personOf.has(a.id) && !coming.has(a.id)) fetchFigure(a.id);
      sun.shadow.needsUpdate = jumped || frames++ % serves === 0;
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      inView.setFromProjectionMatrix(projection);
      // First where everyone belongs, then room between those who would stand in each other.
      const plans = people.map((p) => {
        const a = agentOf(state, p.id);
        // Not here yet: this is a time or a timeline before they moved in.
        if (!a) return null;
        const at = now.spot(a);
        // Someone on the telephone has nobody in front of them to turn to.
        const talk = at.walking || a.phone ? null : (a.talk ?? null);
        let seat = at.walking || a.inside ? undefined : SEAT_FACING.get(a.at);
        let [x, z] = [at.x, at.z];
        let facing = at.heading;
        if (at.walking) {
          // Walkers keep to their own side of the path.
          x += Math.cos(at.heading) * at.side;
          z -= Math.sin(at.heading) * at.side;
        } else if (talk) {
          const friend = agentOf(state, talk.with);
          const other = now.spot(friend);
          const gap = Math.hypot(other.x - at.x, other.z - at.z);
          const theirs = SEAT_FACING.has(friend.at) && gap < TABLE;
          if (gap >= TABLE) seat = undefined;
          facing = gap > 0.01 ? Math.atan2(other.x - at.x, other.z - at.z) : 0;
          if (seat === undefined && gap > CHAT) {
            // Step up to each other for the chat, or all the way to someone who is sitting.
            const step = (gap - CHAT) / (theirs ? 1 : 2) / gap;
            x += (other.x - at.x) * step;
            z += (other.z - at.z) * step;
          }
        }
        // People standing about face the square.
        if (!at.walking && !talk)
          facing = Math.atan2(-at.x, -at.z) + (numberOf(p.id) % 2 ? 0.5 : -0.4);
        return { a, at, talk, seat, facing: seat ?? facing, x, z };
      });
      const standing = plans.map((q): Standing | null =>
        q && q.at.shown
          ? {
              x: q.x,
              z: q.z,
              seated: q.seat !== undefined,
              friend: q.talk ? people.findIndex((o) => o.id === q.talk!.with) : undefined,
              heading: q.at.walking ? q.at.heading : undefined,
            }
          : null
      );
      makeRoom(standing);
      people.forEach((p, i) => {
        const plan = plans[i];
        if (!plan) {
          p.group.visible = false;
          silhouettes.setMatrixAt(i, nowhere);
          return;
        }
        const { a, at, talk, seat } = plan;
        const { walking } = at;
        const asideX = (standing[i]?.x ?? plan.x) - at.x;
        const asideZ = (standing[i]?.z ?? plan.z) - at.z;
        // The walk itself is followed exactly, however fast time runs; only steps to the side are eased.
        const fresh = jumped || !p.group.visible;
        const quick = delta * Math.max(1, sim.speed);
        if (fresh) {
          [p.asideX, p.asideZ, p.speedX, p.speedZ, p.spin] = [asideX, asideZ, 0, 0, 0];
        } else {
          // Together, so that a step goes straight to where it leads.
          const [gapX, gapZ] = [p.asideX - asideX, p.asideZ - asideZ];
          const gap = Math.hypot(gapX, gapZ);
          const way = walking ? PASSING : STEPPING;
          const most = gap ? [Math.abs(gapX) / gap, Math.abs(gapZ) / gap] : [1, 1];
          const step = (g: number, v: number, m: number) =>
            glide(g, v, { time: way.time, most: way.most * Math.max(0.05, m) }, quick);
          let to: number;
          [to, p.speedX] = step(gapX, p.speedX, most[0]);
          p.asideX = asideX + to;
          [to, p.speedZ] = step(gapZ, p.speedZ, most[1]);
          p.asideZ = asideZ + to;
        }
        const off = Math.hypot(asideX - p.asideX, asideZ - p.asideZ);
        const [x, z] = [at.x + p.asideX, at.z + p.asideZ];
        const moved = Math.hypot(x - p.x, z - p.z);
        [p.x, p.y, p.z] = [x, at.y, z];
        const stepping = !walking && off > 0.12;
        // Whoever has a few steps to go looks where they are going, and turns to their friend there.
        const facing =
          stepping && off > 0.6 && seat === undefined
            ? Math.atan2(asideX - p.asideX, asideZ - p.asideZ)
            : plan.facing;
        let left = p.turn - facing;
        left = Math.atan2(Math.sin(left), Math.cos(left));
        if (fresh) left = 0;
        else [left, p.spin] = glide(left, p.spin, TURNING, quick);
        p.turn = facing + left;
        p.group.position.set(p.x, p.y, p.z);
        p.group.rotation.y = p.turn;
        p.group.visible = at.shown;
        p.away = p.group.position.distanceTo(eye);
        const near = p.away < NEAR;
        if (near !== p.near) {
          p.near = near;
          p.casters.forEach((o) => (o.castShadow = near));
        }
        p.group.updateMatrix();
        silhouettes.setMatrixAt(i, p.group.visible && !near ? p.group.matrix : nowhere);
        if (!p.group.visible) return;
        // Stay on foot until the last step to the seat is done.
        const settled = seat !== undefined && off < 0.25;
        // Someone turning on the spot shifts their feet a little.
        const shuffle = settled ? 0 : Math.min(0.4, Math.abs(p.spin) * 0.16);
        const gait = walking
          ? Math.max(at.pace, shuffle)
          : Math.max(shuffle, Math.min(1, Math.hypot(p.speedX, p.speedZ) / 1.3));
        // Short steps cover less ground, so there are more of them: feet stay where they are put.
        p.stride += Math.min(
          (moved * 1.95) / Math.max(0.5, gait) + (walking ? 0 : Math.abs(p.spin) * quick * 0.5),
          delta * CADENCE
        );
        p.staying = !walking && !stepping;
        const line = talk ? lineOf(sim, talk) : null;
        const speaking = line?.who === p.id;
        // Out for a call or a message, or because the visitor is writing to them.
        const onCall = a.phone && a.talk ? lineOf(sim, a.talk) : null;
        const calling = onThePhone(sim, a, t);
        const pose =
          walking || stepping || shuffle > 0.12
            ? 'walk'
            : talk
              ? speaking
                ? 'talk'
                : 'listen'
              : a.say &&
                  !settled &&
                  !/sad|angry|disappointed|embarrassed/.test(moodOf(a, state.minute)?.emotion ?? '')
                ? 'wave'
                : 'idle';
        // Nobody sees every step of someone behind the camera.
        const seen = inView.intersectsSphere(reach.set(p.group.position, reach.radius));
        if (!jumped && !seen && ++p.rested < (near ? 2 : 6)) return;
        p.rested = 0;
        const manner: Manner = {
          gait,
          close: seen && p.away < FACES,
          // Whoever is being talked to stays alive while the town stands still.
          held: !sim.playing && sim.chatting?.who !== a.id,
          mood: moodOf(a, state.minute),
          // Too far off to make out, it is not worth the work.
          phone: near ? (calling?.use ?? null) : null,
        };
        // Eyes lead: towards the friend in a talk, and into a turn on the way.
        const friend = talk && personOf.get(talk.with);
        const toward = friend
          ? Math.atan2(friend.x - p.x, friend.z - p.z) - p.turn
          : walking
            ? -left * 0.6
            : 0;
        const yaw = Math.atan2(Math.sin(toward), Math.cos(toward));
        manner.yaw = Math.abs(yaw) > 2.4 ? 0 : Math.max(-NECK, Math.min(NECK, yaw));
        if (friend) {
          const seated = SEAT_FACING.has(agentOf(state, friend.id)?.at ?? -1);
          manner.pitch = settled === seated ? 0 : settled ? -0.22 : 0.24;
          manner.listening = !speaking && !!line;
          if (line) {
            manner.spirits = { positive: 0.8, neutral: 0.2, negative: -0.8 }[line.tone];
            manner.seconds = line.minutes / sim.speed;
            manner.line = speaking ? line.text : null;
          }
        } else if (a.say) manner.spirits = 0.8;
        if (calling) {
          manner.listening = calling.listening;
          if (calling.line) {
            manner.line = calling.line;
            manner.seconds = Math.min(8, calling.line.length / 14);
          }
        }
        if (onCall?.who === p.id) {
          manner.line = onCall.text;
          manner.seconds = onCall.minutes / sim.speed;
        }
        p.figure.update(t, pose, p.stride, settled, manner);
      });
      if (frames % 20 === 1) {
        const close = people
          .filter((p) => p.group.visible && p.away < CLOSE)
          .sort((a, b) => b.away - a.away)
          .slice(-2)
          .map((p) => p.id);
        if (picked?.kind === 'resident') close.push(picked.id);
        closeups.want(close);
      }
      closeups.step();
      silhouettes.instanceMatrix.needsUpdate = true;

      const person = picked?.kind === 'resident' ? personOf.get(picked.id) : undefined;
      const agent = person && agentOf(state, person.id);
      // Someone indoors is marked by the building they are in.
      const indoors = !!agent && !person.group.visible;
      halo.visible = wave.visible = !!agent && !indoors;
      if (agent && !indoors) {
        halo.position.set(person.x, person.y + 0.04, person.z);
        const pulse = (t * 0.7) % 1;
        wave.position.copy(halo.position);
        wave.scale.setScalar(1 + pulse * 0.9);
        (wave.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - pulse);
      }
      const id = picked?.kind === 'place' ? picked.id : indoors ? agent.place : null;
      outline.visible = !!id;
      if (id) {
        const place = placeById(id);
        const [x, z] = polar(place.angle, place.radius);
        outline.position.set(x, 0.24, z);
        outline.scale.setScalar(Math.hypot(...place.half) + 0.6);
      }
    },
    rehearse: (camera) => rehearse(gl, scene, camera, sun),
    dispose() {
      over = true;
      ownWorks.dispose();
      closeups.dispose();
      scene.remove(root);
      scene.environment = null;
      environment.dispose();
      people.forEach((p) => {
        p.group.removeFromParent();
        disposeScene(p.group);
      });
      shade.map?.dispose();
      shade.dispose();
      scenery.dispose();
      doors.dispose();
      foliage.dispose();
      disposeObject(root);
      works.forEach((w) => w.dispose());
      disposeMaterials();
    },
  };
}
