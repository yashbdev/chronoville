type Point = { x: number; y: number };

/** Densely samples a Catmull-Rom spline through the given points. */
function sampleSpline(points: ReadonlyArray<readonly [number, number]>, perSegment = 24) {
  const pts: Point[] = points.map(([x, y]) => ({ x, y }));
  const out: Point[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x:
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y:
          0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export function createTrackSampler(points: ReadonlyArray<readonly [number, number]>) {
  const pts = sampleSpline(points);
  const lengths = [0];
  for (let i = 1; i < pts.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  const total = lengths[lengths.length - 1];
  // The apex of the curve separates the near deck from the far deck.
  let apexIndex = 0;
  for (let i = 1; i < pts.length; i++) if (pts[i].x > pts[apexIndex].x) apexIndex = i;
  const apex = lengths[apexIndex];

  const at = (d: number) => {
    const dist = Math.max(0, Math.min(total, d));
    let lo = 0;
    let hi = lengths.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid] < dist) lo = mid;
      else hi = mid;
    }
    const span = lengths[hi] - lengths[lo] || 1;
    const t = (dist - lengths[lo]) / span;
    const a = pts[lo];
    const b = pts[hi];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: b.x - a.x, dy: b.y - a.y };
  };

  return { at, total, apex };
}

type TrainOptions = {
  /** One entry per car (head first). Each car is drawn in both clip groups. */
  cars: ReadonlyArray<{ near: SVGGraphicsElement; far: SVGGraphicsElement }>;
  path: ReadonlyArray<readonly [number, number]>;
  /** Art units per second. */
  speed?: number;
  /** Distance between car origins along the track (art units). */
  spacing?: number;
  /** Seconds the train spends hidden behind the city before reappearing. */
  hiddenTime?: number;
};

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/**
 * Moves the train along the curved elevated railway. Cars follow the spline
 * individually, foreshorten as the track turns away, shrink with depth and
 * swap occlusion masks at the apex so they slip behind the trees and
 * buildings, then re-emerge on the near deck after a pause.
 */
export function createTrainMotion({
  cars,
  path,
  speed = 44,
  spacing = 40,
  hiddenTime = 3.5,
}: TrainOptions) {
  const track = createTrackSampler(path);
  const trainLength = spacing * cars.length;
  const cycle = track.total + trainLength + speed * hiddenTime;
  // Start partway along so the train is visible right after the intro.
  let head = track.total * 0.18;
  let frame = 0;
  let last = 0;
  let running = false;

  const place = () => {
    let d = head;
    for (let i = 0; i < cars.length; i++) {
      const { near, far } = cars[i];
      if (d < 0 || d > track.total) {
        near.style.visibility = 'hidden';
        far.style.visibility = 'hidden';
      } else {
        const p = track.at(d);
        const heading = Math.atan2(p.dy, p.dx);
        const leftward = p.dx < 0;
        let tilt = (heading * 180) / Math.PI;
        if (leftward) tilt -= Math.sign(tilt || 1) * 180;
        tilt = clamp(tilt, -24, 24);
        const fore = clamp(Math.abs(Math.cos(heading)), 0.28, 1);
        const depth = clamp(0.78 + ((p.y - 446) / 46) * 0.22, 0.74, 1.08);
        const flip = leftward ? -1 : 1;
        const transform = `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${tilt.toFixed(2)}) scale(${(fore * depth * flip).toFixed(3)} ${depth.toFixed(3)})`;
        const onNear = d < track.apex;
        const show = onNear ? near : far;
        const hide = onNear ? far : near;
        show.setAttribute('transform', transform);
        show.style.visibility = 'visible';
        hide.style.visibility = 'hidden';
        d -= spacing * depth;
        continue;
      }
      d -= spacing;
    }
  };

  const tick = (now: number) => {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    head += speed * dt;
    if (head > cycle) head -= cycle;
    place();
    frame = requestAnimationFrame(tick);
  };

  place();

  return {
    play() {
      if (running) return;
      running = true;
      last = 0;
      frame = requestAnimationFrame(tick);
    },
    pause() {
      running = false;
      cancelAnimationFrame(frame);
    },
    destroy() {
      running = false;
      cancelAnimationFrame(frame);
    },
  };
}
