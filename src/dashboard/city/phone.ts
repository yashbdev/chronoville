/**
 * A resident's telephone. It comes out of the hip pocket, is held at the ear or in front of the
 * chest, and goes back. Where the handset should be is settled first; the arm, wrist and fingers are
 * then bent to hold it, on top of whatever movement they are in, so it works standing, sitting and
 * walking. Distances are in the models' own centimetres.
 */
import * as THREE from 'three';

/** At the ear, typing with both thumbs, holding it to read, or watching it ring. */
export type PhoneUse = 'ear' | 'type' | 'read' | 'ring';

/** Seconds to take it out and bring it up, and to put it away again. */
const OUT = 0.8;
/** How much of that is the reach down to the pocket, before the handset appears. */
const REACH = 0.3;

const shell = new THREE.BoxGeometry(7.2, 14.4, 0.9);
const glass = new THREE.PlaneGeometry(6.4, 13.4);
const dark = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.4, metalness: 0.5 });
const lit = new THREE.MeshBasicMaterial({ color: 0x9fd8ff });
const ringing = new THREE.MeshBasicMaterial({ color: 0x7dffb0 });

const FINGERS = ['1', '2', '3', '4'];
type Arm = {
  upper: THREE.Object3D;
  fore: THREE.Object3D;
  hand: THREE.Object3D;
  /** Index, middle, ring and little finger, each from the knuckle to the tip. */
  fingers: THREE.Object3D[][];
  thumb: THREE.Object3D[];
  side: 1 | -1;
};

function armOf(body: THREE.Object3D, letter: 'R' | 'L', held: ReadonlySet<string>): Arm | null {
  const bone = (part: string) => body.getObjectByName(`Bip01_${letter}_${part}`);
  const [upper, fore, hand] = ['UpperArm', 'Forearm', 'Hand'].map(bone);
  // A hand already carrying something is left to it.
  if (!upper || !fore || !hand || [...held].some((t) => t.startsWith(upper.name + '.')))
    return null;
  const chain = (finger: string) =>
    ['', '1', '2']
      .map((joint) => bone(`Finger${finger}${joint}`))
      .filter(Boolean) as THREE.Object3D[];
  return {
    upper,
    fore,
    hand,
    fingers: FINGERS.map(chain),
    thumb: chain('0'),
    side: letter === 'R' ? 1 : -1,
  };
}

/** A place beside the head, as [their right, up, forwards], and the way the hand holds there. */
type Hold = {
  /** The middle of the handset. */
  at: number[];
  /** Which way the screen faces, and which way its top points. */
  face: number[];
  top: number[];
  /** Which way the fingers run, and how far they close. */
  grip: number[];
  curl: number;
};
const holds = (use: PhoneUse, side: number): Hold =>
  use === 'ear'
    ? {
        at: [10.4 * side, 4, 4.5],
        face: [-side, 0, 0.12],
        top: [0, 0.82, -0.57],
        grip: [-0.1 * side, 0.9, -0.42],
        curl: 0.2,
      }
    : {
        at: [(use === 'type' ? 0.5 : 4) * side, -21, 29],
        face: [-0.1 * side, 0.66, -0.75],
        top: [0, 0.75, 0.66],
        grip: [-0.72 * side, 0.5, 0.48],
        curl: 0.42,
      };

const v = () => new THREE.Vector3();
const q = () => new THREE.Quaternion();
const [S, E, W, T, dir, pole, from, to, fwd, right, head] = Array.from({ length: 11 }, v);
const up = new THREE.Vector3(0, 1, 0);
const [turn, world, parent] = [q(), q(), q()];
const basis = new THREE.Matrix4();

/** Turns a bone by a rotation given in the world. */
function rotate(bone: THREE.Object3D, by: THREE.Quaternion) {
  bone.getWorldQuaternion(world).premultiply(by);
  bone.parent!.getWorldQuaternion(parent).invert();
  bone.quaternion.copy(parent.multiply(world));
  bone.updateWorldMatrix(false, true);
}

/** Turns a bone so that what points one way in the world points another. */
function swing(bone: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  rotate(bone, turn.setFromUnitVectors(a.normalize(), b.normalize()));
}

/** Brings the wrist to `target`, the elbow hanging down and a little outwards. */
function reach(arm: Arm, target: THREE.Vector3, weight: number) {
  const before = [arm.upper.quaternion.clone(), arm.fore.quaternion.clone()];
  arm.upper.getWorldPosition(S);
  arm.fore.getWorldPosition(E);
  arm.hand.getWorldPosition(W);
  const a = S.distanceTo(E);
  const b = E.distanceTo(W);
  const d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, S.distanceTo(target)));
  dir.subVectors(target, S).normalize();
  pole
    .set(0, -1, 0)
    .addScaledVector(right, 0.6 * arm.side)
    .addScaledVector(fwd, -0.1);
  pole.addScaledVector(dir, -pole.dot(dir)).normalize();
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  from.subVectors(E, S);
  to.copy(dir)
    .multiplyScalar(cos)
    .addScaledVector(pole, Math.sqrt(Math.max(0, 1 - cos * cos)));
  swing(arm.upper, from, to);
  arm.fore.getWorldPosition(E);
  arm.hand.getWorldPosition(W);
  T.copy(S).addScaledVector(dir, d);
  swing(arm.fore, from.subVectors(W, E), to.subVectors(T, E));
  arm.upper.quaternion.slerp(before[0], 1 - weight);
  arm.fore.quaternion.slerp(before[1], 1 - weight);
  arm.upper.updateWorldMatrix(false, true);
}

/** The turn that takes the axes to a hand (or handset) pointing along `along`, facing `normal`. */
function framed(along: THREE.Vector3, normal: THREE.Vector3, out: THREE.Quaternion) {
  const y = along.clone().normalize();
  const z = normal.clone().addScaledVector(y, -normal.dot(y)).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(y.clone().cross(z), y, z));
}

const [along, across, palm, spot] = Array.from({ length: 4 }, v);
/** Which way a hand's fingers run and its palm faces, as it is now. */
function handAxes(arm: Arm) {
  arm.hand.getWorldPosition(W);
  arm.fingers[1][0].getWorldPosition(along).sub(W).normalize();
  arm.fingers[0][0].getWorldPosition(across);
  arm.fingers[3][0].getWorldPosition(spot);
  across.sub(spot).normalize();
  palm.crossVectors(across, along).multiplyScalar(arm.side).normalize();
}

export function createPhone(group: THREE.Group, body: THREE.Object3D, held: ReadonlySet<string>) {
  const right_ = armOf(body, 'R', held);
  const left_ = armOf(body, 'L', held);
  const main = right_ ?? left_;
  const other = right_ && left_;
  const skull = body.getObjectByName('Bip01_Head');
  const hip = main && body.getObjectByName(`Bip01_${main.side > 0 ? 'R' : 'L'}_Thigh`);
  // A hand without fingers to close is not one to hold anything with.
  const able = !!main && !!skull && !!hip && main.fingers.every((f) => f.length);
  let handset: THREE.Group | null = null;
  let screen: THREE.Mesh | null = null;
  /** 0 put away, 1 in use. */
  let out = 0;
  let second = 0;
  let use: PhoneUse = 'read';
  /** The hold as it is now: it moves smoothly from one use to the next. */
  let now: Hold | null = null;
  let saved: [THREE.Object3D, THREE.Quaternion][] = [];
  const keep = (...bones: THREE.Object3D[]) => {
    for (const bone of bones) saved.push([bone, bone.quaternion.clone()]);
  };

  /** Turns a hand to lie along `grip` with the palm towards `normal`, and closes the fingers. */
  function hold(
    arm: Arm,
    grip: THREE.Vector3,
    normal: THREE.Vector3,
    weight: number,
    curl: number,
    thumb: number,
    fine: boolean
  ) {
    handAxes(arm);
    const have = framed(along, palm, q());
    const want = framed(grip, normal, q());
    keep(arm.hand);
    rotate(arm.hand, q().slerp(want.multiply(have.invert()), weight));
    // Too far off to see a finger move.
    if (!fine) return;
    handAxes(arm);
    // About this axis, a finger closes towards the palm.
    const axis = along.clone().cross(palm).normalize();
    for (const finger of arm.fingers)
      finger.forEach((joint, i) => {
        keep(joint);
        rotate(joint, turn.setFromAxisAngle(axis, curl * weight * (i ? 1 : 0.6)));
      });
    arm.thumb.slice(1).forEach((joint) => {
      keep(joint);
      rotate(joint, turn.setFromAxisAngle(axis, thumb * weight));
    });
  }

  return {
    /** Before the movements are worked out again. */
    release() {
      // Backwards, so that a bone kept twice ends as it began.
      for (let i = saved.length - 1; i >= 0; i--) saved[i][0].quaternion.copy(saved[i][1]);
      saved = [];
    },
    apply(wanted: PhoneUse | null, t: number, dt: number, fine = true) {
      if (!able) return;
      if (wanted) use = wanted;
      // A jump in time shows it at once.
      out = dt ? Math.min(1, Math.max(0, out + ((wanted ? 1 : -1) * dt) / OUT)) : wanted ? 1 : 0;
      const ease = dt ? 1 - Math.exp(-dt * 7) : 1;
      second += ((wanted === 'type' ? 1 : 0) - second) * ease;
      if (out <= 0) {
        now = null;
        if (handset) handset.visible = false;
        return;
      }
      const goal = holds(use, main.side);
      if (!now) now = goal;
      else {
        for (const key of ['at', 'face', 'top', 'grip'] as const)
          now[key] = now[key].map((n, i) => n + (goal[key][i] - n) * ease);
        now.curl += (goal.curl - now.curl) * ease;
      }

      group.updateWorldMatrix(true, true);
      group.getWorldQuaternion(world);
      fwd.set(0, 0, 1).applyQuaternion(world);
      // Their own right, facing forwards.
      right.set(-1, 0, 0).applyQuaternion(world);
      skull.getWorldPosition(head);
      main.upper.getWorldPosition(S);
      main.fore.getWorldPosition(E);
      const cm = S.distanceTo(E) / 28.6;
      const way = ([r, u, f]: number[]) =>
        v().addScaledVector(right, r).addScaledVector(up, u).addScaledVector(fwd, f);
      const place = (offset: number[]) => way(offset).multiplyScalar(cm).add(head);

      // Down to the pocket first, then up with it, swinging clear of the body on the way.
      const down = Math.min(1, out / REACH);
      const s = THREE.MathUtils.smoothstep(out, REACH, 1);
      const bulge = Math.sin(s * Math.PI);
      const pocket = hip.getWorldPosition(v());
      pocket.add(way([11 * main.side, 2, 4]).multiplyScalar(cm));

      const centre = place(now.at);
      const face = way(now.face).normalize();
      const top = way(now.top).normalize();
      const grip = way(now.grip).normalize();
      // The wrist is behind the handset and below it.
      const wrist = centre
        .clone()
        .addScaledVector(face, -2.6 * cm)
        .addScaledVector(grip, -7 * cm);
      const rest = q();
      framed(grip, face, rest);
      // Put away it lies flat against the hip, screen inwards.
      const stowedGrip = way([0, -1, 0]);
      const stowedFace = way([-main.side, 0, 0]);
      const stowed = framed(stowedGrip, stowedFace, q());
      const hand = stowed.clone().slerp(rest, s);
      const handGrip = v().set(0, 1, 0).applyQuaternion(hand);
      const handFace = v().set(0, 0, 1).applyQuaternion(hand);
      const target = pocket
        .clone()
        .lerp(wrist, s)
        .add(way([11 * main.side, 0, 15]).multiplyScalar(cm * bulge));

      keep(main.upper, main.fore);
      reach(main, target, down);
      const typing = use === 'type' && s > 0.95;
      const tap = (phase: number) => (typing ? Math.max(0, Math.sin(t * 13 + phase)) * 0.35 : 0);
      hold(main, handGrip, handFace, down, now.curl * s, 0.2 + tap(0), fine);

      if (other && second > 0.01 && s > 0.5) {
        const its = way([0.66 * main.side, 0.5, 0.56]).normalize();
        const under = centre
          .clone()
          .addScaledVector(face, -3 * cm)
          .addScaledVector(its, -8 * cm);
        keep(left_!.upper, left_!.fore);
        reach(left_!, under, second * s);
        hold(left_!, its, face, second * s, 0.35, 0.25 + tap(Math.PI), fine);
      }

      if (!handset) {
        handset = new THREE.Group();
        screen = new THREE.Mesh(glass, lit);
        screen.position.z = 0.47;
        handset.add(new THREE.Mesh(shell, dark), screen);
        group.add(handset);
      }
      handset.visible = out > REACH;
      screen!.material = use === 'ring' && Math.sin(t * 9) > 0 ? ringing : lit;
      // The handset keeps its place in the hand, wherever the hand has got to.
      handAxes(main);
      const moved = framed(along, palm, q()).multiply(framed(handGrip, handFace, q()).invert());
      const intended = framed(top, face, q());
      const carried = framed(stowedGrip, stowedFace, q());
      const pose = hand.clone().multiply(rest.clone().invert()).multiply(intended);
      pose.slerp(carried, 1 - s);
      const offset = centre
        .clone()
        .sub(wrist)
        .applyQuaternion(hand.clone().multiply(rest.invert()));
      main.hand.getWorldPosition(W);
      spot.copy(offset).applyQuaternion(moved).add(W);
      // A telephone that is ringing shakes in the hand.
      if (use === 'ring') spot.addScaledVector(right, Math.sin(t * 70) * 0.25 * cm);
      handset.position.copy(group.worldToLocal(spot));
      group.getWorldQuaternion(parent).invert();
      handset.quaternion.copy(parent.multiply(moved.multiply(pose)));
    },
  };
}
