/**
 * Reading what the visitor says about themselves, and answering from it. Only what was said is ever
 * repeated back; what was not said is admitted to be unknown.
 */
import type { Lang } from '../sim/actions';
import { valuesOf, type Fact, type FactKey } from '../sim/facts';

export type Told = { key: FactKey; value: string; gone?: boolean };

const ASKS = /\?|\b(kya|kaun|kahan|kab|kyun|kyu|what|where|when|who|why|do you)\b|क्या|कहाँ|कब|क्यों/i;
const WORD = "[\\p{L}\\p{M}'’-]+";
const STOP =
  /^(yaad|याद|kya|kyun|in|at|on|later|now|rn|back|when|after|before|tomorrow|tonight|today|please|pls|abhi|kal|if|and|as|so|not|once|again|bhi|to|toh|hi|hai|hain|is|am|a|an|the|very|bahut|zyada|really|also|ab|na|ji|भी|तो|है)$/i;

const tidyItem = (s: string) =>
  s
    .replace(/^(to |doing |karna |the )/i, '')
    .replace(/\s+(karna|karne|bahut|zyada|bhi|very much|a lot)$/i, '')
    .trim();
const list = (s: string) =>
  s
    .split(/\s*(?:,|\band\b|\baur\b|\bya\b|और|&)\s*/i)
    .map(tidyItem)
    .filter((x) => x && x.length < 40 && !STOP.test(x));

/** The facts a message states. A question states nothing. */
export function factsIn(text: string): Told[] {
  const out: Told[] = [];
  const add = (key: FactKey, value: string | undefined, gone = false) => {
    const v = value?.trim();
    if (v && v.length < 60) out.push({ key, value: v, ...(gone && { gone }) });
  };
  for (const raw of text.split(/(?<=[.!?।])\s+/)) {
    const s = raw.replace(/[.!।]+$/g, '').trim();
    // A question states nothing, unless it is a request to remember.
    if (!s || (ASKS.test(s) && !/\b(remember that|yaad rakh\w*)\b|याद रख/i.test(s))) continue;
    const name = s.match(
      new RegExp(
        `(?:\\b(?:mera|meri) (?:naam|nam)\\b(?: ab)?|\\bmy name is\\b|\\bcall me\\b|\\bi am called\\b|मेरा नाम)\\s+(${WORD})`,
        'iu'
      )
    );
    const fixed = s.match(
      new RegExp(`(?:naam|nam|name)\\b.*?\\b(?:nahi|not)\\b.*?[,;]\\s*(${WORD})`, 'iu')
    );
    if (fixed) add('name', fixed[1]);
    else if (name && !STOP.test(name[1])) add('name', name[1]);

    // Each clause on its own: “…, mujhe photography pasand hai”.
    for (const c of s.split(
      /\s*(?:[,;](?=\s*(?:mujhe|mujhko|muje|mera|meri|i\b|main\b|aur mujhe|and i\b|मुझे))|\bbut\b|\blekin\b)\s*/i
    )) {
      const no =
        c.match(
          /\b(?:mujhe|mujhko|muje)\b\s+(.+?)\s+(?:bilkul )?(?:pasand nahi|accha nahi lagta|achha nahi lagta)/i
        ) ??
        c.match(/\bi (?:don'?t|do not) (?:really )?(?:like|enjoy|love)\s+(.+)$/i) ??
        c.match(/\bi (?:hate|dislike)\s+(.+)$/i) ??
        c.match(/मुझे\s+(.+?)\s+पसंद नहीं/);
      if (no) {
        for (const v of list(no[1])) add('dislike', v);
        continue;
      }
      const yes =
        c.match(
          /\b(?:mujhe|mujhko|muje)\b\s+(.+?)\s+(?:(?:bahut |karna )?(?:pasand|accha lagta|achha lagta|acha lagta)\b|ka shauk)/i
        ) ??
        c.match(/\bi (?:really |also )?(?:like|love|enjoy|prefer)\s+(.+)$/i) ??
        c.match(/\bmy (?:hobby is|hobbies are|interests? (?:is|are))\s+(.+)$/i) ??
        c.match(/\bmere (?:shauk|shaukh)\s+(.+?)\s+(?:hai|hain)\b/i) ??
        c.match(/मुझे\s+(.+?)\s+(?:पसंद|अच्छा लगता)/);
      // “Mujhe tum pasand ho” is a feeling, not a hobby.
      if (yes && !/\b(tum|you|tumse|aap)\b|तुम|आप/i.test(yes[1]))
        for (const v of list(yes[1])) add('like', v);
    }
    add('job', s.match(/\bi (?:work as|am working as) (?:a |an )?(.+)$/i)?.[1]);
    add('job', s.match(/\bmain (.+?) ka (?:kaam|job) (?:karta|karti)\b/i)?.[1]);
    add('city', s.match(new RegExp(`\\b(?:i live in|i am from|i'm from)\\s+(${WORD})`, 'iu'))?.[1]);
    add('city', s.match(new RegExp(`\\bmain (${WORD}) (?:mein|me) (?:rehta|rehti)\\b`, 'iu'))?.[1]);
    add(
      'birthday',
      s.match(
        /\b(?:my birthday is|mera (?:birthday|janamdin))\s+(?:on |is )?(.+?)(?:\s+(?:ko )?hai)?$/i
      )?.[1]
    );
    if (!out.length) {
      const note = s.match(
        /^(?:please )?(?:remember that|yaad rakhna(?: ki)?|याद रखना(?: कि)?)\s+(.{4,})$/i
      );
      add('note', note?.[1]);
    }
  }
  return out;
}

export type Ask = 'name' | 'like' | 'dislike' | 'job' | 'city' | 'birthday' | 'all';
const ASKED: ReadonlyArray<readonly [Ask, RegExp]> = [
  [
    'name',
    /\b(mera (naam|nam) (kya|bata)|what('?s| is) my name|do you (know|remember) my name|naam yaad hai)\b|\bmera (naam|nam)\b.{0,30}\byaad (hai|hain)\b|मेरा नाम क्या/i,
  ],
  ['dislike', /\b(mujhe kya (kya )?(pasand nahi)|what (do|did) i (hate|dislike|not like))\b/i],
  [
    'like',
    /\b(mujhe kya (kya )?(pasand|accha)|meri pasand|mere shauk|what (do|did) i (like|love|enjoy)|what are my (hobbies|interests))\b|\b(hobbies|interests|shauk|pasand) yaad (hai|hain)\b|\bremember\b.{0,20}\bmy\b.{0,20}\b(hobbies|interests|likes)\b|मुझे क्या.*पसंद/i,
  ],
  [
    'job',
    /\b(main kya (kaam )?karta|main kya (kaam )?karti|mera (kaam|job) kya|what (is my job|do i do for))\b/i,
  ],
  ['city', /\b(main kahan reht|mera (ghar|sheher|city) kahan|where (do i live|am i from))\b/i],
  ['birthday', /\b(mera (birthday|janamdin) kab|when is my birthday)\b/i],
  [
    'all',
    /\b(mere baa?re (mein|me) (kya )?(jaante|jante|jaanti|janti|yaad)|yaad hai (tumhe |aapko )?mere baa?re|what do you (know|remember) about me)\b|मेरे बारे में क्या/i,
  ],
];
/** Every kind of thing about themselves a message asks for. */
export const asksAboutMe = (text: string): Ask[] => {
  const found = ASKED.filter(([, re]) => re.test(text)).map(([k]) => k);
  // “Mera naam kya hai aur mujhe kya pasand hai?” asks two things at once.
  if (
    found.includes('name') &&
    /\baur (mujhe )?kya|\band what\b/i.test(text) &&
    !found.includes('like')
  )
    found.push('like');
  return found;
};

export const asksToForget = (text: string): FactKey | 'all' | null => {
  if (!/\b(forget|bhool jao|bhul jao|delete|mita do)\b|भूल जाओ/i.test(text)) return null;
  if (/\b(naam|name)\b|नाम/i.test(text)) return 'name';
  if (/\b(pasand|likes?|hobb)/i.test(text)) return 'like';
  return /\b(everything|sab|all|about me|mere baare)\b|सब/i.test(text) ? 'all' : null;
};

const join = (items: string[], lang: Lang) =>
  items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} ${{ en: 'and', hinglish: 'aur', hi: 'और' }[lang]} ${items.at(-1)}`;

/** The answer to a question about themselves, from what they said and nothing else. */
export function aboutMe(facts: Fact[], asked: Ask[], lang: Lang) {
  const pick = (en: string, hinglish: string, hi: string) => ({ en, hinglish, hi })[lang];
  const keys: FactKey[] = asked.includes('all')
    ? ['name', 'like', 'dislike', 'job', 'city', 'birthday', 'note']
    : (asked as FactKey[]);
  const told: string[] = [];
  const missing: string[] = [];
  for (const key of keys) {
    const v = valuesOf(facts, key);
    if (!v.length) {
      if (!asked.includes('all'))
        missing.push(
          {
            name: pick('your name', 'tumhara naam', 'तुम्हारा नाम'),
            like: pick('what you like', 'tumhe kya pasand hai', 'तुम्हें क्या पसंद है'),
            dislike: pick('what you dislike', 'tumhe kya pasand nahi', 'तुम्हें क्या पसंद नहीं'),
            job: pick('what you do', 'tum kya kaam karte ho', 'तुम क्या काम करते हो'),
            city: pick('where you live', 'tum kahan rehte ho', 'तुम कहाँ रहते हो'),
            birthday: pick('your birthday', 'tumhara birthday', 'तुम्हारा जन्मदिन'),
          }[key as Exclude<FactKey, 'note' | 'mood'>] ?? ''
        );
      continue;
    }
    const all = join(v, lang);
    told.push(
      {
        name: pick(`your name is ${all}`, `tumhara naam ${all} hai`, `तुम्हारा नाम ${all} है`),
        like: pick(`you like ${all}`, `tumhe ${all} pasand hai`, `तुम्हें ${all} पसंद है`),
        dislike: pick(`you do not like ${all}`, `tumhe ${all} pasand nahi`, `तुम्हें ${all} पसंद नहीं`),
        job: pick(`you work as ${all}`, `tum ${all} ka kaam karte ho`, `तुम ${all} का काम करते हो`),
        city: pick(`you live in ${all}`, `tum ${all} mein rehte ho`, `तुम ${all} में रहते हो`),
        birthday: pick(
          `your birthday is ${all}`,
          `tumhara birthday ${all} ko hai`,
          `तुम्हारा जन्मदिन ${all} को है`
        ),
        note: pick(
          `you asked me to remember: ${all}`,
          `tumne yaad rakhne ko kaha tha: ${all}`,
          `तुमने याद रखने को कहा था: ${all}`
        ),
        mood: '',
      }[key]
    );
  }
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const lines = [
    told.length && `${cap(join(told, lang))}${lang === 'hi' ? '।' : '.'}`,
    missing.length &&
      pick(
        `You have not told me ${join(missing, lang)} yet.`,
        `${cap(join(missing, lang))}, yeh tumne mujhe abhi tak nahi bataya.`,
        `${join(missing, lang)}, यह तुमने मुझे अभी तक नहीं बताया।`
      ),
  ].filter(Boolean);
  return (
    lines.join(' ') ||
    pick(
      'You have not told me anything about yourself yet.',
      'Tumne mujhe apne baare mein abhi kuch nahi bataya.',
      'तुमने मुझे अपने बारे में अभी कुछ नहीं बताया।'
    )
  );
}
