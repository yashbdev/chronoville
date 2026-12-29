/**
 * A short diary of how the page started: which steps were reached, when, and what went wrong. It is
 * kept in memory only, holds nothing the visitor typed, and is sent nowhere. If the simulation does
 * not open, `chronovilleReport()` in the browser's console prints it.
 */
type Entry = { at: number; step: string; detail: string };
const KEEP = 80;
const entries: Entry[] = [];

const say = (detail: unknown) =>
  detail instanceof Error ? `${detail.name}: ${detail.message}` : String(detail ?? '');

export function note(step: string, detail?: unknown) {
  entries.push({ at: Math.round(performance.now()), step, detail: say(detail).slice(0, 200) });
  if (entries.length > KEEP) entries.shift();
}

export const report = () =>
  entries.map((e) => `${e.at} ms  ${e.step}${e.detail && `  (${e.detail})`}`).join('\n');

declare global {
  interface Window {
    chronovilleReport?: () => string;
  }
}

/** Also writes down anything that fails without anybody catching it. */
export function keepReport() {
  window.chronovilleReport = report;
  note('page');
  window.addEventListener('error', (e) => note('uncaught error', e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => note('unhandled rejection', e.reason));
}
