/**
 * Where everyone is drawn, and how far each door is open. The simulation only knows that someone
 * walks to a point near a building's middle and is then indoors; here the last steps are led through
 * the real doorway, and the first steps out of it. Everything follows from the simulated time and
 * state alone, so doors and walkers agree at any speed, when paused, and after going back in time.
 */
import type { PersonId } from '../../data/people';
import { WALK_SPEED, type Agent, type CityState } from '../sim/engine';
import { INSIDE, NODES, lengthOf } from '../sim/places';
import { DOORWAYS, HALL, placed, type Doorway } from './doorways';
import { OUTER_WALK, placeById, type PlaceId } from './map';

/** People step a little faster on the way through a door, to keep the simulation's time. */
const HASTE = 1.4;
/** Standing back from the door while someone else comes through. */
const HOLD = 1.75;
/** Minutes between two people crossing the same threshold, by who goes first and second. */
const GAP = { inin: 0.45, outout: 0.45, outin: 0.95, inout: 1.3 };
/** Minutes a door takes to open and to close, and to be open before anyone reaches it. */
const OPENING = 0.5;
const CLOSING = 0.55;
const READY = 0.25;
/** The ground people walk on, away from any doorstep. */
const GROUND = 0.13;
/** Which side to pass each other on, on the way to the door. */
const ASIDE = -0.42;
/** Longest wait allowed for when a walk's pace is worked out. */
const SLACK = 1.1;
/** How far before the kerb people notice that they will have to wait. */
const AHEAD = 4;
/** Ground over which a walk gathers pace or comes to a stop, and over which it makes up for that. */
const RAMP = 1.3;
const REGAIN = 7;
/** How far before and after a corner the turn begins and ends. */
const BEND = 0.75;

const inside = new Map([...INSIDE].map(([place, node]) => [node, place]));
const smooth = (from: number, to: number, n: number) => {
  const t = Math.min(1, Math.max(0, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

type Leg = { x: number; z: number; s: number };
type Way = {
  place: PlaceId;
  door: Doorway;
  /** From the depths of the hall to the kerb. */
  legs: Leg[];
  /** Length from the hall to the threshold, and to the kerb. */
  hall: number;
  long: number;
  /** The same stretch as the simulation measures it. */
  sim: number;
};

const measure = (points: ReadonlyArray<readonly [number, number]>) => {
  let s = 0;
  return points.map(([x, z], i): Leg => {
    if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    return { x, z, s };
  });
};

const ways = new Map<string, Way>();
/** The way between a building's hall and the kerb. People leave by the other side than they came in by. */
function wayOf(place: PlaceId, going: 'in' | 'out') {
  const key = going + place;
  const known = ways.get(key);
  if (known) return known;
  const door = DOORWAYS[place]!;
  const { radius, half } = placeById(place);
  const { at } = placed(place);
  const side = going === 'in' ? 1 : -1;
  const plan = [
    [side * (HALL.wide - 0.65), door.z - HALL.deep + 0.55],
    [side * 0.08, door.z - HALL.narrow - 0.45],
    [0, door.z],
    [0, radius - OUTER_WALK],
  ] as const;
  const legs = measure(plan.map(([x, z]) => at(x, z)));
  const way = {
    place,
    door,
    legs,
    hall: legs[2].s,
    long: legs[3].s,
    sim: radius - OUTER_WALK - half[1] + 0.9,
  };
  ways.set(key, way);
  return way;
}

type Route = {
  /** Everything between the two kerbs, or whole if no door is involved. */
  legs: Leg[];
  walk: number;
  out: Way | null;
  into: Way | null;
  long: number;
};
const routes = new WeakMap<ReadonlyArray<number>, Route>();
function routeOf(path: ReadonlyArray<number>): Route {
  const known = routes.get(path);
  if (known) return known;
  const from = path.length > 1 ? inside.get(path[0]) : undefined;
  const to = path.length > 1 ? inside.get(path.at(-1)!) : undefined;
  // Turned back before reaching the kerb, a walk from a door to a door has no open ground in it,
  // and is drawn as the few steps it is.
  const doors = !(from && to && path.length <= 4);
  const out = from && doors ? wayOf(from, 'out') : null;
  const into = to && doors ? wayOf(to, 'in') : null;
  // A path to or from the indoors always goes by way of the doorstep and the kerb.
  const open = path.slice(out ? 2 : 0, into ? path.length - 2 : path.length);
  const legs = measure(open.map((n) => [-NODES[n].x, NODES[n].z]));
  const route = {
    legs,
    walk: lengthOf(path),
    out,
    into,
    long: legs[legs.length - 1].s + (out?.long ?? 0) + (into?.long ?? 0),
  };
  routes.set(path, route);
  return route;
}

/** How much quicker than usual a walk has to be near its doors to come out on time. */
const paceOf = (walk: number, way: Way, doors: number) => {
  const room = walk / doors;
  return Math.max(HASTE, (room + way.long - way.sim) / Math.max(1, room - SLACK));
};
const speedOf = (pace: number) => pace * WALK_SPEED;

/* ------------------------------ At the doors ------------------------------- */

type Crossing = {
  who: PersonId;
  way: Way;
  going: 'in' | 'out';
  /** The minute they step over the threshold, and how long they were asked to wait first. */
  at: number;
  wait: number;
  /** How far back from the door they do that: behind anyone else who is waiting. */
  back: number;
  /** Whether the wait was plain in time to slow down instead. */
  eased: boolean;
  /** When it was settled that they would come this way. */
  known: number;
  pace: number;
  /** For those going in: when they are done. */
  end: number;
};

/** Where someone who sees they will have to wait starts to slow down, as `r` in `leftOf`. */
const slowFrom = ({ way, pace }: Pick<Crossing, 'way' | 'pace'>) => {
  const left = way.long + AHEAD;
  return Math.max(left - way.long + way.sim, left / pace);
};

/** Everyone who is coming through a door, or has just done so, in the order they get to go. */
function crossingsOf(state: CityState) {
  const doors = new Map<PlaceId, Array<Crossing & { turn: number }>>();
  const add = (c: Omit<Crossing, 'wait' | 'back' | 'eased'>, turn: number) => {
    const list = doors.get(c.way.place) ?? [];
    list.push({ ...c, wait: 0, back: HOLD, eased: false, turn });
    doors.set(c.way.place, list);
  };
  const goingIn = (who: PersonId, way: Way, end: number, walk: number, doorsOnWay: number) => {
    const pace = paceOf(walk, way, doorsOnWay);
    const at = end - way.hall / speedOf(pace);
    const known = end - walk / WALK_SPEED;
    add({ who, way, going: 'in', at, known, pace, end }, at - HOLD / speedOf(pace));
  };
  for (const a of state.agents) {
    if (a.path) {
      const { out, into, walk } = routeOf(a.path);
      const start = state.minute - a.walked / WALK_SPEED;
      const count = out && into ? 2 : 1;
      if (out) {
        const pace = paceOf(walk, out, count);
        const at = start + out.hall / speedOf(pace);
        add({ who: a.id, way: out, going: 'out', at, known: start, pace, end: 0 }, start);
      }
      if (into) goingIn(a.id, into, start + walk / WALK_SPEED, walk, count);
    }
    if (a.came && DOORWAYS[a.came.place])
      goingIn(a.id, wayOf(a.came.place, 'in'), a.came.at, a.came.walk, a.came.doors);
  }
  for (const list of doors.values()) {
    list.sort((p, q) => p.turn - q.turn || (p.who < q.who ? -1 : 1));
    list.forEach((c, i) => {
      if (!i) return;
      const before = list[i - 1];
      const at = Math.max(c.at, before.at + GAP[`${before.going}${c.going}`]);
      c.wait = at - c.at;
      c.at = at;
      const slow = c.end - slowFrom(c) / WALK_SPEED;
      c.eased =
        c.wait > 0 &&
        c.going === 'in' &&
        c.known <= slow &&
        before.known <= slow &&
        (!before.wait || before.eased);
      if (c.wait > 0 && before.wait > 0 && c.going === 'in' && before.going === 'in')
        c.back = before.back + 1;
    });
  }
  return doors;
}

/** How far a door is open, from 0 to 1. */
function openness(list: ReadonlyArray<Crossing>, now: number) {
  let open = 0;
  const spans = list.map(({ at, going, way, known }) => ({
    from: at - READY - OPENING,
    // A door that swings inwards has to wait until whoever came in is clear of it.
    till: at + (going === 'out' ? 0.25 : way.door.leaf ? 0.62 : 0.32),
    known,
  }));
  spans.forEach(({ from, till }, i) => {
    open = Math.max(
      open,
      Math.min(smooth(from, from + OPENING, now), 1 - smooth(till, till + CLOSING, now))
    );
    // It is not worth closing for someone already on their way.
    const next = spans[i + 1];
    if (next && next.known <= till && next.from <= till + CLOSING + 0.35)
      if (now >= till && now <= next.from + OPENING) open = 1;
  });
  return open;
}

/* ------------------------------- On the way -------------------------------- */

export type Spot = {
  x: number;
  y: number;
  z: number;
  heading: number;
  /** How far to the left of the middle of the path they keep. */
  side: number;
  /** Whether they can be seen at all, and whether they are on foot. */
  shown: boolean;
  walking: boolean;
  /** How fast they walk: 1 in full stride, less while setting off and coming to a stop. */
  pace: number;
};

/**
 * A walk that starts from standing: how far someone is, `x` after setting off at an even pace, and
 * how fast they go there. What the first steps lose is made up for by the end of the stretch, so
 * the simulation's own times hold. The same read backwards brings a walk to a stop.
 */
function gather(x: number, stretch: number) {
  const zone = Math.min(REGAIN, stretch);
  if (x >= zone) return [x, 1] as const;
  const ramp = Math.min(RAMP, zone * 0.5);
  const full = zone / (zone - ramp / 2);
  if (x >= ramp) return [full * (x - ramp / 2), 1] as const;
  const q = Math.max(0, x / ramp);
  return [full * ramp * q ** 3 * (1 - q / 2), q * q * (3 - 2 * q)] as const;
}

/** A point some way along a chain of legs, and the direction there. Corners are walked in a curve. */
function along(legs: Leg[], s: number, bend = 0) {
  let i = 1;
  while (i < legs.length - 1 && legs[i].s < s) i++;
  const [a, b] = [legs[i - 1], legs[i] ?? legs[i - 1]];
  if (bend) {
    // The nearest corner, whichever side of it this is.
    const k = i > 1 && (i === legs.length - 1 || s - a.s < b.s - s) ? i - 1 : i;
    const [p, c, n] = [legs[k - 1], legs[k], legs[k + 1]];
    if (p && c && n) {
      const reach = Math.min(bend, (c.s - p.s) / 2, (n.s - c.s) / 2);
      const t = (s - c.s + reach) / (2 * reach);
      if (t > 0 && t < 1) {
        const [u, v] = [reach / (c.s - p.s), reach / (n.s - c.s)];
        const [x0, z0] = [c.x + (p.x - c.x) * u, c.z + (p.z - c.z) * u];
        const [x2, z2] = [c.x + (n.x - c.x) * v, c.z + (n.z - c.z) * v];
        const q = 1 - t;
        return {
          x: q * q * x0 + 2 * q * t * c.x + t * t * x2,
          z: q * q * z0 + 2 * q * t * c.z + t * t * z2,
          heading: Math.atan2(q * (c.x - x0) + t * (x2 - c.x), q * (c.z - z0) + t * (z2 - c.z)),
        };
      }
    }
  }
  const t = b.s > a.s ? Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s))) : 1;
  return {
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
    heading: Math.atan2(b.x - a.x, b.z - a.z),
  };
}

/** Someone `s` along the way out of a hall, whichever direction they are going in. */
function atDoor(way: Way, s: number, going: 'in' | 'out', lane: number): Spot {
  const { door, legs, hall, long } = way;
  const p = along(legs, s);
  const past = s - hall;
  const [low, high] = door.rise;
  // The hall has a level floor; outside, the ground falls away to the street.
  const up = past <= 0 ? 1 : smooth(low, high, door.z + past);
  const floor = door.y + 0.1;
  const passing = ASIDE * smooth(0.5, 1.7, past);
  return {
    ...p,
    heading: going === 'in' ? p.heading + Math.PI : p.heading,
    y: GROUND + (floor - GROUND) * up,
    side: passing + (lane - passing) * smooth(2, Math.max(2.5, long - hall), past),
    shown: true,
    walking: true,
    pace: 1,
  };
}

const waitIn = (doors: Map<PlaceId, Crossing[]>, who: PersonId, way: Way, going: 'in' | 'out') =>
  // The latest, for someone who has been here before.
  doors
    .get(way.place)
    ?.filter((c) => c.who === who && c.going === going)
    .at(-1);

/** What is left of the way in, `r` before the end as the simulation counts it. */
function leftOf(c: Crossing, r: number) {
  const { way, pace, wait, back } = c;
  const due = Math.min(r + way.long - way.sim, pace * r);
  if (c.eased) {
    const [far, near] = [slowFrom(c), (way.hall + HOLD) / pace - wait * WALK_SPEED];
    const [start, stop] = [way.long + AHEAD, way.hall + HOLD];
    if (r > near)
      return r > far ? due : stop + ((start - stop) * (r - near)) / Math.max(0.01, far - near);
  }
  const late = Math.min(way.hall + back, pace * (r + wait * WALK_SPEED));
  return Math.max(due, late, 0);
}

function spotOf(
  a: Agent,
  minute: number,
  fraction: number,
  doors: Map<PlaceId, Crossing[]>,
  lane: number
): Spot {
  if (!a.path) {
    const n = NODES[a.at];
    const rest = { x: -n.x, y: GROUND, z: n.z, heading: 0, side: 0, shown: !a.inside };
    if (a.inside && a.came?.place === a.place && DOORWAYS[a.place]) {
      const way = wayOf(a.place, 'in');
      const c = waitIn(doors, a.id, way, 'in');
      const left = c ? leftOf(c, (c.end - minute - fraction) * WALK_SPEED) : 0;
      if (left > 0) return atDoor(way, left, 'in', lane);
    }
    return { ...rest, walking: false, pace: 0 };
  }
  const { legs, walk, out, into, long } = routeOf(a.path);
  const w = a.walked + fraction * WALK_SPEED;
  let s = Math.min(w, walk);
  if (out && (!into || w < walk / 2)) {
    const c = waitIn(doors, a.id, out, 'out');
    s = Math.min(
      w + out.long - out.sim,
      (c?.pace ?? HASTE) * Math.max(0, w - (c?.wait ?? 0) * WALK_SPEED)
    );
  } else if (into) {
    const c = waitIn(doors, a.id, into, 'in');
    s = long - (c ? leftOf(c, walk - w) : 0);
  }
  // Whoever has to wait their turn is still further inside.
  if (out && s < out.long) return { ...atDoor(out, s, 'out', lane), shown: s > 0 };
  if (into && long - s < into.long) {
    const left = long - s;
    return { ...atDoor(into, left, 'in', lane), shown: left > 0 };
  }
  // In the open nobody starts or stops dead.
  let pace = 1;
  const stretch = out && into ? 0 : out || into ? walk * 0.4 : walk / 2;
  if (!out && s < stretch) [s, pace] = gather(s, stretch);
  if (!into && long - s < stretch) {
    const [left, speed] = gather(long - s, stretch);
    [s, pace] = [long - left, speed];
  }
  const at = along(legs, s - (out?.long ?? 0), BEND);
  const walking = s < long;
  // Their own side of the path is something they come to and leave again.
  const side =
    lane *
    (walking ? Math.min(out ? 1 : smooth(0, 2.4, s), into ? 1 : smooth(0, 2.4, long - s)) : 0);
  return { ...at, y: GROUND, side, shown: walking || !a.inside, walking, pace };
}

/** Everyone's place and every door, at this very moment. */
export function survey(state: CityState, fraction: number, lane: (id: PersonId) => number) {
  const doors = crossingsOf(state);
  return {
    door: (id: PlaceId) => openness(doors.get(id) ?? [], state.minute + fraction),
    spot: (a: Agent) => spotOf(a, state.minute, fraction, doors, lane(a.id)),
  };
}
