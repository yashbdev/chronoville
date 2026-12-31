/**
 * The time meant by “kal subah 10 baje”, “do ghante baad” or “next Sunday”, as a minute of the
 * town's own clock. Words only: nothing here reads the computer's time.
 */
import { DAY, dayOf } from '../sim/calendar';

const NUMBERS: Record<string, number> = {
  ek: 1,
  one: 1,
  an: 1,
  a: 1,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  chhe: 6,
  che: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  dus: 10,
  pandrah: 15,
  bees: 20,
  tees: 30,
  पांँच: 5,
  दस: 10,
  बीस: 20,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  char: 4,
  chaar: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  aadha: 0.5,
  half: 0.5,
  एक: 1,
  दो: 2,
  तीन: 3,
  चार: 4,
  पाँच: 5,
  पांच: 5,
  आधा: 0.5,
};
const COUNT = `(\\d+|${Object.keys(NUMBERS).join('|')})`;
const AFTER = new RegExp(
  `(?:\\b(in|after)\\s+)?(?<![\\p{L}\\p{N}])${COUNT}\\s*(ghant\\w*|hours?|hrs?|घंट\\S*|minutes?|mins?|min|मिनट)(?![a-z])\\s*(baad|bad|later|mein|me|after|में|बाद)?`,
  'iu'
);
/** Half an hour and the like, put as a number of minutes. */
const PARTLY: [RegExp, string][] = [
  [/\b(half an hour|half hour|aadhe? ?ghant\w*|adhe ghant\w*)|आधे? घंट\S*/gi, '30 minutes'],
  [/\b(dedh|derh) ghant\w*|डेढ़ घंट\S*/gi, '90 minutes'],
  [/\b(dhai|adhai) ghant\w*|ढाई घंट\S*/gi, '150 minutes'],
  [/\bquarter of an hour\b/gi, '15 minutes'],
];
/** Such as “7 baje”, “6:50 baje”, “7 pm”, “10 बजे”. */
const AT = /(?<![\d:])(\d{1,2})(?::(\d{2}))?\s*(baje|bje|o'?clock|a\.?m\.?|p\.?m\.?|बजे)/i;
const AT_EN = /\bat (\d{1,2})(?::(\d{2}))?\b/i;

const PARTS: [number, RegExp][] = [
  [9 * 60, /\b(subah|suba|morning)\b|सुबह/i],
  [14 * 60, /\b(dopahar|dopahr|dopeher|afternoon)\b|दोपहर/i],
  [18 * 60, /\b(sha+m|evening)\b|शाम/i],
  [20 * 60, /\b(ra+t|tonight|at night)\b|रात/i],
];
// Monday is the town's first day.
const DAYS = [
  'monday|somvaar|सोमवार',
  'tuesday|mangalvaar|मंगलवार',
  'wednesday|budhvaar|बुधवार',
  'thursday|guruvaar|गुरुवार',
  'friday|shukravaar|शुक्रवार',
  'saturday|shanivaar|शनिवार',
  'sunday|ravivaar|itvaar|रविवार|इतवार',
].map((d) => new RegExp(`(^|\\s)(${d})(?![a-z])`, 'i'));

export function dueOf(said: string, now: number): number | null {
  const text = PARTLY.reduce((s, [re, as]) => s.replace(re, as), said);
  const after = AFTER.exec(text);
  // “Half an hour” is so much from now with nothing more said.
  if (after && (after[1] || after[4] || text !== said)) {
    const n = NUMBERS[after[2].toLowerCase()] ?? Number(after[2]);
    const minutes = /^(min|मिनट)/i.test(after[3]) ? n : n * 60;
    return now + Math.round(minutes);
  }
  if (
    /\b(office|work|kaam|shift) (ke )?(baad|bad)\b|\bafter (work|office)\b|ऑफिस के बाद/i.test(text)
  ) {
    const at = (dayOf(now) - 1) * DAY + 18 * 60;
    return at > now ? at : at + DAY;
  }
  // “After lunch”, “dinner ke baad”.
  const meal = /\b(after (lunch|dinner)|(lunch|dinner) (ke )?(baad|bad))\b|(लंच|खाने) के बाद/i.exec(
    text
  );
  if (meal) {
    const at = (dayOf(now) - 1) * DAY + (/dinner/i.test(meal[0]) ? 21 : 14) * 60;
    const next = /\b(kal|tomor+ow)\b|कल/i.test(text) || at <= now;
    return next ? at + DAY : at;
  }
  const weekday = DAYS.findIndex((re) => re.test(text));
  const tomorrow = /\b(kal|tomor+ow)\b|कल/i.test(text);
  const today = /\b(aaj|today|tonight|this)\b|आज/i.test(text);
  const part = PARTS.find(([, re]) => re.test(text))?.[0];
  const at = AT.exec(text) ?? AT_EN.exec(text);
  if (!at && part === undefined && weekday < 0 && !tomorrow) return null;

  let time = part ?? 10 * 60;
  if (at && Number(at[1]) <= 23) {
    let h = Number(at[1]);
    const said = (at[3] ?? '').replace(/\./g, '').toLowerCase();
    if (h <= 12) {
      const pm = said === 'pm' || (said !== 'am' && part !== undefined && part >= 12 * 60);
      const am = said === 'am' || part === 9 * 60;
      // Unsaid, an early number means the afternoon: nobody is asked round at three at night.
      h = (h % 12) + (pm || (!am && h < 8) ? 12 : 0);
    }
    time = h * 60 + Number(at[2] ?? 0);
  }
  let day = dayOf(now) - 1;
  if (weekday >= 0) day += (weekday - (day % 7) + 7) % 7 || 7;
  else if (tomorrow) day += 1;
  const due = day * DAY + time;
  if (due > now) return due;
  // “Aaj” cannot mean a time already gone.
  return today && !at ? null : due + DAY;
}

/** “shaam 7 baje”, “kal subah 10 baje”: a time as it is said aloud. */
export function spokenTime(now: number, minute: number, lang: 'en' | 'hinglish' | 'hi') {
  const m = minute % DAY;
  const part = m < 12 * 60 ? 0 : m < 17 * 60 ? 1 : m < 20 * 60 ? 2 : 3;
  const h = Math.floor(m / 60) % 12 || 12;
  const t = m % 60 ? `${h}:${String(m % 60).padStart(2, '0')}` : `${h}`;
  const ahead = dayOf(minute) - dayOf(now);
  if (lang === 'en')
    return `${ahead === 1 ? 'tomorrow ' : ahead > 1 ? `on Day ${dayOf(minute)} ` : ''}at ${t} ${m < 12 * 60 ? 'am' : 'pm'}`;
  const hi = lang === 'hi';
  const day =
    ahead === 1
      ? hi
        ? 'कल '
        : 'kal '
      : ahead > 1
        ? hi
          ? `${dayOf(minute)}वें दिन `
          : `Day ${dayOf(minute)} ko `
        : '';
  const when = (hi ? ['सुबह', 'दोपहर', 'शाम', 'रात'] : ['subah', 'dopahar', 'shaam', 'raat'])[part];
  return `${day}${when} ${t} ${hi ? 'बजे' : 'baje'}`;
}
