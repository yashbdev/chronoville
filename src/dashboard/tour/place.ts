/** Where the tour's card can stand without being in the way. Plain rectangles, so it can be tested. */
export type Box = { x: number; y: number; w: number; h: number };
export type Spot = { x: number; y: number; clear: boolean };

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

const EDGE = 8;
/** Room left around what must stay clear, for a card that grows a line. */
const ROOM = 10;
const STEP = 16;

/** Positions along one side of the screen, both ends included. */
function along(room: number, extra: number[]) {
  const last = Math.max(EDGE, room - EDGE);
  const out = [last, ...extra.filter((v) => v >= EDGE && v <= last)];
  for (let v = EDGE; v < last; v += STEP) out.push(v);
  return out;
}

/**
 * The place for a card of this size. Covering anything in `never` rules a spot out wherever another
 * will do; covering `rather` is only avoided. Of what is left, the nearest to `near` wins. A card
 * already standing somewhere clear (`held`) stays there, so that it does not wander.
 */
export function place(
  card: { w: number; h: number },
  view: { w: number; h: number },
  never: Box[],
  rather: Box[],
  near: { x: number; y: number },
  held?: { x: number; y: number }
): Spot {
  const wide = never.map((b) => ({
    x: b.x - ROOM,
    y: b.y - ROOM,
    w: b.w + ROOM * 2,
    h: b.h + ROOM * 2,
  }));
  if (held) {
    const here = { ...held, w: card.w, h: card.h };
    const inside =
      here.x >= 0 && here.y >= 0 && here.x + here.w <= view.w && here.y + here.h <= view.h;
    if (inside && wide.every((b) => !overlap(here, b))) return { ...held, clear: true };
  }
  const beside = (side: 'x' | 'y', size: number) =>
    wide.flatMap((b) => [b[side] - size, b[side] + b[side === 'x' ? 'w' : 'h'], b[side]]);
  let best: Spot = { x: EDGE, y: EDGE, clear: false };
  let low = Infinity;
  for (const y of along(view.h - card.h, beside('y', card.h)))
    for (const x of along(view.w - card.w, beside('x', card.w))) {
      const here = { x, y, w: card.w, h: card.h };
      // Touching what must stay clear is far worse than merely coming close to it.
      const covered = never.reduce((s, b) => s + overlap(here, b), 0);
      const close = wide.reduce((s, b) => s + overlap(here, b), 0);
      const crowded = rather.reduce((s, b) => s + overlap(here, b), 0);
      const far = Math.hypot(x + card.w / 2 - near.x, y + card.h / 2 - near.y);
      const cost = covered * 1e5 + close * 1e3 + crowded * 10 + far;
      if (cost < low) {
        low = cost;
        best = { x, y, clear: covered === 0 };
      }
    }
  return best;
}
