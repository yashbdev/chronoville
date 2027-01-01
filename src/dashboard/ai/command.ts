/**
 * Reads a chat message as a request, without a model: English, Hindi and Hinglish, spelling mistakes
 * included. Residents and places come from the city as it stands, so newcomers and new buildings are
 * understood with nothing added here. Anything that is not clearly a request is left as talk.
 */
import { personById, type PersonId } from '../../data/people';
import { ACTIONS, actionOf, type ActionId, type Lang, type Subject } from '../sim/actions';
import { homeOf, type CityState } from '../sim/engine';
import { placeName } from '../sim/growth';
import { dueOf } from './when';
import { PLACES, type PlaceId } from '../sim/places';

/** A part of the day a request is put off to. */
export type When = 'morning' | 'afternoon' | 'evening' | 'night' | 'later' | 'tomorrow';
export type Request = {
  action: ActionId;
  to?: PersonId;
  place?: PlaceId;
  words: string;
  subject: Subject;
  /** Set off no sooner than this part of the day. */
  when?: When;
  /** Set off now, and if they are busy try again then. */
  ifBusy?: When;
  /** The minute it is to be done by, or the meeting is to be. */
  due?: number;
  via?: 'phone' | 'text';
  onlyIf?: 'ok' | 'no';
};
/** What was still missing when the visitor was asked what they meant. */
export type Pending = { to?: PersonId; action?: ActionId; words?: string };
export type Parsed =
  | { kind: 'cancel' }
  | ({ kind: 'task' } & Request)
  /** Several things, one after another. */
  | { kind: 'sequence'; steps: Request[] }
  /** One part of a list was not understood: nothing of it is begun. */
  | { kind: 'unclear'; part: string }
  | ({ kind: 'clarify'; about: 'who' | 'what' } & Pending)
  /** Only about when: it belongs to the request before it. */
  | { kind: 'later'; when: When; ifBusy: boolean };

/* ------------------------------- Spellings -------------------------------- */

const CONSONANTS: Record<string, string> = Object.fromEntries(
  'क:k ख:kh ग:g घ:gh ङ:n च:ch छ:chh ज:j झ:jh ञ:n ट:t ठ:th ड:d ढ:dh ण:n त:t थ:th द:d ध:dh न:n प:p फ:ph ब:b भ:bh म:m य:y र:r ल:l व:v श:sh ष:sh स:s ह:h'
    .split(' ')
    .map((pair) => pair.split(':'))
);
const VOWELS: Record<string, string> = Object.fromEntries(
  'अ:a आ:aa इ:i ई:i उ:u ऊ:u ऋ:ri ए:e ऐ:ai ओ:o औ:au ऑ:o ा:a ि:i ी:i ु:u ू:u ृ:ri े:e ै:ai ो:o ौ:au ॉ:o ं:n ँ:n'
    .split(' ')
    .map((pair) => pair.split(':'))
);

/** Devanagari written in Latin letters, near enough for the matching below. */
export function latin(word: string) {
  const letters = [...word.normalize('NFD').replace(/\u093C/g, '')];
  let out = '';
  letters.forEach((c, i) => {
    if (c in CONSONANTS) {
      out += CONSONANTS[c];
      const next = letters[i + 1];
      // The unwritten “a” is silent at the end of a word, and before a vowel sign or a virama.
      if (next && next !== '्' && !(next >= 'ा' && next <= 'ौ') && next !== 'ॉ') out += 'a';
    } else if (c !== '्') out += VOWELS[c] ?? c;
  });
  return out;
}

const loose = (s: string) =>
  s
    .replace(/ph/g, 'f')
    .replace(/c(?!h)/g, 'k')
    .replace(/(.)\1+/g, '$1');
const sounds = (s: string) =>
  loose(s.replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/aa/g, 'a').replace(/w/g, 'v'));

/** Letters to change, add, drop or swap to get from one word to the other. */
function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** Everyday words that must be exactly right to count, or they would pass for a name or a verb. */
const PLAIN = new Set(
  (
    'patch proposal offer karo kare karna kar karu mera meri mere tera teri tere kya hai hain aur ka ki ke ko se me mein main tum aap woh yeh usse use uska unse ' +
    'diya liya de le baat bat bola boli mila mili pucha puchha puchi gaya gayi gaye bulaya jata jate jati ' +
    'the and that this then than them they there with your you what when where have does did will would about ' +
    'from want some come came work good time today make like look more much very well also just here were been ' +
    'sell sent said says saw seen gone went goes going told asked talked walked visited met tall told till ' +
    'room road read real rest best test last past fast list lost mind kind find fine line live love life give'
  ).split(' ')
);

export type Word = { raw: string; latin: string; start: number; end: number };

export function wordsOf(text: string): Word[] {
  return [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’]\p{L}+)?/gu)].map((m) => {
    const raw = m[0].toLowerCase().replace(/['’]s$/, '');
    return {
      raw,
      latin: latin(raw).replace(/['’]/g, ''),
      start: m.index,
      end: m.index + m[0].length,
    };
  });
}

/** How far a word is from a term: 0 is the same, null is not it. */
function near(word: Word, term: string): number | null {
  if (word.latin === term) return 0;
  const pairs = [
    [loose(word.latin), loose(term)],
    [sounds(word.latin), sounds(term)],
  ];
  if (PLAIN.has(word.raw)) return null;
  if (pairs.some(([a, b]) => a === b)) return 0.5;
  const size = loose(term).length;
  const allowed = size <= 3 ? 0 : size <= 6 ? 1 : 2;
  const best = Math.min(...pairs.map(([a, b]) => (a[0] === b[0] ? distance(a, b) : 9)));
  return best <= allowed ? best : null;
}

type Found = { at: number; length: number; score: number };

/** The best place a phrase stands among the words. */
function find(words: Word[], phrase: string, from = 0): Found | null {
  const terms = phrase.split(' ');
  let best: Found | null = null;
  for (let at = from; at + terms.length <= words.length; at++) {
    let score = 0;
    let fits = true;
    for (let i = 0; i < terms.length && fits; i++) {
      const n = near(words[at + i], terms[i]);
      if (n === null) fits = false;
      else score += n;
    }
    if (fits && (!best || score < best.score)) best = { at, length: terms.length, score };
  }
  return best;
}

/** A longer phrase outweighs a small slip in it: “coofe shop” is a coffee shop, not just a shop. */
const better = (a: Found, b: Found) => a.score - a.length - (b.score - b.length);

/* ---------------------------- People and places ---------------------------- */

/** Other words for a building. Its own name is always understood, whatever it is called. */
const ALSO: Partial<Record<PlaceId, string[]>> = {
  cafe: ['cafe', 'coffee shop', 'coffee house', 'coffeeshop', 'cafeteria'],
  grocery: ['grocery', 'grocery store', 'shop', 'store', 'market', 'dukan', 'kirana'],
  university: ['university', 'college', 'campus', 'school', 'vishvavidyalay'],
  hospital: ['hospital', 'aspatal', 'clinic'],
  office: ['office', 'offices', 'civic office', 'daftar'],
  tower: ['tower', 'skyline'],
  plaza: ['plaza', 'fountain', 'square', 'chowk', 'favvara'],
  garden: ['garden', 'park', 'bagh', 'bagicha', 'falls'],
  northstar: ['northstar'],
  skylight: ['skylight'],
  lotus: ['lotus'],
};

function namesOf(state: CityState, id: PlaceId) {
  const built = placeName(state, id).toLowerCase();
  // A library put up on a plot is still “the library”, whatever it was named.
  const model = state.built?.[id]?.model;
  return [
    built,
    PLACES.find((p) => p.id === id)!.name.toLowerCase(),
    ...(ALSO[id] ?? []),
    ...(model === 'library' ? ['library', 'pustakalay'] : []),
  ];
}

export function findPlace(state: CityState, words: Word[]) {
  let best: (Found & { id: PlaceId }) | null = null;
  for (const { id } of PLACES)
    for (const phrase of namesOf(state, id)) {
      const f = find(words, phrase);
      if (f && (!best || better(f, best) < 0)) best = { ...f, id };
    }
  return best;
}

/** Everyone but the speaker who is named, in the order they are named. */
export function findPeople(state: CityState, words: Word[], speaker: PersonId) {
  const found: (Found & { id: PersonId })[] = [];
  for (const { id } of state.agents) {
    if (id === speaker) continue;
    const f = find(words, personById(id).name.toLowerCase());
    if (f) found.push({ ...f, id });
  }
  return found.sort((a, b) => a.at - b.at);
}

/* -------------------------------- Meaning --------------------------------- */

const FILLERS = new Set(
  'please pls plz kindly can could would will you u hey hi hello ok okay now just and then so i want need to let lets'.split(
    ' '
  )
);
const POSTPOSITIONS = new Set(['se', 'ko', 'ke', 'kay']);
export const PRONOUNS = new Set([
  'him',
  'her',
  'them',
  'usse',
  'use',
  'usko',
  'unse',
  'unko',
  'inse',
]);
const HOME_WORDS = ['home', 'house', 'ghar', 'room'];
const STOPPING = [
  'cancel',
  'cancel karo',
  'stop',
  'abort',
  'never mind',
  'nevermind',
  'forget it',
  'leave it',
  'dont go',
  'mat jao',
  'ruk jao',
  'ruko',
  'rok do',
  'rehne do',
  'rahne do',
  'band karo',
  'chhodo',
  'radd karo',
];

const SUBJECT_WORDS: [Subject, RegExp][] = [
  [
    'romance',
    /\b(marr?y|marr?iage|sha+di|byah|love (you|her|him|them)|in love|i love|pya+r (karta|karti|karte|hai|ho)|girlfriend|boyfriend|romantic|on a date|date (pe|par)|ishq|mohab+at)\b/,
  ],
  ['coffee', /\b(coffee|cofee|coffe|cofi|kofi|chai|tea)\b/],
  ['lunch', /\b(lunch|luch|khana|khane|dinner)\b/],
  [
    'business',
    /\b(busines+|bizn?es+|startup|start up|venture|partnership|partner|invest\w*|idea)\b/,
  ],
  ['job', /\b(job|jobs|work|kaam|naukri|nokri|team|hire|hiring)\b/],
  ['goal', /\b(goal|goals|sapna|sapne|dream|dreams|future|plan|plans|lakshya)\b/],
  ['wellbeing', /\b(how are you|how is|kaise|kaisi|kaisa|haal|tabiyat|theek|thik)\b/],
];
const plainOf = (words: Word[]) => words.map((w) => w.latin.replace(/ph/g, 'f')).join(' ');
export const subjectOf = (text: string): Subject => {
  const plain = plainOf(wordsOf(text));
  return SUBJECT_WORDS.find(([, re]) => re.test(plain))?.[0] ?? 'general';
};

const HINGLISH =
  /\b(hai|hain|hoon|ko|karo|kar|karna|tum|tumhe|tumne|kya|kyun|kaise|se|jao|jaana|mujhe|main|nahi|nahin|kal|usko|usse|unko|bolo|pucho|bulao|mera|mere|tera|wala|yaar|ek|aaj|hum|mile|gaye|gayi|tumhara|tumhari|din|tha|thi|mein|hua|kuch|bhi|aur|pasand|acha|accha|theek|thik|hoga|chalo|ho)\b/g;
/** Words that are Hindi whatever stands beside them: none is also an English word. */
const SURELY =
  /\b(hai|hain|hoon|tum|tumhe|tumko|tumhara|tumhari|aap|aapka|mujhe|mera|meri|mere|kya|kyun|kyu|kyon|kaise|kaisa|kaisi|kaun|kahan|kab|kitn[aei]|nahi|nahin|yaar|accha|achha|acha|theek|thik|haan|namaste|shukriya|dhanyavad|batao|sunao|bolo|pucho|bulao|chalo|jao|karo|kuch|bahut|mein|diya|sabke|saamne|rehne|rahne|chh?odo|phir|milte|khaya|sapna|umar|zaroor|bilkul|samjhao|socho|hum|aaj|bhi|yeh|woh|kaha|raha|rahi|rahe|tumne|tumhare|maine|usne|karte|karti|dekhte|dekhti|khelte|khelti|sunaya|piya|chutkula|chutkule|tumse|agar|naraa?z|pakk[ai])\b/i;
const ENGLISH =
  /\b(the|is|are|am|was|you|your|what|how|i|my|does|can|will|would|with|and|of|have|has|please|to)\b/i;
export function langOf(text: string): Lang {
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  const found = text.toLowerCase().match(HINGLISH)?.length ?? 0;
  return found >= 2 ||
    /\b(jao|karo|pucho|bolo|bulao|chalo|sunao|batao|wala|kaisa|kaise|yaar)\b/i.test(text) ||
    (SURELY.test(text) && !ENGLISH.test(text))
    ? 'hinglish'
    : 'en';
}
/** “Ok”, “haha”, “hmm”: nothing in it says which language is being spoken. */
export const saysNoLanguage = (text: string) =>
  /^\W*((ok(ay)?|haha+|hehe+|lol|hmm+|oh|wow|nice|ji|bye)\W*)+$/i.test(text);

const WHEN: [When, RegExp][] = [
  ['evening', /\b(sha+m|evening)\b/],
  ['morning', /\b(subah|suba|morning)\b/],
  ['afternoon', /\b(dopahar|dopahr|dopeher|afternoon)\b/],
  ['night', /\b(ra+t|tonight|at night)\b/],
  ['tomorrow', /\b(kal|tomor+ow)\b/],
  ['later', /\b(ba+d (me|mein|main)|later|after (some time|a while)|thodi der (me|mein|ba+d))\b/],
];
const whenOf = (plain: string) => WHEN.find(([, re]) => re.test(plain))?.[0];
const IF_BUSY = /\b(agar|if)\b.*\b(busy|vyast|free na\w*|not free|occupied)\b/;

/** Wanting company over it, rather than merely mentioning it. */
const JOINING =
  /\b(for|join|with me|chal\w*|sath|saath|pe|par|piyo|pine|peene|piyoge|piyogi|khane|karne|invite|bulao)\b/;

/** An English request opens with its verb; Hindi and Hinglish end in an imperative. */
function verbs(words: Word[], opening: number) {
  const out: { action: ActionId; hindi: boolean; found: Found }[] = [];
  for (const [action, def] of Object.entries(ACTIONS) as [ActionId, (typeof ACTIONS)[ActionId]][]) {
    for (const phrase of def.english) {
      // At the start, or after “go … and”.
      let f = find(words, phrase, opening);
      while (f && f.at !== opening && !['and', 'then'].includes(words[f.at - 1].latin))
        f = find(words, phrase, f.at + 1);
      if (f) out.push({ action, hindi: false, found: f });
    }
    for (const phrase of def.hindi) {
      const f = find(words, phrase);
      if (f) out.push({ action, hindi: true, found: f });
    }
  }
  return out;
}

/** The visitor's own words for what is to be asked or said. */
function wording(
  text: string,
  words: Word[],
  verb: Found,
  hindi: boolean,
  who?: { at: number; length: number }
): string {
  const tail = (from: number, skip: Set<string>) => {
    let i = from;
    while (i < words.length && skip.has(words[i].latin)) i++;
    return i < words.length ? text.slice(words[i].start).trim() : '';
  };
  const end = verb.at + verb.length;
  if (hindi) {
    const after = tail(end, new Set(['ki', 'kar', 'lo', 'do', 'na', 'aur', 'ke', 'to']));
    if (after) return after;
    // “Ask her about the job”, the other way round: what stands before the verb.
    let from = who && who.at < verb.at ? who.at + who.length : 0;
    while (from < verb.at && (POSTPOSITIONS.has(words[from].latin) || words[from].latin === 'pas'))
      from++;
    return from < verb.at ? text.slice(words[from].start, words[verb.at - 1].end) : '';
  }
  let from = end;
  if (who && who.at >= end) from = who.at + who.length;
  return tail(from, new Set([...PRONOUNS, 'if', 'whether', 'that', 'to', 'about', 'this']));
}

const task = (request: Request): Parsed => ({ kind: 'task', ...request });
const unsure = (about: 'who' | 'what', pending: Pending): Parsed => ({
  kind: 'clarify',
  about,
  ...pending,
});

/** What the word “proposal” or “offer” is of, if the words around it say. */
function meaning(plain: string): ActionId | 'job' | null {
  const subject = SUBJECT_WORDS.find(([, re]) => re.test(plain))?.[0];
  if (subject === 'romance') return 'propose';
  if (subject === 'business') return 'pitch';
  if (subject === 'job') return 'job';
  if (subject === 'coffee' || subject === 'lunch') return 'invite';
  return null;
}

const SUBJECT_OF_ACTION: Partial<Record<ActionId, Subject>> = {
  propose: 'romance',
  breakup: 'romance',
  pitch: 'business',
  talk: 'general',
  visit: 'general',
  befriend: 'general',
  reconcile: 'general',
};

/** The answer to “what did you mean?”, or “who?”. */
export function resolve(
  input: string,
  state: CityState,
  speaker: PersonId,
  pending: Pending
): Parsed | null {
  const words = wordsOf(input.trim());
  if (!words.length || words.length > 8) return null;
  const plain = plainOf(words);
  const to = pending.to ?? findPeople(state, words, speaker)[0]?.id;
  let action = pending.action;
  let subject: Subject | undefined;
  if (!action) {
    const meant = meaning(plain) ?? (/\b(romance|pya+r|love|dil)\b/.test(plain) ? 'propose' : null);
    if (!meant) return null;
    action = meant === 'job' ? 'ask' : meant;
    if (meant === 'job') subject = 'job';
  }
  if (!to) return null;
  subject ??= SUBJECT_OF_ACTION[action] ?? subjectOf(pending.words || input);
  return task({ action, to, words: pending.words ?? '', subject });
}

const PHONE = /\b(phone|fone|call|ring|dial)\b|फ़ोन|फोन|कॉल/i;
const TEXT = /\b(message|msg|massage|text|sms|whatsapp)\b|मैसेज|मेसेज|संदेश/i;
const NEXT =
  /(?:\s*[,.;।]\s*|\s+)(?:(?:aur|and|और)\s+)?(?:(?:uske|uske|usske|iske) (?:baad|bad)|phir|fir|fhir|after that|and then|then|afterwards|उसके बाद|फिर)(?=\s)/i;
const IF_NO =
  /^\s*(?:(?:agar|if)\b.{0,30}?\b(?:mana|na bole|na kahe|nahi|no|decline\w*|refuse\w*)\b(?: (?:kare|kar de|kar do|says|kahe|bole))?(?: (?:toh|to|then))?)\s*,?\s*/i;
const FIRST = /^\s*(?:pehle|sabse pehle|first|पहले)\s+/i;

/** “Pehle … phir … aur uske baad …”: each part on its own. */
export function parseSequence(
  input: string,
  state: CityState,
  speaker: PersonId,
  last?: PersonId
): Parsed | null {
  const parts = input
    .trim()
    // “Library jao aur wahan se ghar” is one place and then another.
    .replace(/\b(aur )?wah?a+n se (ghar)\b(?!\s+(ja|chal))/i, 'phir ghar jao')
    .replace(/\b(grab|get|have) (a |some )?coffee\b(?! with)/i, 'go to the cafe')
    .split(NEXT)
    .map((p) => p.replace(FIRST, '').trim())
    .filter((p) => wordsOf(p).length);
  if (parts.length < 2) return null;
  const steps: Request[] = [];
  let unknown: string | undefined;
  let about = last;
  for (let part of parts) {
    const onlyIf = IF_NO.test(part) ? ('no' as const) : undefined;
    if (onlyIf) part = part.replace(IF_NO, '');
    const read = parseCommand(part, state, speaker, about);
    if (read?.kind === 'task') {
      const request: Request & { kind?: string } = { ...read };
      delete request.kind;
      steps.push({ ...request, ...(onlyIf && { onlyIf }) });
      about = read.to ?? about;
    } else unknown ??= part;
  }
  // “What happened then” is not a list of errands.
  if (!steps.length) return null;
  if (unknown) return { kind: 'unclear', part: unknown };
  return steps.length > 1 ? { kind: 'sequence', steps } : null;
}

/** A clock time or a day, rather than merely a part of this one. */
const EXACT =
  /\d|baje|बजे|\b(kal|tomor+ow|agle|next|ghant\w*|hours?|minutes?|office (ke )?(baad|bad)|after (work|office)|\w+day|somvaar|mangalvaar|budhvaar|guruvaar|shukravaar|shanivaar|ravivaar|itvaar)\b|कल|घंट|मिनट|वार/i;
const exactDue = (text: string, now: number) => (EXACT.test(text) ? dueOf(text, now) : null);
/** “Meet”, “milna”, “milo”: to be with them, where going to them would only be the way there. */
const MEETING = /^(meet|mil|milo|milna|milne|milni|milte|miliye|mil[ae]ng[ei])$/;

export function parseCommand(
  input: string,
  state: CityState,
  speaker: PersonId,
  /** Whom the chat was last about, for “tell her” and “usko bolo”. */
  last?: PersonId
): Parsed | null {
  const text = input.trim();
  const words = wordsOf(text);
  if (!words.length) return null;
  const plain = plainOf(words);

  // Short, or about the task itself: “stop by the café” and long sentences are something else.
  // Spelt as they are: “shop” must never pass for “stop”.
  const stop = STOPPING.map((s) => find(words, s)).find(
    (f) => f && Number.isInteger(f.score * 2) && f.score < 1
  );
  if (stop && (words.length <= stop.length + 2 || /\b(task|command)\b/.test(plain)))
    if (words[stop.at + stop.length]?.latin !== 'by') return { kind: 'cancel' };

  const people = findPeople(state, words, speaker);
  // Past anything said to get their attention, or politely.
  const own = personById(speaker).name.toLowerCase();
  let opening = 0;
  // “I will go” tells of the visitor's own plans; “I want you to go” asks.
  if (/^i (?!want you|need you|would like you)/.test(plain)) opening = words.length;
  while (
    opening < words.length &&
    (FILLERS.has(words[opening].latin) || near(words[opening], own) !== null)
  )
    opening++;
  const seen = verbs(words, opening);
  const has = (action: ActionId) => seen.filter((v) => v.action === action);
  const after = (f: Found) => words[f.at + f.length]?.latin;
  // “Tell me…”, “talk to me…” and “mujhe batao” are the visitor asking, not sending.
  const forMe = seen.some(
    (v) =>
      !v.hindi &&
      (after(v.found) === 'me' ||
        (after(v.found) === 'to' && words[v.found.at + 2]?.latin === 'me'))
  );
  if (forMe || /\b(mujhe|mujhko|hame|hamein|humein)\b.*\b(batao|bolo|bataiye|bata)\b/.test(plain))
    return null;

  // The one followed by “se” or “ko” is the one meant; otherwise the first named.
  let who: { id: PersonId; at: number; length: number } | undefined =
    people.find((p) => POSTPOSITIONS.has(words[p.at + p.length]?.latin ?? '')) ?? people[0];
  const pronounAt = words.findIndex((w) => PRONOUNS.has(w.latin));
  if (!who && pronounAt >= 0 && last) who = { id: last, at: pronounAt, length: 1 };

  const conditional = IF_BUSY.test(plain);
  const when = whenOf(plain);

  // “Anaya ko proposal do”: of what, is for the visitor to say.
  const noun = words.some((w) => /^(proposal|prapozal|prapposal|offer)$/.test(w.latin));
  // “Offer Meera a job”: said as an order only when it opens with the verb.
  const offering = /^(please )?offer\b/.test(plain);
  if (
    noun &&
    who &&
    (offering || /\b(do|de|dena|karo|kar|bhejo|make|give|send|take)\b/.test(plain))
  ) {
    const meant = meaning(plain);
    if (!meant) return unsure('what', { to: who.id });
    const action = meant === 'job' ? 'ask' : meant;
    const subject = meant === 'job' ? 'job' : (SUBJECT_OF_ACTION[action] ?? subjectOf(text));
    return task({ action, to: who.id, words: '', subject });
  }

  const order = [
    'propose',
    'breakup',
    'reconcile',
    'befriend',
    'pitch',
    'invite',
    'tell',
    'ask',
    'talk',
    'visit',
  ] as const;
  const chosen = order.map((a) => has(a).sort((p, q) => better(p.found, q.found))[0]).find(Boolean);
  const travel = [...has('go'), ...has('home')];
  // “Agar busy ho toh shaam ko chale jaana” names nobody and nowhere: it is about the last request.
  if (conditional && when && !people.length && !findPlace(state, words))
    return { kind: 'later', when, ifBusy: true };
  const via = PHONE.test(text) ? 'phone' : TEXT.test(text) ? 'text' : undefined;
  // “Anaya ko phone karo” asks for no more than to speak with them.
  if (!seen.length) {
    if (
      !who ||
      !via ||
      !/\b(karo|kar do|kardo|kar dena|karna|lagao|milao|bhejo|bhej do)\b|करो|करना|लगाओ|भेजो|^(please )?(phone|call|ring|message|text)\b/i.test(
        plain + ' ' + text
      )
    )
      return null;
    // “Kal subah 10 baje Meera ko phone karo” is for then, not for now.
    const due = exactDue(text, state.minute);
    const later = due === null && when ? { when } : {};
    return task({
      action: 'talk',
      to: who.id,
      words: '',
      subject: 'general',
      via,
      ...(due === null ? later : { due }),
    });
  }

  // A time said before the verb is when to go; said after it, it is part of the message.
  const first = Math.min(...seen.map((v) => v.found.at));
  const early = whenOf(plainOf(words.slice(0, first)));
  const timing = (anywhere: boolean) => {
    if (conditional && when) return { ifBusy: when };
    const at = anywhere ? when : early;
    return at ? { when: at } : {};
  };

  if (who && chosen) {
    const atHome =
      /['’]s\s+(home|house)\b/i.test(text) ||
      words.some(
        (w, i) =>
          HOME_WORDS.some((h) => near(w, h) !== null) &&
          ['ke', 'ka', 'ki'].includes(words[i - 1]?.latin) &&
          i - 2 === who!.at
      );
    if (atHome && chosen.action === 'visit')
      return task({
        action: 'go',
        place: homeOf(state, who.id),
        words: '',
        subject: 'general',
        ...timing(true),
      });
    let action: ActionId = chosen.action;
    const about = subjectOf(text);
    const eating = about === 'coffee' || about === 'lunch';
    const asks = ['ask', 'tell', 'invite'].includes(action);
    // Love, business and a meal are each their own kind of request, however they are put.
    if (asks && about === 'romance') action = 'propose';
    else if ((asks || action === 'propose') && about === 'business') action = 'pitch';
    else if (action === 'propose' && about === 'job') action = 'ask';
    else if (eating && ['ask', 'tell'].includes(action) && JOINING.test(plain)) action = 'invite';
    // To call someone over with no meal in it is simply to go and speak with them.
    if (action === 'invite' && !eating) action = 'talk';
    let said = ['ask', 'tell', 'invite', 'pitch'].includes(action)
      ? wording(text, words, chosen.found, chosen.hindi, who).slice(0, 200)
      : '';
    let subject: Subject = SUBJECT_OF_ACTION[action] ?? subjectOf(said || text);
    if (action === 'invite') subject = about === 'lunch' ? 'lunch' : 'coffee';
    // “Propose a job to her” is a job offer.
    if (chosen.action === 'propose' && action === 'ask') subject = 'job';
    // “… aur usse meri taraf se Good Morning”: only the message itself is passed on.
    if (action === 'tell')
      said = said.replace(/^.*?\b(meri (taraf|or|oar) se|from me)\b\s*/i, '') || said;
    // Nothing is to be said or asked, so a time anywhere in the order is the time for it.
    if (action === 'visit' && !conditional) {
      const meet = MEETING.test(words[chosen.found.at].latin);
      const due = meet ? dueOf(text, state.minute) : exactDue(text, state.minute);
      // A meeting set ahead is theirs to agree to: asked in writing now, walked to when it is due.
      if (due !== null && meet)
        return task({
          action: 'invite',
          to: who.id,
          words: '',
          subject: about === 'lunch' ? 'lunch' : 'coffee',
          due,
          place: findPlace(state, words)?.id ?? 'cafe',
          via: via ?? 'text',
        });
      return task({
        action,
        to: who.id,
        words: '',
        subject,
        ...(due === null ? timing(true) : { due }),
        ...(via && { via }),
      });
    }
    // A time before the verb is when to do it; one asked about in the message is when to meet.
    const early = exactDue(text.slice(0, words[first].start), state.minute);
    const about_ = said || text;
    const together = /\b(mil\w*|aa|aao\w*|aayeg\w*|meet|chal\w*|come|join)\b|मिल|आ सक|आओ|चल/i;
    const later =
      early === null && ['ask', 'invite', 'tell'].includes(action) && together.test(about_)
        ? dueOf(about_, state.minute)
        : null;
    if (later !== null) {
      const where = findPlace(state, words)?.id ?? 'cafe';
      return task({
        action: 'invite',
        to: who.id,
        words: said,
        subject: about === 'lunch' ? 'lunch' : 'coffee',
        due: later,
        place: where,
        via: via ?? 'text',
      });
    }
    return task({
      action,
      to: who.id,
      words: said,
      subject,
      ...(early === null ? timing(false) : { due: early }),
      ...(via && { via }),
    });
  }
  // Something to be done with somebody, and no telling with whom.
  const personal = chosen && !['visit', 'talk'].includes(chosen.action) ? chosen : undefined;
  if (!who && personal && !travel.length) {
    const bare = pronounAt >= 0 || words.length <= personal.found.length + 2;
    return bare ? unsure('who', { action: personal.action }) : null;
  }

  const place = findPlace(state, words);
  // “Kal milte hain cafe mein?” is an appointment there, not a goodbye.
  const meeting = /\b(milte (hain|hai|he)|milein|milenge|let'?s meet|meet me)\b/.test(plain);
  if (!travel.length && !(meeting && place)) return null;
  const due = exactDue(text, state.minute);
  const then = due === null ? timing(true) : { due };
  if (place) return task({ action: 'go', place: place.id, words: '', subject: 'general', ...then });
  if (HOME_WORDS.some((h) => find(words, h)))
    return task({ action: 'home', words: '', subject: 'general', ...then });
  return null;
}

/** “Dev ko bhi”, “same with Dev”, “what about Dev?”, “wahan jao”: the last request, turned. */
export function sameAgain(
  input: string,
  state: CityState,
  speaker: PersonId,
  before: { action: ActionId; to?: PersonId; place?: PlaceId; words: string; subject: Subject }
): Parsed | null {
  const words = wordsOf(input.trim());
  if (!words.length || words.length > 6) return null;
  const plain = plainOf(words);
  const there = /\b(wahan|vahan|wahin|udhar|there)\b|वहाँ|वहां/i.test(`${plain} ${input}`);
  if (there && before.place && /\b(go|jao|ja|chalo|return|wapas)\b|जाओ/i.test(`${plain} ${input}`))
    return task({ action: 'go', place: before.place, words: '', subject: 'general' });
  if (!/\b(bhi|too|also|same|what about|as well)\b|भी/i.test(`${plain} ${input}`)) return null;
  const to = findPeople(state, words, speaker)[0]?.id;
  if (!to || !before.to || to === before.to) return null;
  const { action, words: said, subject } = before;
  return task({ action, to, words: said, subject });
}

/** What the card in the chat is headed. */
export const taskLabel = (
  state: CityState,
  t: { action: ActionId; to?: PersonId; place?: PlaceId }
) =>
  actionOf(t.action).label(t.to ? personById(t.to).name : t.place ? placeName(state, t.place) : '');
