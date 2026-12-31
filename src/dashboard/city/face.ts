/**
 * The residents' faces: a jaw that keeps time with the words over someone's head, eyelids, eyes,
 * brows and the corners of the mouth. They are joints of the models themselves, moved by a few
 * degrees or millimetres; nothing here changes the shape of a face at rest.
 */
import * as THREE from 'three';

export type Expression = {
  /** What they are saying right now, and for about how many seconds it stays on show. */
  line?: string | null;
  seconds?: number;
  /** 1 pleased, 0 at ease, -1 put out. */
  spirits?: number;
  /** 0 to 1: brows drawn down and together. */
  anger?: number;
  /** Time stands still: whatever was being said waits. */
  held?: boolean;
  /** Looking down at a screen, the eyes running along its lines. */
  reading?: boolean;
};

type Beat = { from: number; till: number; open: number };
const VOWELS = /[aeiouy]+/g;
/** The syllables of a line, as openings of the mouth in units of one syllable's time. */
function beatsOf(text: string) {
  const beats: Beat[] = [];
  let at = 0;
  for (const word of text.toLowerCase().split(/\s+/)) {
    for (const [vowel] of word.matchAll(VOWELS)) {
      const open = /a|o/.test(vowel) ? 1 : /e/.test(vowel) ? 0.72 : 0.5;
      beats.push({ from: at, till: at + 1, open });
      at += 1;
    }
    at += /[.!?…]$/.test(word) ? 1.6 : /[,;:—-]$/.test(word) ? 0.9 : 0.25;
  }
  return { beats, long: at };
}
const spoken = new Map<string, ReturnType<typeof beatsOf>>();
function speechOf(text: string) {
  let found = spoken.get(text);
  if (!found) {
    if (spoken.size > 60) spoken.clear();
    spoken.set(text, (found = beatsOf(text)));
  }
  return found;
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const turn = new THREE.Quaternion();
const more = new THREE.Quaternion();
const shift = new THREE.Vector3();
const chance = (n: number) => {
  const s = Math.sin(n * 91.345) * 47453.5453;
  return s - Math.floor(s);
};
const damp = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

/** Null for a figure without a movable face. `seed` keeps people from blinking together. */
export function createFace(body: THREE.Object3D, skeleton: THREE.Skeleton, seed: number) {
  const boneOf = (name: string) => body.getObjectByName(`Bip01_${name}`);
  const head = skeleton.bones.findIndex((b) => b.name === 'Bip01_Head');
  if (head < 0 || !boneOf('MJaw')) return null;
  // Turns and shifts are given the way the model faces, and carried over into the head's own axes.
  const inward = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().extractRotation(skeleton.boneInverses[head])
  );
  const outward = inward.clone().invert();
  const part = (name: string) => {
    const bone = boneOf(name);
    if (!bone) return null;
    const [rest, at] = [bone.quaternion.clone(), bone.position.clone()];
    return {
      at,
      /** Turns the part by `q` and moves it by `by`, in centimetres, from where it rests. */
      set(q: THREE.Quaternion | null, by?: THREE.Vector3) {
        if (q) bone.quaternion.copy(inward).multiply(q).multiply(outward).multiply(rest);
        if (by) bone.position.copy(by).applyQuaternion(inward).add(at);
      },
      /** Turns the part about another point of the head, as a lid slides over the eye. */
      about(q: THREE.Quaternion, centre: THREE.Vector3) {
        this.set(q);
        bone.position.copy(at).sub(centre).applyQuaternion(outward).applyQuaternion(q);
        bone.position.applyQuaternion(inward).add(centre);
      },
    };
  };
  const jaw = part('MJaw')!;
  const sides = ([-1, 1] as const).map((side) => {
    const s = side < 0 ? 'R' : 'L';
    return {
      side,
      lid: part(`${s}EyeBlinkTop`),
      eye: part(`${s}Eye`),
      corner: part(`${s}MouthCorner`),
      inner: part(`${s}InnerEyebrow`),
      outer: part(`${s}OuterEyebrow`),
      lip: part(`${s}Upperlip`),
    };
  });

  let line: string | null = null;
  /** How far into the line they are, in seconds. */
  let into = 0;
  let open = 0;
  let smile = 0;
  let brows = 0;
  let frown = 0;
  let asks = 0;
  let blinkAt = 1 + chance(seed) * 3;
  let blinks = 0;
  let clock = 0;
  const gaze = { x: 0, y: 0, toX: 0, toY: 0, next: 0 };

  return {
    /** How strongly the voice sounds at this moment, for the nods that go with it. */
    voice: () => open,
    update(
      dt: number,
      { line: said = null, seconds = 3, spirits = 0, anger = 0, held, reading }: Expression
    ) {
      clock += dt;
      if (said !== line) {
        line = said;
        into = 0;
        asks = said?.includes('?') ? 1 : 0;
      } else if (!held) into += dt;

      let goal = 0;
      if (line && !held) {
        const { beats, long } = speechOf(line);
        // Unhurried if there is time, and never faster than anyone can speak.
        const each = Math.min(0.3, Math.max(0.12, (seconds * 0.88) / Math.max(1, long)));
        const at = into / each;
        const beat = beats.find((b) => at < b.till);
        if (beat && at >= beat.from)
          goal = beat.open * (0.3 + 0.7 * Math.sin((at - beat.from) * Math.PI));
      }
      open = damp(open, goal, 26, dt);
      smile = damp(smile, Math.max(0, spirits) * (line ? 0.7 : 1), 3, dt);
      frown = damp(frown, Math.max(0, -spirits), 3, dt);
      const lift = line ? (asks ? 1 : 0.25 + 0.5 * open) : 0.12 + 0.2 * smile;
      brows = damp(brows, lift, 5, dt);

      if (clock > blinkAt + 0.2) blinkAt = clock + 1.8 + chance(seed + ++blinks * 7.3) * 3.6;
      const lids = clock > blinkAt ? Math.sin(((clock - blinkAt) / 0.2) * Math.PI) ** 0.7 : 0;
      if (clock > gaze.next) {
        gaze.next = clock + 0.7 + chance(clock + seed) * 1.8;
        gaze.toX = (chance(clock * 3 + seed) - 0.5) * 0.16;
        gaze.toY = (chance(clock * 5 + seed) - 0.5) * 0.08;
      }
      const down = reading ? 0.2 : 0;
      const scan = reading ? Math.sin(clock * 2.6 + seed) * 0.07 : 0;
      gaze.x = damp(gaze.x, reading ? scan : gaze.toX, 30, dt);
      gaze.y = damp(gaze.y, gaze.toY + down, 30, dt);

      jaw.set(turn.setFromAxisAngle(X, open * 0.12));
      for (const { side, lid, eye, corner, inner, outer, lip } of sides) {
        if (eye) {
          eye.set(turn.setFromAxisAngle(Y, gaze.x).multiply(more.setFromAxisAngle(X, gaze.y)));
          lid?.about(turn.setFromAxisAngle(X, lids * 0.72 + gaze.y * 0.5 + smile * 0.05), eye.at);
        }
        corner?.set(
          null,
          shift.set(
            side * (0.22 * smile - 0.16 * open),
            0.3 * smile - 0.22 * frown - 0.35 * open,
            -0.1 * smile
          )
        );
        lip?.set(null, shift.set(0, 0.1 * open, 0));
        inner?.set(
          null,
          shift.set(
            -side * (0.1 * frown + 0.22 * anger),
            0.32 * brows - 0.25 * frown + 0.12 * asks * brows - 0.45 * anger,
            0
          )
        );
        outer?.set(null, shift.set(0, 0.26 * brows - 0.1 * frown, 0));
      }
    },
  };
}
