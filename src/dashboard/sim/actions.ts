/**
 * What a resident can be asked to do. A new kind of request is one entry here: the words that mean
 * it (English verbs open a request, Hindi and Hinglish imperatives may stand anywhere, written in
 * Latin letters), whom or what it needs, and what is said. Understanding it, walking there, holding
 * the conversation and reporting back are the same for all of them.
 */
import type { Topic } from './social';

export const VERDICTS = ['accept', 'decline', 'negotiate', 'postpone', 'answer'] as const;
export type Verdict = (typeof VERDICTS)[number];
export const SUBJECTS = [
  'romance',
  'business',
  'job',
  'coffee',
  'lunch',
  'goal',
  'wellbeing',
  'general',
] as const;
export type Subject = (typeof SUBJECTS)[number];

/** The language a request was made in, which its conversation is held in. */
export type Lang = 'en' | 'hinglish' | 'hi';

export const TOPIC_OF: Record<Subject, Topic> = {
  romance: 'friendship',
  business: 'career',
  job: 'career',
  coffee: 'lunch',
  lunch: 'lunch',
  goal: 'goals',
  wellbeing: 'friendship',
  general: 'friendship',
};

type Definition = {
  /** `resident`: walk to someone and speak. `place`: walk somewhere. `home`: their own door. */
  needs: 'resident' | 'place' | 'home';
  english: readonly string[];
  hindi: readonly string[];
  /** The answers the other person may give. */
  verdicts: readonly Verdict[];
  label: (who: string) => string;
  /** What the one who goes says on arriving, when no model words it. */
  opening: (name: string, subject: Subject, words: string, lang?: Lang) => string;
};

const HINGLISH_QUESTIONS: Partial<Record<Subject, string>> = {
  job: 'kya tum mere saath kaam karna [chahoge|chahogi]?',
  coffee: 'mere saath coffee peene [chaloge|chalogi]?',
  lunch: 'mere saath lunch [karoge|karogi]?',
  goal: 'aajkal kis cheez par mehnat kar [rahe|rahi] ho?',
  wellbeing: '[kaise|kaisi] ho?',
};

const QUESTIONS: Partial<Record<Subject, string>> = {
  business: 'would you like to hear a business idea of mine?',
  job: 'would you like to work with me?',
  coffee: 'would you like to get a coffee with me?',
  lunch: 'would you like to have lunch with me?',
  goal: 'what are you working towards these days?',
  wellbeing: 'how are you doing?',
};

/** In the order they are looked for: the more particular request wins. */
export const ACTIONS = {
  propose: {
    needs: 'resident',
    english: ['propose', 'confess'],
    hindi: [
      'propose karo',
      'propose kar do',
      'propose kardo',
      'propose kar dena',
      'propose maro',
      'izhar karo',
      'pyar ka izhar',
      'ishq ka izhar',
    ],
    verdicts: ['accept', 'decline', 'postpone'],
    label: (who) => `Propose to ${who}`,
    opening: (name, _s, _w, lang) =>
      lang && lang !== 'en'
        ? `${name}, ek baat kehni thi: mujhe tum pasand ho. Kya tum mere saath rehna [chahoge|chahogi]?`
        : `${name}, I have been wanting to tell you that I like you. Would you be with me?`,
  },
  breakup: {
    needs: 'resident',
    english: ['break up', 'breakup', 'dump'],
    hindi: ['breakup karo', 'break up karo', 'rishta khatam karo', 'rishta tod do'],
    verdicts: ['accept', 'answer'],
    label: (who) => `Break up with ${who}`,
    opening: (name, _s, _w, lang) =>
      lang && lang !== 'en'
        ? `${name}, mujhe lagta hai hume yeh rishta yahin khatam karna chahiye.`
        : `${name}, I think we should stop seeing each other.`,
  },
  reconcile: {
    needs: 'resident',
    english: [
      'apologise',
      'apologize',
      'reconcile',
      'say sorry',
      'patch up',
      'patch things',
      'make up',
    ],
    hindi: ['maafi mango', 'sorry bolo', 'sorry bol do', 'patch up karo', 'manao', 'suljha lo'],
    verdicts: ['accept', 'decline', 'postpone'],
    label: (who) => `Make up with ${who}`,
    opening: (name, _s, _w, lang) =>
      lang && lang !== 'en'
        ? `${name}, jo hua uske liye sorry. Kya hum sab theek kar sakte hain?`
        : `${name}, I am sorry for how things went. Can we put it right?`,
  },
  befriend: {
    needs: 'resident',
    english: ['befriend', 'make friends'],
    hindi: ['dosti karo', 'dosti kar lo', 'dosti karlo', 'dosti karna', 'dost banao', 'dost bano'],
    verdicts: ['accept', 'decline', 'postpone'],
    label: (who) => `Befriend ${who}`,
    opening: (name, _s, _w, lang) =>
      lang && lang !== 'en'
        ? `${name}, main tumse dosti karna {chahta|chahti} hoon. Kya [kehte|kehti] ho?`
        : `${name}, I would like us to be friends. What do you say?`,
  },
  pitch: {
    needs: 'resident',
    english: ['pitch'],
    hindi: ['pitch karo', 'pitch kar do'],
    verdicts: ['accept', 'decline', 'negotiate', 'postpone'],
    label: (who) => `Pitch ${who} a business idea`,
    opening: (name, _s, words, lang) =>
      lang && lang !== 'en'
        ? `${name}, mere paas ek business idea hai. Saath mein [karoge|karogi]?${words ? ` “${words}”` : ''}`
        : `${name}, I have a business idea. Would you build it with me?${words ? ` “${words}”` : ''}`,
  },
  invite: {
    needs: 'resident',
    english: ['invite', 'take'],
    hindi: ['bulao', 'bulaiye', 'bulalo', 'invite karo'],
    verdicts: ['accept', 'decline', 'negotiate', 'postpone'],
    label: (who) => `Invite ${who}`,
    opening: (name, subject, _words, lang) =>
      lang && lang !== 'en'
        ? `${name}, ${HINGLISH_QUESTIONS[subject === 'lunch' ? 'lunch' : 'coffee']}`
        : `${name}, would you like to ${subject === 'lunch' ? 'have lunch' : 'get a coffee'} with me?`,
  },
  tell: {
    needs: 'resident',
    english: ['tell', 'inform', 'remind', 'deliver', 'give', 'send', 'say'],
    hindi: [
      'bolo',
      'boliye',
      'bol do',
      'bol dena',
      'batao',
      'bataiye',
      'bata do',
      'bata dena',
      'kaho',
      'keh do',
      'keh dena',
      'bolna',
      'kah do',
      'message do',
      'sandesh do',
    ],
    verdicts: ['answer', 'accept', 'decline', 'negotiate', 'postpone'],
    label: (who) => `Take ${who} a message`,
    opening: (name, _subject, words, lang) =>
      lang && lang !== 'en'
        ? `${name}, tumhare liye ek message hai: “${words}”`
        : `${name}, I have a message for you: “${words}”`,
  },
  ask: {
    needs: 'resident',
    english: ['ask', 'enquire', 'inquire'],
    hindi: ['pucho', 'puch', 'puchiye', 'puchna', 'puch lo', 'pata karo'],
    verdicts: ['answer', 'accept', 'decline', 'negotiate', 'postpone'],
    label: (who) => `Ask ${who}`,
    opening: (name, subject, words, lang) => {
      const known = (lang && lang !== 'en' ? HINGLISH_QUESTIONS : QUESTIONS)[subject];
      if (known) return `${name}, ${known}`;
      return lang && lang !== 'en'
        ? `${name}, ek sawaal tha: “${words}”`
        : `${name}, I wanted to ask you: “${words}”`;
    },
  },
  talk: {
    needs: 'resident',
    english: ['talk', 'speak', 'chat'],
    hindi: [
      'baat karo',
      'baat kar lo',
      'baat karlo',
      'baat karna',
      'baat kar lena',
      'baat kar lijiye',
      'baatein karo',
      'bat kijiye',
    ],
    verdicts: ['answer', 'decline', 'postpone'],
    label: (who) => `Talk with ${who}`,
    opening: (name, _s, _w, lang) =>
      lang && lang !== 'en'
        ? `${name}, thodi der baat kar sakte hain?`
        : `${name}, do you have a few minutes to talk?`,
  },
  visit: {
    needs: 'resident',
    english: ['go', 'walk', 'head', 'run', 'visit', 'meet', 'find'],
    hindi: [
      'jao',
      'jaiye',
      'ja',
      'chalo',
      'chale',
      'milo',
      'milna',
      'milne',
      'mil lo',
      'mil kar',
      'dekho',
    ],
    verdicts: ['answer', 'decline', 'postpone'],
    label: (who) => `Visit ${who}`,
    opening: (name, _s, _w, lang) =>
      lang && lang !== 'en'
        ? `Hello ${name}! Bas tumse milne {aaya tha|aayi thi}.`
        : `Hello ${name}! I came by to see you.`,
  },
  home: {
    needs: 'home',
    english: ['go', 'return', 'head', 'come', 'walk', 'run', 'get'],
    hindi: [
      'jao',
      'jaiye',
      'ja',
      'chalo',
      'chale',
      'laut',
      'lauto',
      'aao',
      'aa jao',
      'pahucho',
      'jaana',
      'jana',
    ],
    verdicts: [],
    label: () => 'Go home',
    opening: () => '',
  },
  go: {
    needs: 'place',
    english: ['go', 'walk', 'head', 'run', 'visit', 'move', 'get', 'come', 'stop by'],
    hindi: [
      'jao',
      'jaiye',
      'ja',
      'chalo',
      'chale',
      'aao',
      'aa jao',
      'pahucho',
      'ghumo',
      'ghum',
      'jaana',
      'jana',
    ],
    verdicts: [],
    label: (where) => `Go to ${where}`,
    opening: () => '',
  },
} satisfies Record<string, Definition>;

export type ActionId = keyof typeof ACTIONS;
export const actionOf = (id: ActionId): Definition => ACTIONS[id];
