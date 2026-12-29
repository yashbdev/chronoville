/**
 * Birds for the hero sky. Each one is a small body in space with shoulders and wrists: it beats its
 * wings, spreads them to glide, leans into its turns and catches the light of the low sun. They are
 * drawn as a few filled shapes on one canvas, which costs a fraction of a millisecond for them all.
 */
import { ART } from '../data/environment';

type V3 = readonly [number, number, number];
type Flock = {
  /** Height of the path in art units, and how far each new pass may be from it. */
  y: number;
  stray: number;
  /** Art units per second, and wingspan in art units. */
  speed: number;
  size: number;
  /** 0 near, 1 lost in the haze. */
  haze: number;
  /** Where in its journey it is at the start, and how much empty sky lies between two passes. */
  start: number;
  pause: number;
  /** Everyone's place behind the bird in front. */
  birds: ReadonlyArray<readonly [number, number]>;
};

const FLOCKS: ReadonlyArray<Flock> = [
  {
    y: 412,
    stray: 16,
    speed: 34,
    size: 31,
    haze: 0.05,
    start: 0.22,
    pause: 420,
    birds: [
      [0, 0],
      [-34, -13],
      [-47, 13],
      [-83, -20],
      [-98, 5],
    ],
  },
  {
    y: 396,
    stray: 12,
    speed: 22,
    size: 19,
    haze: 0.36,
    start: 0.6,
    pause: 700,
    birds: [
      [0, 0],
      [-23, -9],
      [-41, 5],
      [-57, -12],
    ],
  },
  {
    y: 386,
    stray: 10,
    speed: 14,
    size: 11.5,
    haze: 0.62,
    start: 0.72,
    pause: 300,
    birds: [
      [0, 0],
      [-15, 5],
      [-26, -5],
      [-39, 3],
      [-49, -7],
    ],
  },
];
/** One bird on its own rides the warm air in wide circles beside the city. */
const SOARER = { x: 1395, y: 396, across: 92, deep: 70, size: 36, haze: 0.1, lap: 27 };

const wave = Math.sin;
const chance = (n: number) => {
  const s = Math.sin(n * 91.7 + 3.1) * 43758.5453;
  return s - Math.floor(s);
};
const soft = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** We look up at them a little: how much of their height and of their depth is seen. */
const TILT = [0.87, -0.5] as const;
const TOWARDS_US = unit([0, -0.5, 0.87]);
/** The sun stands low on the right, warm; the sky above is blue and the clouds below are rose. */
const SUN = unit([0.8, 0.12, 0.45]);
const WARM: V3 = [1.05, 0.72, 0.62];
const ABOVE: V3 = [0.46, 0.5, 0.86];
const BELOW: V3 = [0.86, 0.6, 0.76];
/** Slate on the back, dove grey underneath, dark wing tips. */
const BACK: V3 = [0.3, 0.28, 0.37];
const BELLY: V3 = [0.56, 0.5, 0.56];
const TIP: V3 = [0.17, 0.15, 0.24];
/** What distance fades them into. */
const AIR: V3 = [0.74, 0.62, 0.89];

function colour(normal: V3, haze: number, tip = 0) {
  const from = dot(normal, TOWARDS_US) < 0;
  const n: V3 = from ? [-normal[0], -normal[1], -normal[2]] : normal;
  const coat = from ? BELLY : BACK;
  const sun = Math.max(0, dot(n, SUN));
  const high = n[1] * 0.5 + 0.5;
  return `rgb(${[0, 1, 2]
    .map((i) => {
      const paint = coat[i] + (TIP[i] - coat[i]) * tip;
      const lit = paint * (BELOW[i] + (ABOVE[i] - BELOW[i]) * high + sun * WARM[i]);
      return Math.round(255 * Math.min(1, lit + (AIR[i] - lit) * haze));
    })
    .join(' ')})`;
}

type Pose = {
  /** Where the bird is, in art units, and the way it flies. */
  x: number;
  y: number;
  forward: V3;
  bank: number;
  size: number;
  haze: number;
  /** Time of this bird's own, and how fast it beats its wings. */
  time: number;
  rate: number;
  /** How much of its time it spends beating them, and how long one round of both takes. */
  effort: number;
  round: number;
};

/** 1 while the wings beat, 0 in a glide, and gently from one to the other. */
const beating = (p: Pose) => {
  const t = p.time % p.round;
  const beats = p.round * p.effort;
  return soft(t / 0.5) * soft((beats - t) / 0.7);
};

function drawBird(ctx: CanvasRenderingContext2D, p: Pose, k: number) {
  const f = unit(p.forward);
  const level = unit(cross(f, [0, 1, 0]));
  const upright = cross(level, f);
  const [c, s] = [Math.cos(p.bank), Math.sin(p.bank)];
  const side: V3 = add([level[0] * c, level[1] * c, level[2] * c], upright, s);
  const up: V3 = add([upright[0] * c, upright[1] * c, upright[2] * c], level, -s);
  const half = (p.size * k) / 2;

  const effort = beating(p);
  const turn = p.time * p.rate * Math.PI * 2;
  // Down with the whole wing, and quicker up again with the hand folded in.
  const beat = wave(turn + 0.35 * wave(turn));
  const rising = Math.max(0, Math.cos(turn)) * effort;
  const lift = 0.14 + (beat * 0.62 - 0.02) * effort + (1 - effort) * 0.03 * wave(p.time * 1.7);
  const hand = -0.13 + (wave(turn - 0.95) * 0.55 + 0.06) * effort;
  const bob = -beat * 0.05 * effort;

  /** From the bird's own axes (ahead, up, to the side) to the canvas. */
  const spot = ([a, u, w]: V3): [number, number] => {
    const q = add(add([f[0] * a, f[1] * a, f[2] * a], up, u + bob), side, w);
    return [p.x * k + q[0] * half, p.y * k - (q[1] * TILT[0] + q[2] * TILT[1]) * half];
  };
  const shape = (points: V3[], fill: string) => {
    const at = points.map(spot);
    const n = at.length;
    const middle = (i: number) => [
      (at[i][0] + at[(i + 1) % n][0]) / 2,
      (at[i][1] + at[(i + 1) % n][1]) / 2,
    ];
    ctx.beginPath();
    const [x, y] = middle(n - 1);
    ctx.moveTo(x, y);
    for (let i = 0; i < n; i++) {
      const [mx, my] = middle(i);
      ctx.quadraticCurveTo(at[i][0], at[i][1], mx, my);
    }
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle = fill;
    ctx.fill();
    // Closes the hairline between two parts.
    ctx.stroke();
  };

  const wing = (way: 1 | -1) => {
    // Drawn in on the way up, spread wide on the way down and in a glide.
    const arm = 0.4 * (1 - 0.1 * rising);
    const tipOut = 0.6 * (1 - 0.3 * rising);
    const back = 0.12 + 0.2 * rising;
    const [ca, sa] = [Math.cos(lift), Math.sin(lift)];
    const [ch, sh] = [Math.cos(lift + hand), Math.sin(lift + hand)];
    const inner = (ahead: number, out: number): V3 => [
      ahead,
      0.05 + sa * out,
      way * (0.05 + ca * out),
    ];
    const wrist = inner(0, arm);
    const outer = (ahead: number, out: number): V3 => [
      ahead,
      wrist[1] + sh * out * tipOut,
      wrist[2] + way * ch * out * tipOut,
    ];
    const facing = (cos: number, sin: number): V3 => {
      const n = add([up[0] * cos, up[1] * cos, up[2] * cos], side, -way * sin);
      return n;
    };
    shape(
      [
        outer(0.17, -0.12),
        outer(0.2, 0.1),
        outer(0.13 - back * 0.4, 0.5),
        outer(-0.02 - back, 0.95),
        outer(-0.08 - back, 1),
        outer(-0.12 - back * 0.8, 0.72),
        outer(-0.14 - back * 0.3, 0.36),
        outer(-0.15, -0.12),
      ],
      colour(facing(ch, sh), p.haze, 0.4)
    );
    shape(
      [
        inner(0.16, -0.04),
        inner(0.15, 0.14),
        inner(0.2, arm * 0.9),
        inner(0.17, arm * 1.08),
        inner(-0.13, arm * 1.1),
        inner(-0.17, arm * 0.7),
        inner(-0.16, 0.1),
        inner(-0.18, -0.04),
      ],
      colour(facing(ca, sa), p.haze)
    );
  };

  ctx.lineWidth = Math.max(0.4, half * 0.018);
  ctx.lineJoin = 'round';
  // The wing on the far side first, then the body, then the near one.
  const near = dot(side, TOWARDS_US) > 0 ? 1 : -1;
  wing(near > 0 ? -1 : 1);
  const spread = 0.07 + 0.05 * (1 - effort) + Math.abs(p.bank) * 0.08;
  shape(
    [
      [-0.2, 0.03, 0.04],
      [-0.5, 0.02, spread],
      [-0.53, 0.02, 0],
      [-0.5, 0.02, -spread],
      [-0.2, 0.03, -0.04],
    ],
    colour(up, p.haze, 0.35)
  );
  shape(
    [
      [0.5, 0.05, 0],
      [0.4, 0.1, 0.01],
      [0.26, 0.11, 0.03],
      [0.05, 0.1, 0.05],
      [-0.24, 0.05, 0.04],
      [-0.36, 0.02, 0],
      [-0.2, -0.03, -0.04],
      [0.06, -0.08, -0.05],
      [0.28, -0.03, -0.03],
      [0.42, 0.03, -0.01],
    ],
    colour(unit(add(TOWARDS_US, up, -0.4)), p.haze, 0.1)
  );
  wing(near > 0 ? 1 : -1);
}

export function createFlocks() {
  let time = 0;
  const birds = FLOCKS.flatMap((flock, f) =>
    flock.birds.map((place, i) => {
      const r = (n: number) => chance(f * 31 + i * 17 + n);
      return { flock, f, place, r, big: 0.88 + r(7) * 0.24 };
    })
  );

  const flying = ({ flock, f, place, r, big }: (typeof birds)[number]): Pose => {
    const span = ART.w + 320 + flock.pause;
    const whole = flock.start * span + flock.speed * time;
    // Every crossing is a new one: at another height, and sometimes the other way.
    const pass = Math.floor(whole / span);
    const way = chance(f * 7 + pass * 3.3) < 0.5 === (f === 1) ? 1 : -1;
    const height = flock.y + (chance(f * 11 + pass * 5.7) - 0.5) * 2 * flock.stray;
    const climb = (chance(f * 13 + pass * 2.9) - 0.5) * 0.02;
    // They keep loose company: everybody drifts a little ahead, back, up and down.
    const own = time * 0.31 + r(4) * 20;
    const along = (whole % span) - 160 + place[0] * (1 + 0.12 * wave(time * 0.17)) + wave(own) * 6;
    const x = way > 0 ? along : ART.w - along;
    const bend = (at: number) =>
      wave(at * 0.0052 + f * 2.4 + pass) * 13 + wave(at * 0.0131 + f) * 4 + at * climb;
    const round = 5.5 + r(5) * 4.5;
    const effort = 0.45 + r(8) * 0.2;
    const clock = time + r(6) * 30;
    // Beating the wings carries them up, and in a glide they sink again.
    const t = (clock % round) / round;
    const gained = t < effort ? soft(t / effort) : 1 - soft((t - effort) / (1 - effort));
    const slope = (bend(along + 10) - bend(along)) / 10;
    return {
      x,
      y: height + bend(along) + place[1] + wave(own * 1.4) * 4 - gained * flock.size * 0.24,
      forward: [way, -slope + (t < effort ? 0.07 : -0.09), 0.42 + 0.16 * wave(own * 0.8)],
      bank: way * wave(along * 0.0052 + f * 2.4 + pass) * 0.24 + wave(own * 1.7) * 0.1,
      size: flock.size * big,
      haze: Math.min(0.85, flock.haze + r(9) * 0.08),
      time: clock,
      rate: (2.35 + r(3) * 0.5) * (22 / (flock.size + 8)) ** 0.3,
      effort,
      round,
    };
  };

  const soaring = (): Pose => {
    const { x, y, across, deep, size, haze, lap } = SOARER;
    const a = (time / lap) * Math.PI * 2 + 0.8;
    // The whole circle wanders, and the bird is larger on the near side of it.
    const depth = wave(a);
    return {
      x: x + wave(time * 0.021) * 120 + Math.cos(a) * across,
      y: y + wave(time * 0.047) * 14 + depth * 9 - wave(a * 0.5) * 6,
      forward: [-across * wave(a), 4 * wave(time * 0.4), deep * Math.cos(a)],
      bank: 0.42 + 0.06 * wave(time * 0.9),
      size: size * (1 + depth * 0.13),
      haze: haze + 0.08 * (1 - depth),
      time: time + 9,
      rate: 1.75,
      effort: 0.2,
      round: 13,
    };
  };

  return {
    draw(canvas: HTMLCanvasElement, dt: number) {
      time += dt;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      canvas.dataset.time = time.toFixed(2);
      const k = w / ART.w;
      // Far away first.
      for (const b of [...birds].reverse()) {
        const pose = flying(b);
        if (pose.x > -60 && pose.x < ART.w + 60) drawBird(ctx, pose, k);
      }
      drawBird(ctx, soaring(), k);
    },
  };
}
