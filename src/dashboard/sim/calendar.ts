/** Simulated time: whole minutes since midnight on Day 1. */
export const DAY = 1440;
export const START = 6 * 60 + 30;
const DAY_ONE = Date.UTC(2042, 2, 3); // a Monday

export const dayOf = (minute: number) => Math.floor(minute / DAY) + 1;
export const minuteOfDay = (minute: number) => minute % DAY;
const two = (n: number) => String(n).padStart(2, '0');
const twelve = (h: number, m: number) => `${two(h % 12 || 12)}:${two(m)} ${h < 12 ? 'AM' : 'PM'}`;
/** The time on a 12-hour clock, such as 08:00 AM. */
export const clock = (minute: number) => {
  const m = Math.floor(minuteOfDay(minute));
  return twelve(Math.floor(m / 60), m % 60);
};
/** Such as Day 10, 03:12 PM. */
export const dayAndTime = (minute: number) => `Day ${dayOf(minute)}, ${clock(minute)}`;
/** A routine's "15:00" written the same way. */
export const time12 = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return twelve(h, m);
};
/** After dusk and before dawn, when the lamps are lit. */
export const isNight = (minute: number) => {
  const m = minuteOfDay(minute);
  return m < 350 || m >= 1140;
};
const date = (minute: number) => new Date(DAY_ONE + (dayOf(minute) - 1) * 86_400_000);
export const isWeekend = (minute: number) => [0, 6].includes(date(minute).getUTCDay());

const long = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' });
export const longDate = (minute: number) => long.format(date(minute));
export const shortDate = (minute: number) => short.format(date(minute));

/** Repeatable noise from 0 to 1 for a set of whole numbers. */
export function noise(...keys: number[]) {
  let h = 2166136261;
  for (const k of keys) {
    h = Math.imul(h ^ (k | 0), 16777619);
    h = Math.imul(h ^ (h >>> 13), 1540483477);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}

export const seedFrom = (text: string) =>
  [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) %
  1_000_000;

export type Weather = 'clear' | 'cloudy' | 'rain';
/** Weather holds for six hours at a time and depends only on the seed. */
export function weatherAt(seed: number, minute: number): Weather {
  const n = noise(seed, 71, Math.floor(minute / 360));
  return n < 0.62 || minute < 1080 ? 'clear' : n < 0.86 ? 'cloudy' : 'rain';
}
