/**
 * Long work, done a little at a time. A step function pauses with `yield` wherever it can be
 * interrupted, and between slices the page draws and answers clicks. A yielded promise is waited for.
 */
export type Steps<T = void> = Generator<Promise<unknown> | undefined, T, void>;

const { port1: resume, port2: pause } = new MessageChannel();
const waiting: Array<() => void> = [];
resume.onmessage = () => waiting.shift()?.();

/**
 * Lets the browser draw and handle input, then carries on. An ordinary message takes its turn behind
 * both, where scheduler.yield() would push in front and hold back every frame.
 */
const breathe = () =>
  new Promise<void>((resolve) => {
    waiting.push(resolve);
    pause.postMessage(null);
  });

/** Runs `work` in slices of about `slice` milliseconds. Gives null if it was called off. */
export async function inSteps<T>(
  work: Steps<T>,
  signal?: AbortSignal,
  slice = 9
): Promise<T | null> {
  for (;;) {
    const end = performance.now() + slice;
    do {
      if (signal?.aborted) return null;
      const { done, value } = work.next();
      if (done) return value as T;
      if (value instanceof Promise) await value;
    } while (performance.now() < end);
    await breathe();
  }
}
