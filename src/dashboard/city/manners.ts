/**
 * Room for everyone. The simulation sends people to points that may be a step apart, or the very
 * same one; here they are drawn at arm's length from each other. Only the drawing moves: the
 * simulation, its distances and its saves know nothing of it.
 */
export type Standing = {
  x: number;
  z: number;
  /** On a seat, and so not to be moved. */
  seated: boolean;
  /** Who they are talking to, and may stand close to. */
  friend?: number;
  /** The direction of someone on their way, who steps aside rather than back. */
  heading?: number;
};

/** Closest that two people stand, and that someone stands to a seat that is taken. */
const ROOM = 1.45;
const SEAT_ROOM = 1.7;
/** How far apart two people stand for a chat, with room for whatever they carry. */
export const CHAT = 1.75;
/** Room a walker leaves when passing someone. */
const PASSING = 0.95;

/**
 * How far to the side `a` walks to pass `b`. The step grows from nothing as they near each other
 * and shrinks again afterwards, so nobody is ever pushed back or jumps across.
 */
function aside(a: Standing, b: Standing, order: number) {
  const [sin, cos] = [Math.sin(a.heading!), Math.cos(a.heading!)];
  const [x, z] = [a.x - b.x, a.z - b.z];
  const along = x * sin + z * cos;
  if (Math.abs(along) >= PASSING) return null;
  const across = x * cos - z * sin;
  const short = Math.sqrt(PASSING ** 2 - along ** 2) - Math.abs(across);
  if (short <= 0) return null;
  // In line with each other: people who meet both keep to the same hand, others part.
  const side = Math.abs(across) > 0.04 ? Math.sign(across) : order;
  return [cos * side * short, -sin * side * short] as const;
}

/** Moves those who stand in someone's way, in place. The outcome depends on nothing but the input. */
export function makeRoom(people: Array<Standing | null>) {
  for (let round = 0; round < 3; round++)
    for (let i = 0; i < people.length; i++)
      for (let j = i + 1; j < people.length; j++) {
        const [a, b] = [people[i], people[j]];
        if (!a || !b || (a.seated && b.seated)) continue;
        const friends = a.friend === j;
        if (friends && (a.seated || b.seated)) continue;
        const walk = [a.heading !== undefined, b.heading !== undefined];
        if (walk[0] || walk[1]) {
          // Whoever walks goes round; two walkers each go half of the way.
          const share = walk[0] && walk[1] ? 0.5 : 1;
          const mine = walk[0] ? aside(a, b, 1) : null;
          const theirs = walk[1]
            ? aside(b, a, walk[0] && Math.cos(a.heading! - b.heading!) < 0 ? 1 : -1)
            : null;
          if (mine) [a.x, a.z] = [a.x + mine[0] * share, a.z + mine[1] * share];
          if (theirs) [b.x, b.z] = [b.x + theirs[0] * share, b.z + theirs[1] * share];
          continue;
        }
        const room = friends ? CHAT : a.seated || b.seated ? SEAT_ROOM : ROOM;
        let [x, z] = [b.x - a.x, b.z - a.z];
        let far = Math.hypot(x, z);
        if (far >= room) continue;
        if (far < 0.05) {
          // On the very same spot: part along a line of their own.
          far = 0.05;
          [x, z] = [Math.cos(i * 2.4 + j) * far, Math.sin(i * 2.4 + j) * far];
        }
        const push = (room - far) / far;
        // Whoever sits stays; two who stand share the step.
        const mine = a.seated ? 0 : b.seated ? 1 : 0.5;
        a.x -= x * push * mine;
        a.z -= z * push * mine;
        b.x += x * push * (1 - mine);
        b.z += z * push * (1 - mine);
      }
}
