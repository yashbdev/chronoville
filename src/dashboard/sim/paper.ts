/**
 * The Chronoville Daily. An edition is worked out from the events that one day of the active
 * timeline has recorded, and from nothing else: not from how the city stands now, and not from
 * another branch. The log of a day that is over never changes, and so neither does its paper.
 */
import { NEWCOMERS, RESIDENTS } from '../../data/people';
import { DAY, dayOf } from './calendar';
import type { CityEvent } from './engine';
import { rupees } from './money';
import { PLACES } from './places';

export type Story = {
  /** Where its event stands in the timeline's log. */
  event: number;
  headline: string;
  source: CityEvent;
};
export type Edition = {
  day: number;
  /** The day is still going on, so more may be added. */
  draft: boolean;
  stories: Story[];
  /** The day's totals, added up from its numbered transactions. */
  figures: [label: string, value: string][];
};
/** Wording for one story, kept with the timeline. It belongs to exactly this event. */
export type Wording = { minute: number; of: string; text: string };

export const STORIES = 5;

/** How much a day's event matters to its readers. Nothing below 1 is news. */
export function weigh(e: CityEvent) {
  if (e.policy) return 100;
  if (e.kind === 'city') return 90;
  if (e.kind === 'milestone') return 60;
  if (e.kind === 'social' && / are now | have become | have drifted /.test(e.text)) return 40;
  if (e.kind === 'money' && /price of a basket/.test(e.text)) return 35;
  if (e.kind === 'talk') return / disagreed /.test(e.text) ? 30 : 10;
  return e.kind === 'decision' ? 20 : 0;
}
/** Small news of one sort appears once a day. */
const ONCE = new Set(['talk', 'decision', 'social', 'money']);

/** The event's own first words, up to the first full stop or colon. */
export function headlineOf({ text }: Pick<CityEvent, 'text'>) {
  const [name, rest] = text.split(/: (.*)/s);
  // “Riya: Took a part-time design role.” is one thought.
  if (rest && !name.includes(' ')) {
    const said = rest.split(/\. |\.$/)[0];
    return `${name} ${said[0].toLowerCase()}${said.slice(1)}`;
  }
  return (rest ? name : text).split(/\. |\.$/)[0];
}

const figuresOf = (events: ReadonlyArray<CityEvent>) => {
  const sums = new Map<string, { n: number; amount: number }>();
  for (const { tx } of events) {
    if (!tx) continue;
    const s = sums.get(tx.kind) ?? { n: 0, amount: 0 };
    sums.set(tx.kind, { n: s.n + (tx.units ?? 1), amount: s.amount + tx.amount });
  }
  const line = (kind: string, label: string, unit?: [string, string]): [string, string][] => {
    const s = sums.get(kind);
    if (!s) return [];
    return [[label, `${unit ? `${s.n} ${unit[+(s.n > 1)]}, ` : ''}${rupees(s.amount)}`]];
  };
  const talks = events.filter((e) => e.kind === 'talk').length;
  return [
    ...line('sale', 'Green Basket sold', ['basket', 'baskets']),
    ...line('restock', 'Delivered to the shop', ['basket', 'baskets']),
    ...line('rent', 'Rent paid'),
    ...line('home', 'Homes sold'),
    ...line('loan', 'Lent by the bank'),
    ...line('repayment', 'Repaid to the bank'),
    ...line('tax', 'Income tax collected'),
    ...(talks ? [['Conversations', String(talks)] as [string, string]] : []),
  ];
};

/** The edition for one day, from the log as it was lived up to now. */
export function editionOf(log: ReadonlyArray<CityEvent>, day: number, minute: number): Edition {
  const today = log
    .map((source, event) => ({ source, event }))
    .filter(({ source }) => dayOf(source.minute) === day);
  const seen = new Set<string>();
  const stories = today
    .map((s) => ({ ...s, weight: weigh(s.source) }))
    .filter((s) => s.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.event - b.event)
    .filter(({ source: { kind } }) => {
      if (!ONCE.has(kind)) return true;
      if (seen.has(kind)) return false;
      seen.add(kind);
      return true;
    })
    .slice(0, STORIES)
    .map(({ source, event }) => ({ source, event, headline: headlineOf(source) }));
  return {
    day,
    draft: minute < day * DAY,
    stories,
    figures: figuresOf(today.map((s) => s.source)),
  };
}

export const wordingFor = (words: ReadonlyArray<Wording> | undefined, { source }: Story) =>
  words?.find((w) => w.minute === source.minute && w.of === source.text)?.text;

/* ------------------------------ Checking words ----------------------------- */

/** Words that say which way something went. A retelling may only use those its event uses. */
const WAYS = [
  /\b(rais\w*|rose|ris(e|es|ing|en)|increas\w*|higher|up|dearer|climb\w*|grew|grow\w*|boost\w*|more)\b/i,
  /\b(cut\w*|fell|fall\w*|lower\w*|reduc\w*|decreas\w*|down|cheaper|drop\w*|less)\b/i,
  /\b(end\w*|clos\w*|over|finish\w*|stop\w*)\b/i,
  /\b(accept\w*)\b/i,
  /\b(declin\w*|reject\w*|refus\w*|turn\w* down)\b/i,
];
/** Colour that no event records. */
const GUESSES =
  /\b(yesterday|tomorrow|because|due to|expect\w*|likely|may|might|could|will|excit\w*|thrill\w*|happy|delight\w*|worr\w*|concern\w*|fear\w*|hope\w*|celebrat\w*|experts?|officials?|residents say|according)\b/i;
const NAMES = [
  ...RESIDENTS.map((r) => r.name),
  ...NEWCOMERS.map((n) => n.name),
  ...PLACES.map((p) => p.name),
  'City Bank',
  'Green Basket',
  'Lantern Row',
];
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pattern = (names: ReadonlyArray<string>) =>
  new RegExp(
    `\\bTimeline [A-Z]\\b|\\b(?:${[...new Set(names)]
      .sort((a, b) => b.length - a.length)
      .map(escape)
      .join('|')})\\b|\\d[\\d,]*(?:[:.]\\d+)?`,
    'g'
  );
const FACTS = pattern(NAMES);
/** Every name, timeline, amount, percentage and time in a text, in the order they come. */
export const factsIn = (text: string, names: ReadonlyArray<string> = []): string[] =>
  text.match(names.length ? pattern([...NAMES, ...names]) : FACTS) ?? [];

/**
 * Whether a retelling keeps to its event. All its names and numbers must be in the event and come
 * in the same order, so that nobody is given another person's figure; it must name whom or what the
 * event names first; and it may not turn a rise into a cut, or add feelings and forecasts. A
 * complete retelling also leaves none of them out.
 */
export function faithful(
  text: string,
  { source }: Pick<Story, 'source'>,
  { names = [], complete = false }: { names?: ReadonlyArray<string>; complete?: boolean } = {}
) {
  const facts = factsIn(source.text, names);
  const told = factsIn(text, names);
  let at = 0;
  for (const fact of told) {
    at = facts.indexOf(fact, at) + 1;
    if (!at) return false;
  }
  if (facts.length && !told.length) return false;
  if (complete && told.length !== facts.length) return false;
  return !GUESSES.test(text) && WAYS.every((way) => !way.test(text) || way.test(source.text));
}
