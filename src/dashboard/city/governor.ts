/**
 * Keeps the picture moving by giving up a little sharpness when frames come late, and taking it
 * back once there is time to spare. A level that proved too much is not tried again for a while,
 * so the picture never swings to and fro between two sharpnesses.
 */
export type Governor = {
  /** Call once a frame, in seconds since the last. Returns the new level when it changes. */
  frame: (delta: number) => number | null;
};

/** Seconds that are judged together, and how many slow ones in a row count. */
const WINDOW = 1.2;
const PATIENCE = 2;
const SLOW = 0.91;
const EASY = 0.97;
/** Seconds of ease before trying more, and the first wait after having tried too much. */
const REST = 10;
const REGRET = 45;

/** Levels run from 0, the best, to `last`. */
export function createGovernor(last: number): Governor {
  let level = 0;
  let time = 0;
  let frames = 0;
  let slow = 0;
  let easy = 0;
  let clock = 0;
  /** The screen's own rate, learnt from the best it has done; never judged above 60. */
  let rate = 50;
  let climbed = -Infinity;
  let wait = REGRET;
  let notBefore = 0;
  const change = (to: number) => {
    level = to;
    slow = easy = 0;
    return level;
  };
  return {
    frame(delta) {
      // The page was hidden, or the computer asleep: that says nothing about the city.
      if (delta > 0.5) {
        time = frames = slow = 0;
        return null;
      }
      time += delta;
      frames++;
      if (time < WINDOW) return null;
      clock += time;
      const fps = frames / time;
      rate = Math.min(60, Math.max(rate, fps));
      const span = time;
      time = frames = 0;
      if (fps < rate * SLOW) {
        easy = 0;
        if (++slow < PATIENCE || level === last) return null;
        // Climbing back was a mistake: leave it for longer each time.
        if (clock - climbed < 15) {
          notBefore = clock + wait;
          wait *= 2;
        }
        return change(level + 1);
      }
      slow = 0;
      easy = fps > rate * EASY ? easy + span : 0;
      if (level > 0 && easy >= REST && clock >= notBefore) {
        climbed = clock;
        return change(level - 1);
      }
      return null;
    },
  };
}
