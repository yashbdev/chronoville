/**
 * The residents, each from one model file: the figure who walks the city and the portrait in
 * the panels are the same mesh, hair, clothes and belongings. All the men stand on one skeleton
 * and all the women on another, so they share their movements too: the men's come with Aarav's
 * file, the women's have one of their own.
 */
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { RESIDENTS, numberOf, personById, type PersonId } from '../../data/people';
import { createCharacter } from '../../render3d/characters';
import { picture } from './assets';
import { createFace, type Expression } from './face';
import { createPhone, type PhoneUse } from './phone';
import { carriageOf } from './mood';
import type { Feeling } from '../sim/bonds';
import { loadModel } from './model';

const MODELS = import.meta.glob<string>('../../assets/models/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
});
/** The same pictures at twice the size, with the relief of the cloth and skin, for close views. */
const DETAIL = import.meta.glob<string>('../../assets/models/detail/*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** People are drawn half as large again as the block, so that they can be made out in it. */
export const FIGURE_SCALE = 1.5;
/** Models are in centimetres. At size 1 everyone is as tall as Aarav, 1.68 metres. */
const UNIT = { men: 0.0093, women: 0.0097 };
/** Ground covered by one full stride of the walk, in the models' centimetres. */
const STRIDE = { men: 143.8, women: 145.7 };
/** Where the hands begin to say something in the talking movement, in seconds: taken by turns. */
const POINTS = { men: [0.9, 3.2], women: [0.7, 2.1] };
/** The scene counts strides in units of its own. */
const PACE = 1.95;
const WOMEN: ReadonlySet<PersonId> = new Set(['meera', 'anaya', 'riya', 'tara', 'noor', 'zoya']);
const POSES = ['idle', 'walk', 'sit', 'talk', 'listen', 'wave'] as const;
type Pose = (typeof POSES)[number];
/** What moves with a gesture. The rest of the body, from the back down, stands, walks or sits. */
const GESTURES = /_(Clavicle|UpperArm|Forearm|Hand|Finger|Head|Neck|[RL]Upperlip)/;

/** One picture on a figure that has a finer version. */
type Layer = {
  material: THREE.MeshStandardMaterial;
  slot: 'map' | 'normalMap';
  url: string;
  far: THREE.Texture;
};
/** What someone does beyond their pose. Everything is optional: without any of it they simply stand. */
export type Manner = Expression & {
  /** Where they look, to their left and downwards, from the way they face. */
  yaw?: number;
  pitch?: number;
  /** From 0, standing, to 1, in full stride. */
  gait?: number;
  /** Someone is talking to them. */
  listening?: boolean;
  /** Near enough for their face to be made out. */
  close?: boolean;
  /** Their telephone is out, and how they have it. */
  phone?: PhoneUse | null;
  /** What they are feeling, which shows in how they hold themselves. */
  mood?: { emotion: Feeling; strength: number } | null;
};
export type Figure = {
  group: THREE.Group;
  /** Someone `seated` keeps their legs on the chair, whatever else they do. */
  update: (t: number, pose?: Pose, stride?: number, seated?: boolean, manner?: Manner) => void;
  layers?: Layer[];
  /** Stands on the women's skeleton, whose eyes are lower. */
  women?: boolean;
  /** How far `stride` moves on during one full pair of steps. */
  cycle?: number;
};
export type FigureFile = { id: PersonId; body: GLTF; moves: THREE.AnimationClip[] };

const files = new Map<string, Promise<GLTF | null>>();
function read(name: string) {
  let file = files.get(name);
  if (!file) {
    file = loadModel(MODELS[`../../assets/models/${name}.glb`]).catch(() => {
      // Asked for again next time.
      files.delete(name);
      return null;
    });
    files.set(name, file);
  }
  return file;
}

export async function loadFigure(id: PersonId): Promise<FigureFile | null> {
  const [body, moves] = await Promise.all([read(id), read(WOMEN.has(id) ? 'women' : 'aarav')]);
  return body && moves ? { id, body, moves: moves.animations } : null;
}
/** The founders, who are there from the start. Newcomers' files are fetched when they move in. */
export const loadFigures = () => Promise.all(RESIDENTS.map((r) => loadFigure(r.id)));

/** Smooth cloth, until the relief is needed: having one from the start keeps the shader the same. */
const smooth = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
smooth.needsUpdate = true;

function layersOf(id: PersonId, body: THREE.Object3D) {
  const layers: Layer[] = [];
  const seen = new Set<THREE.Material>();
  body.traverse((o) => {
    const material = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!material || seen.has(material)) return;
    seen.add(material);
    const add = (slot: Layer['slot'], name: string) => {
      const url = DETAIL[`../../assets/models/detail/${id}-${name}.webp`];
      if (!url) return;
      if (slot === 'normalMap') material.normalMap = smooth;
      layers.push({ material, slot, url, far: material[slot]! });
    };
    add('map', material.name);
    add('normalMap', `${material.name}-normal`);
  });
  return layers;
}

const standIn = (id: PersonId) => {
  const { style } = personById(id).look;
  return (
    RESIDENTS.find((r) => r.look.style === style) ?? RESIDENTS[numberOf(id) % RESIDENTS.length]
  );
};

const smoothly = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
/** Rises from `from` within `ease`, and is gone again by `till`. */
const pulse = (t: number, from: number, ease: number, till: number) =>
  smoothly((t - from) / ease) * smoothly((till - t) / ease);

/** Turns the head and neck towards something, on top of whatever movement they are in. */
function createPoise(body: THREE.Object3D) {
  const parts = ['Bip01_Neck', 'Bip01_Head'].flatMap((name, i) => {
    const bone = body.getObjectByName(name);
    return bone ? [{ bone, base: bone.quaternion.clone(), share: i ? 0.6 : 0.4 }] : [];
  });
  const [frame, turn, tilt] = [
    new THREE.Quaternion(),
    new THREE.Quaternion(),
    new THREE.Quaternion(),
  ];
  const [up, side] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)];
  const spine = body.getObjectByName('Bip01_Spine1');
  const back = spine && { bone: spine, base: spine.quaternion.clone() };
  let lean = 0;
  let bent = false;
  let [yaw, pitch] = [0, 0];
  let moved = false;
  return {
    /** Before the movements are worked out: they only touch what has changed since they last did. */
    release() {
      if (moved) for (const p of parts) p.bone.quaternion.copy(p.base);
      moved = false;
      if (bent) back!.bone.quaternion.copy(back!.base);
      bent = false;
    },
    look(toYaw: number, toPitch: number, dt: number, toLean = 0) {
      lean += (toLean - lean) * (dt ? 1 - Math.exp(-dt * 3) : 1);
      if (back && Math.abs(lean) >= 0.002) {
        bent = true;
        back.base.copy(back.bone.quaternion);
        frame.identity();
        for (let o = back.bone.parent; o && o !== body; o = o.parent)
          frame.premultiply(o.quaternion);
        tilt.setFromAxisAngle(side, lean);
        back.bone.quaternion.premultiply(frame).premultiply(tilt).premultiply(frame.invert());
      }
      yaw += (toYaw - yaw) * (dt ? 1 - Math.exp(-dt * 6) : 1);
      pitch += (toPitch - pitch) * (dt ? 1 - Math.exp(-dt * 16) : 1);
      if (Math.abs(yaw) + Math.abs(pitch) < 0.002) return;
      moved = true;
      for (const { bone, base, share } of parts) {
        base.copy(bone.quaternion);
        frame.identity();
        for (let o = bone.parent; o && o !== body; o = o.parent) frame.premultiply(o.quaternion);
        turn.setFromAxisAngle(up, yaw * share).multiply(tilt.setFromAxisAngle(side, pitch * share));
        // From the body's axes into the bone's own.
        bone.quaternion.premultiply(frame).premultiply(turn).premultiply(frame.invert());
      }
    },
  };
}

/** A resident ready to be placed. Without their file they appear as the figure drawn in code. */
export function createFigure(id: PersonId, file: FigureFile | null): Figure {
  if (!file) {
    // Newcomers have no figure drawn in code, so a founder's stands in for theirs.
    const founder = RESIDENTS.find((r) => r.id === id) ?? standIn(id);
    const drawn = createCharacter(founder.id, { hd: true });
    return {
      group: drawn.group,
      update: (t, pose, stride, seated) => drawn.update(t, seated ? 'sit' : pose, stride),
    };
  }
  const kind = WOMEN.has(id) ? 'women' : 'men';
  const group = new THREE.Group();
  const body = clone(file.body.scene);
  const { tall = 1, wide = 1 } = (file.body.scene.getObjectByName(id)?.userData ?? {}) as {
    tall?: number;
    wide?: number;
  };
  body.updateMatrixWorld(true);
  const bones: THREE.Skeleton[] = [];
  body.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    // Head, hair and clothes hang on the same bones, which then need working out only once a frame.
    if (mesh.isSkinnedMesh) {
      const own = mesh.skeleton;
      const same = bones.find(
        (s) =>
          s.bones.length === own.bones.length &&
          s.bones.every(
            (b, i) => b === own.bones[i] && s.boneInverses[i].equals(own.boneInverses[i])
          )
      );
      if (same) mesh.skeleton = same;
      else bones.push(own);
    }
    mesh.castShadow = true;
    // Room enough for any pose, so that nobody has to measure one to know if it is in view.
    if (mesh.isSkinnedMesh)
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 90, 0), 135).applyMatrix4(
        mesh.matrixWorld.clone().invert()
      );
  });
  group.add(body);
  group.scale.set(UNIT[kind] * wide, UNIT[kind] * tall, UNIT[kind] * wide);

  // An arm that carries something keeps its hold, whatever the rest of the body is doing.
  const held = new Set<string>();
  for (const track of file.body.animations.find((a) => a.name === 'carry')?.tracks ?? []) {
    held.add(track.name);
    body.getObjectByName(track.name.split('.')[0])?.quaternion.fromArray(track.values);
  }
  const mixer = new THREE.AnimationMixer(body);
  // Every movement comes in two halves, so that someone at a table can talk with their hands.
  const actions = POSES.flatMap((name) => {
    const clip = THREE.AnimationClip.findByName(file.moves, name)!;
    return [true, false].map((upper) => {
      const tracks = clip.tracks.filter(
        (track) => !held.has(track.name) && GESTURES.test(track.name) === upper
      );
      const half = new THREE.AnimationClip(name + (upper ? '-up' : '-low'), clip.duration, tracks);
      const action = mixer.clipAction(half);
      const weight = name === 'idle' ? 1 : 0;
      action.play().setEffectiveWeight(weight);
      return { name, upper, action, long: clip.duration, weight, speed: 0 };
    });
  });
  const cycle = STRIDE[kind] * UNIT[kind] * wide * FIGURE_SCALE * PACE;
  const face = bones[0] && createFace(body, bones[0], numberOf(id) * 3.7);
  const poise = createPoise(body);
  const phone = createPhone(group, body, held);
  const seed = numberOf(id) * 1.9;
  let last: number | null = null;
  let shown: Pose | null = null;
  /** How long the line being said has been going on, and what it is. */
  let said: string | null = null;
  let since = 0;
  let lines = 0;
  let nod = 0;
  let screen: Manner['phone'] = null;
  let taken = 0;
  return {
    group,
    layers: layersOf(id, body),
    women: kind === 'women',
    cycle,
    update(t, pose = 'idle', stride = 0, seated = false, manner = {}) {
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
      last = t;
      // A gesture starts from its beginning; everything else is already in motion.
      const waves = pose === 'wave' && shown !== 'wave';
      const settle = shown === null || dt === 0;
      // Hands take their time; legs have to keep up with the ground.
      const quick = pose === 'walk' || shown === 'walk' ? 13 : 8.5;
      const easeLow = settle ? 1 : 1 - Math.exp(-dt * 8);
      shown = pose;
      const { line = null, listening = false, held = false, gait = 1 } = manner;
      const bearing = carriageOf(manner.mood, t, seed);
      if (line !== said) {
        [said, since] = [line, 0];
        // Every line has its gesture, however short it is: the hands are still at rest here.
        const talk = line && actions.find((a) => a.name === 'talk' && a.upper);
        if (talk && talk.weight < 0.3) talk.action.time = POINTS[kind][lines++ % 2];
      } else if (!held) since += dt;

      const low = seated ? 'sit' : pose;
      const up = seated && (pose === 'idle' || pose === 'walk') ? 'sit' : pose;
      // Hands join in for part of a line, and rest for the remainder.
      const hands =
        pose !== 'talk' || line === null
          ? 1
          : held
            ? 0.25
            : Math.min(
                1,
                (0.15 +
                  0.85 * pulse(since, 0.15, 0.45, Math.max(1.4, (manner.seconds ?? 3) * 0.72))) *
                  bearing.hands
              );
      // Whoever listens moves their weight from one leg to the other now and then.
      const sway = listening && !seated ? 0.5 + 0.5 * Math.sin(t * 0.8 + seed) : 1;
      const goalOf = (name: Pose, upper: boolean) => {
        const main = upper ? up : low;
        const rest = upper && seated ? 'sit' : 'idle';
        const share = main === 'walk' ? gait : main === 'talk' && upper ? hands : upper ? 1 : sway;
        return (name === main ? share : 0) + (name === rest ? 1 - share : 0);
      };
      const total = [0, 0];
      for (const a of actions) {
        const goal = goalOf(a.name, a.upper);
        if (a.upper && !settle) {
          // Arms set off gently and arrive gently, even when they are called away from a wave.
          const gap = a.weight - goal;
          const pull = (a.speed + quick * gap) * dt;
          const fade = Math.exp(-quick * dt);
          a.speed = (a.speed - quick * pull) * fade;
          a.weight = Math.max(0, goal + (gap + pull) * fade);
        } else {
          a.weight += (goal - a.weight) * easeLow;
          a.speed = 0;
        }
        // Finished fading: a movement without weight costs nothing.
        if (Math.abs(goal - a.weight) < 0.004 && Math.abs(a.speed) < 0.03) a.weight = goal;
        total[+a.upper] += a.weight;
      }
      for (const a of actions) {
        a.action.setEffectiveWeight(a.weight / total[+a.upper]);
        if (waves && a.name === 'wave') a.action.time = 0;
        const step = held && (a.name === 'talk' || a.name === 'listen') ? 0 : dt;
        a.action.time =
          a.name === 'walk'
            ? ((((stride / cycle) % 1) + 1) % 1) * a.long
            : // The legs keep their own time, whatever the mood.
              (a.action.time + step * (a.upper ? bearing.tempo : 1)) % a.long;
      }
      poise.release();
      phone.release();
      mixer.update(0);
      const using = manner.phone ?? null;
      // A reply has come: what they read shows on their face for a moment.
      if (using === 'read' && screen === 'type') taken = 1.6;
      else taken = Math.max(0, taken - dt);
      screen = using;
      if (manner.close && face) {
        const spirits = manner.mood ? bearing.spirits : manner.spirits;
        face.update(dt, {
          ...manner,
          spirits: taken ? Math.max(0.8, spirits ?? 0) : spirits,
          anger: bearing.anger,
          reading: using === 'type' || using === 'read' || using === 'ring',
        });
      }
      // A listener nods along, twice in a row every few seconds; a speaker's head keeps their beat.
      const along = (t + seed) % 3.4;
      const goal = held
        ? 0
        : listening
          ? 0.11 * pulse(along, 0.2, 0.18, 0.55) + 0.07 * pulse(along, 0.75, 0.16, 1.1)
          : line
            ? 0.05 * (face?.voice() ?? 0)
            : 0;
      nod += (goal - nod) * (1 - Math.exp(-dt * 14));
      poise.look(
        (manner.yaw ?? 0) + bearing.yaw,
        // Eyes go down to the screen.
        (manner.pitch ?? 0) + bearing.pitch + nod + (using && using !== 'ear' ? 0.3 : 0),
        dt,
        bearing.lean
      );
      // Last of all, so that the hand is fitted to where the body has ended up.
      phone.apply(using, t, dt, manner.close);
    },
  };
}

/** How many people keep their fine pictures at once. */
const KEEP = 3;

/**
 * Finer pictures for whoever is seen from close by. They are fetched when first needed, handed to
 * the graphics card one per frame, and given up again once a few others have been looked at.
 */
export function createCloseups(gl: THREE.WebGLRenderer, figures: Map<PersonId, Figure>) {
  /** Least recently wanted first. */
  const worn = new Map<PersonId, { textures: THREE.Texture[]; over: boolean }>();
  const queue: Array<() => void> = [];

  const undress = (id: PersonId) => {
    const set = worn.get(id)!;
    worn.delete(id);
    set.over = true;
    figures.get(id)!.layers!.forEach((l) => (l.material[l.slot] = l.far));
    set.textures.forEach((t) => t.dispose());
  };
  const dress = async (id: PersonId, layers: Layer[]) => {
    const set: { textures: THREE.Texture[]; over: boolean } = { textures: [], over: false };
    worn.set(id, set);
    try {
      set.textures = await Promise.all(layers.map((l) => picture(l.url, l.slot === 'map', false)));
    } catch {
      // The plain pictures stay, and are good enough to go on with.
      return;
    }
    if (set.over) return;
    for (const t of set.textures) queue.push(() => !set.over && gl.initTexture(t));
    queue.push(() => {
      if (!set.over) layers.forEach((l, i) => (l.material[l.slot] = set.textures[i]));
    });
  };

  return {
    /** Names everyone who is close enough for it to matter, the most important last. */
    want(ids: PersonId[]) {
      for (const id of ids) {
        const layers = figures.get(id)?.layers;
        if (!layers?.length) continue;
        const set = worn.get(id);
        if (set) {
          worn.delete(id);
          worn.set(id, set);
        } else void dress(id, layers);
      }
      for (const id of [...worn.keys()].slice(0, Math.max(0, worn.size - KEEP))) undress(id);
    },
    /** Once a frame. */
    step() {
      queue.shift()?.();
    },
    dispose() {
      queue.length = 0;
      [...worn.keys()].forEach(undress);
    },
  };
}
