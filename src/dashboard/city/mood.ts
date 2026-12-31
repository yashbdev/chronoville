/**
 * How a feeling shows in the body: the carriage of the head and back, how quick and how large the
 * gestures are, whether the eyes stay on the other person, and the face. Everything fades with the
 * feeling. Plain numbers, so that it can be checked without drawing anything.
 */
import type { Feeling } from '../sim/bonds';

export type Carriage = {
  /** Head, downwards is positive, and to the side. Radians. */
  pitch: number;
  yaw: number;
  /** The back: forwards is positive. */
  lean: number;
  /** How fast and how large the gestures are, 1 being everyday. */
  tempo: number;
  hands: number;
  /** For the face, when nothing else decides it. */
  spirits: number;
  anger: number;
};

type Shape = Omit<Carriage, 'yaw' | 'anger'> & {
  /** Eyes drifting away, and how often. */
  avert?: number;
  /** A small restless movement of the head. */
  fidget?: number;
  /** A shake of the head. */
  shake?: number;
  anger?: number;
};

const SHAPES: Record<Feeling, Shape> = {
  happy: { pitch: -0.04, lean: -0.02, tempo: 1.1, hands: 1.1, spirits: 0.9 },
  excited: { pitch: -0.1, lean: -0.05, tempo: 1.35, hands: 1.3, spirits: 1, fidget: 0.04 },
  affectionate: { pitch: 0.06, lean: 0.05, tempo: 0.9, hands: 0.8, spirits: 0.8 },
  sad: { pitch: 0.24, lean: 0.12, tempo: 0.65, hands: 0.4, spirits: -0.8, avert: 0.3 },
  disappointed: { pitch: 0.16, lean: 0.08, tempo: 0.8, hands: 0.6, spirits: -0.6, avert: 0.2 },
  angry: {
    pitch: 0.04,
    lean: 0.07,
    tempo: 1.25,
    hands: 1.25,
    spirits: -0.9,
    shake: 0.09,
    anger: 1,
  },
  nervous: {
    pitch: 0.08,
    lean: 0.02,
    tempo: 1.2,
    hands: 0.55,
    spirits: -0.15,
    avert: 0.25,
    fidget: 0.07,
  },
  embarrassed: { pitch: 0.2, lean: 0.04, tempo: 0.9, hands: 0.45, spirits: 0.1, avert: 0.5 },
  concerned: { pitch: 0.07, lean: 0.08, tempo: 0.85, hands: 0.7, spirits: -0.3 },
  jealous: {
    pitch: 0.06,
    lean: -0.02,
    tempo: 1.05,
    hands: 0.6,
    spirits: -0.6,
    avert: 0.35,
    anger: 0.4,
  },
  regretful: { pitch: 0.2, lean: 0.09, tempo: 0.7, hands: 0.4, spirits: -0.6, avert: 0.25 },
  afraid: { pitch: -0.02, lean: -0.07, tempo: 1.2, hands: 0.5, spirits: -0.5, fidget: 0.09 },
  frustrated: {
    pitch: 0.05,
    lean: 0.05,
    tempo: 1.2,
    hands: 1.15,
    spirits: -0.7,
    shake: 0.06,
    anger: 0.5,
  },
};

export const EVERYDAY: Carriage = {
  pitch: 0,
  yaw: 0,
  lean: 0,
  tempo: 1,
  hands: 1,
  spirits: 0,
  anger: 0,
};

export function carriageOf(
  mood: { emotion: Feeling; strength: number } | null | undefined,
  /** Seconds, and something of the person's own so that two people do not move together. */
  t: number,
  seed = 0
): Carriage {
  if (!mood) return EVERYDAY;
  const s = SHAPES[mood.emotion];
  // Strong at first, and still to be seen for most of the way.
  const k = Math.sqrt(Math.max(0, Math.min(1, mood.strength)));
  const away = s.avert && (t + seed) % 4.2 < 1.3 ? s.avert * (Math.sin(seed) < 0 ? -1 : 1) : 0;
  const move =
    (s.fidget ?? 0) * Math.sin(t * 7.3 + seed) * Math.sin(t * 1.7) +
    (s.shake ?? 0) * Math.sin(t * 9 + seed) * Math.max(0, Math.sin(t * 1.3 + seed));
  return {
    pitch: s.pitch * k,
    yaw: (away + move) * k,
    lean: s.lean * k,
    tempo: 1 + (s.tempo - 1) * k,
    hands: 1 + (s.hands - 1) * k,
    spirits: s.spirits * k,
    anger: (s.anger ?? 0) * k,
  };
}
