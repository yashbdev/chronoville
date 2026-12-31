/** Camera moves: an arrival, smooth focus on people and places, and following someone. */
import * as THREE from 'three';

type Controls = { target: THREE.Vector3; update: () => void };
type Orbit = { radius: number; phi: number; theta: number };

/** Writes where somebody is now into the vector given. */
type Follow = (out: THREE.Vector3) => THREE.Vector3;
/** The opening view: low over the front of the square, the café on the left and the metro on the right. */
const HOME = { x: -3, y: 3.4, z: 7, radius: 64, phi: 1.322, theta: -0.15 };
/** The height the camera looks at when it is on a resident. */
export const EYE_LEVEL = 1.9;
export const MIN_DISTANCE = 7;
export const MAX_DISTANCE = 190;

/** The direction from which someone is seen with the fountain behind the camera. */
export const inward = (at: THREE.Vector3) => Math.atan2(-at.x, -at.z);

/** How far to one side of straight ahead someone is seen from, so that an arm and ear show. */
const FRONT = 0.45;

/** Turns and tilts to try when something is in the way, smallest change first. */
const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25, 1.8, -1.8, 2.5, -2.5, Math.PI];

export function createRig(
  camera: THREE.PerspectiveCamera,
  controls: Controls,
  /** Whether to cut instead of glide. */
  still: () => boolean,
  /** Whether something stands between these two points. */
  blocked: (eye: THREE.Vector3, target: THREE.Vector3) => boolean
) {
  const spherical = new THREE.Spherical();
  const probe = new THREE.Vector3();
  const mark = new THREE.Vector3();
  const person = new THREE.Vector3();
  /** The resident who must stay visible, if one is selected. */
  let watched: Follow | null = null;
  let hidden = 0;
  let escape: { phi: number; theta: number; radius: number } | null = null;
  const offset = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let move: { from: Orbit; to: Orbit; start: THREE.Vector3; time: number; length: number } | null =
    null;
  /** Where the camera should look, read each frame because people move. */
  let subject: ((out: THREE.Vector3) => THREE.Vector3) | null = null;
  let tracking = false;
  /** Seconds since the visitor last turned the view themselves. */
  let idle = 10;
  /** While someone is being talked to: the way they face. */
  let front: (() => number) | null = null;
  /** The view to go back to afterwards, unless something else was chosen meanwhile. */
  let before: {
    orbit: Orbit;
    target: THREE.Vector3;
    watched: Follow | null;
    tracking: boolean;
  } | null = null;

  const orbit = (): Orbit => {
    spherical.setFromVector3(offset.copy(camera.position).sub(controls.target));
    return { radius: spherical.radius, phi: spherical.phi, theta: spherical.theta };
  };
  const place = (o: Orbit) => {
    camera.position.setFromSphericalCoords(o.radius, o.phi, o.theta).add(controls.target);
  };
  /** Whether someone at `at` can be seen from this orbit around `centre`. */
  const sees = (at: THREE.Vector3, centre: THREE.Vector3, o: Orbit) => {
    probe.setFromSphericalCoords(o.radius, o.phi, o.theta).add(centre);
    // Head and body both have to show.
    return !blocked(probe, mark.set(at.x, 1.5, at.z)) && !blocked(probe, mark.set(at.x, 2.6, at.z));
  };
  /** The least change of view that shows them: turn first, then look from higher or closer. */
  const clearView = (at: THREE.Vector3, centre: THREE.Vector3, want: Orbit) => {
    for (const [phi, near] of [
      [want.phi, 1],
      [want.phi - 0.25, 1],
      [0.72, 1],
      [0.72, 0.65],
      [0.42, 0.75],
    ])
      for (const turn of TURNS) {
        const o = {
          radius: Math.max(MIN_DISTANCE, want.radius * near),
          phi,
          theta: want.theta + turn,
        };
        if (sees(at, centre, o)) return o;
      }
    return null;
  };
  const glide = (to: Partial<Orbit>, length: number) => {
    const from = orbit();
    const next = { ...from, ...to };
    // Turn the short way round.
    next.theta =
      from.theta + Math.atan2(Math.sin(next.theta - from.theta), Math.cos(next.theta - from.theta));
    move = {
      from,
      to: next,
      start: controls.target.clone(),
      time: 0,
      length: still() ? 0 : length,
    };
  };
  /** Narrow screens stand further back so the whole block still fits. */
  const homeRadius = () => HOME.radius * Math.min(1.85, Math.max(1, 1.45 / camera.aspect));
  const home = (length = 1.5) => {
    subject = (out) => out.set(HOME.x, HOME.y, HOME.z);
    tracking = false;
    before = null;
    glide({ radius: homeRadius(), phi: HOME.phi, theta: HOME.theta }, length);
  };

  return {
    home,
    /** Sweeps in from high above the clouds, or is simply there. */
    arrive(sweep: boolean) {
      controls.target.set(HOME.x, HOME.y, HOME.z);
      if (still() || !sweep) place({ radius: homeRadius(), phi: HOME.phi, theta: HOME.theta });
      else {
        place({ radius: homeRadius() * 1.85, phi: 0.62, theta: -1.15 });
        home(3.6);
      }
    },
    focus(at: (out: THREE.Vector3) => THREE.Vector3, radius: number, phi: number, theta?: number) {
      subject = at;
      escape = null;
      idle = 10;
      before = null;
      let want = { radius, phi, theta: theta ?? orbit().theta };
      if (watched) {
        watched(person);
        want = clearView(person, at(goal), want) ?? want;
      }
      glide(want, 1.4);
    },
    /** Comes close to someone being talked to, in front of them, and stays with them. */
    meet(at: (out: THREE.Vector3) => THREE.Vector3, facing: () => number, radius: number) {
      before ??= { orbit: orbit(), target: controls.target.clone(), watched, tracking };
      watched = at;
      hidden = 0;
      escape = null;
      idle = 10;
      front = facing;
      tracking = true;
      subject = (out) => at(out).setY(EYE_LEVEL);
      const want = { radius, phi: 1.36, theta: facing() + FRONT };
      glide(clearView(at(person), subject(goal), want) ?? want, 1.2);
    },
    /** The talk is over: back to the view it began from. */
    part() {
      front = null;
      if (!before) return;
      const { target, orbit: to, watched: was, tracking: followed } = before;
      before = null;
      watched = was;
      escape = null;
      tracking = followed && !!was;
      subject = tracking ? (out) => was!(out).setY(EYE_LEVEL) : (out) => out.copy(target);
      glide(to, 1.2);
    },
    /** Names who must not be hidden behind buildings or trees. */
    watch(at: ((out: THREE.Vector3) => THREE.Vector3) | null) {
      watched = at;
      hidden = 0;
      escape = null;
    },
    /** Whether the watched resident is in view right now. */
    canSee() {
      return !watched || sees(watched(person), controls.target, orbit());
    },
    /** Keeps the current subject in the middle of the view as it moves. */
    track(on: boolean) {
      tracking = on;
      if (on) before = null;
      // The move that centred them may be long over, or cut short by the visitor's own hand.
      const at = watched;
      if (on && at) subject = (out) => at(out).setY(EYE_LEVEL);
    },
    zoom(factor: number) {
      const radius = THREE.MathUtils.clamp(orbit().radius * factor, MIN_DISTANCE, MAX_DISTANCE);
      if (!tracking) subject = null;
      glide({ radius }, 0.4);
    },
    rotate(radians: number) {
      if (!tracking) subject = null;
      glide({ theta: orbit().theta + radians }, 0.45);
    },
    /** A hand on the controls always wins over an automatic move. */
    interrupt() {
      idle = 0;
      escape = null;
      move = null;
      if (!tracking) subject = null;
    },
    update(delta: number) {
      idle += delta;
      if (move) {
        move.time += delta;
        const k = move.length ? Math.min(1, move.time / move.length) : 1;
        const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
        if (subject) controls.target.lerpVectors(move.start, subject(goal), e);
        const mix = (key: keyof Orbit) => move!.from[key] + (move!.to[key] - move!.from[key]) * e;
        place({ radius: mix('radius'), phi: mix('phi'), theta: mix('theta') });
        if (k === 1) {
          move = null;
          if (!tracking) subject = null;
        }
      } else if (tracking && subject) {
        const o = orbit();
        // Beyond the ring road, drift to the square's side so buildings never block the view.
        subject(goal);
        // Someone being talked to is followed round to their face; anyone else far out is
        // looked at from the square's side.
        if (idle > 3 && !escape && (front || Math.hypot(goal.x, goal.z) > 17)) {
          const turn = (front ? front() + FRONT : inward(goal)) - o.theta;
          const step = Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-delta * 1.1));
          if (!watched || sees(goal, goal, { ...o, theta: o.theta + step })) o.theta += step;
        }
        // The further behind, the faster it catches up, so ten times speed stays in view.
        const lag = controls.target.distanceTo(subject(goal));
        controls.target.lerp(goal, still() ? 1 : 1 - Math.exp(-delta * (7 + lag * 10)));
        place(o);
      } else {
        // Panning stops at the edge of the island.
        const flat = Math.hypot(controls.target.x, controls.target.z);
        const y = THREE.MathUtils.clamp(controls.target.y, 0, 26);
        if (flat > 40 || y !== controls.target.y) {
          const o = orbit();
          const k = Math.min(1, 40 / (flat || 1));
          controls.target.set(controls.target.x * k, y, controls.target.z * k);
          place(o);
        }
      }
      this.keepInSight(delta);
    },
    /** Swings round, gently, when the watched resident has been hidden for a moment. */
    keepInSight(delta: number) {
      // The visitor's own hand, and a move already under way, come first.
      if (!watched || move || idle < 2.5) return;
      watched(person);
      // Someone who has walked off while nobody is following is left to go.
      if (Math.hypot(person.x - controls.target.x, person.z - controls.target.z) > 9) return;
      const o = orbit();
      hidden = sees(person, controls.target, o) ? 0 : hidden + delta;
      if (hidden > 0.3 && !escape) escape = clearView(person, controls.target, o);
      if (!escape) return;
      const k = still() ? 1 : 1 - Math.exp(-delta * 2.6);
      const turn = Math.atan2(Math.sin(escape.theta - o.theta), Math.cos(escape.theta - o.theta));
      o.theta += turn * k;
      o.phi += (escape.phi - o.phi) * k;
      o.radius += (escape.radius - o.radius) * k;
      place(o);
      if (Math.abs(turn) < 0.04 && Math.abs(escape.phi - o.phi) < 0.03) {
        escape = null;
        hidden = 0;
      }
    },
  };
}
export type Rig = ReturnType<typeof createRig>;
