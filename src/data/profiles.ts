/** What makes each resident their own person, beyond their work: used wherever they speak or choose. */
import type { PersonId } from './people';

export type Profile = {
  interests: string;
  values: string;
  habit: string;
  fear: string;
  boundary: string;
  /** How they talk. */
  style: string;
  /** Where they go when the time is their own, and what they do there. */
  pastime: [place: 'home' | 'plaza' | 'garden' | 'cafe' | 'grocery', doing: string];
};
/** How each of them tends to begin, in English, Hinglish and Hindi. */
export const OPENERS: Record<PersonId, [en: string, hinglish: string, hi: string]> = {
  aarav: ['Oh, okay.', 'Achha, okay.', 'अच्छा।'],
  meera: ['Honestly.', 'Sach kahoon.', 'सच कहूँ।'],
  kabir: ['Arre, friend!', 'Arre yaar!', 'अरे यार!'],
  anaya: ['Hmm.', 'Seedhi baat.', 'सीधी बात।'],
  arjun: ['Let me think…', 'Sochne do…', 'सोचने दो…'],
  riya: ['Listen!', 'Suno na!', 'सुनो ना!'],
  vikram: ['Well.', 'Dekhiye.', 'देखिए।'],
  ishaan: ['Jokes aside.', 'Mazaak chhodo.', 'मज़ाक छोड़ो।'],
  tara: ['Short answer:', 'Seedha jawab:', 'सीधा जवाब:'],
  dev: ['Hey!', 'Oye!', 'ओए!'],
  noor: ['Ha!', 'Haha, achha.', 'हाहा, अच्छा।'],
  leo: ['No stress.', 'Tension nahi.', 'टेंशन नहीं।'],
  omar: ['Precisely.', 'Theek se dekho.', 'ठीक से देखो।'],
  zoya: ['Mm.', 'Hmm, achha.', 'हम्म।'],
};

const p = (
  interests: string,
  values: string,
  habit: string,
  fear: string,
  boundary: string,
  style: string,
  pastime: Profile['pastime']
): Profile => ({ interests, values, habit, fear, boundary, style, pastime });

export const PROFILES: Record<PersonId, Profile> = {
  aarav: p(
    'apps, morning runs, new ideas',
    'learning, being useful',
    'sketches ideas on napkins',
    'building something nobody needs',
    'does not like being told to give up on an idea',
    'quick and eager, often with a question',
    ['garden', 'sketching app ideas']
  ),
  meera: p(
    'public health, gardening, quiet reading',
    'care, honesty',
    'checks on people before herself',
    'letting a patient down',
    'will not promise what she cannot keep',
    'calm, exact and gentle',
    ['garden', 'tending the flower beds']
  ),
  kabir: p(
    'cooking, local gossip, cricket',
    'family, fair dealing',
    'offers food to anyone who looks tired',
    'losing the shop',
    'does not lend money casually',
    'warm, chatty, plain words',
    ['cafe', 'catching up on cricket']
  ),
  anaya: p(
    'machines, puzzles, night study',
    'curiosity, fairness',
    'asks why twice',
    'not being taken seriously',
    'will not be rushed into anything',
    'bright and direct, asks back',
    ['home', 'working on a puzzle']
  ),
  arjun: p(
    'drawing buildings, old maps, long walks',
    'patience, beauty',
    'doodles while listening',
    'work that will be torn down',
    'needs time alone to think',
    'soft, thoughtful, picture-like',
    ['plaza', 'drawing the buildings']
  ),
  riya: p(
    'painting, music, festivals',
    'freedom, feeling things fully',
    'hums while working',
    'being ordinary',
    'leaves when someone dismisses her work',
    'vivid, frank, playful',
    ['plaza', 'painting']
  ),
  vikram: p(
    'markets, mentoring, chess',
    'discipline, generosity',
    'keeps a notebook of decisions',
    'misjudging someone who trusted him',
    'keeps work and private life apart',
    'measured, a little formal',
    ['cafe', 'playing chess']
  ),
  ishaan: p(
    'teaching, stand-up comedy, books',
    'principle, kindness',
    'turns worries into jokes',
    'students giving up',
    'will not flatter',
    'dry and funny, patient',
    ['home', 'reading']
  ),
  tara: p(
    'news, street photography, night markets',
    'truth, courage',
    'takes notes in the middle of talking',
    'getting a story wrong',
    'never repeats what was told in confidence',
    'sharp, curious, to the point',
    ['plaza', 'taking photographs']
  ),
  dev: p(
    'recipes, football, hosting',
    'loyalty, good company',
    'tries a new dish every week',
    'an empty café',
    'does not take sides between friends',
    'lively, friendly, informal',
    ['garden', 'trying out recipe ideas']
  ),
  noor: p(
    'first aid, poetry, tea',
    'steadiness, kindness',
    'laughs before answering',
    'being too tired to care',
    'guards her days off',
    'easy and reassuring',
    ['cafe', 'reading poetry over tea']
  ),
  leo: p(
    'football, bridges, fitness',
    'consistency, team spirit',
    'makes lists and ticks them',
    'a structure failing',
    'does not skip training',
    'relaxed and encouraging',
    ['garden', 'training']
  ),
  omar: p(
    'physics, repairs, board games',
    'precision, sharing',
    'explains things with whatever is on the table',
    'explaining badly',
    'dislikes being interrupted at work',
    'dry, patient, exact',
    ['home', 'repairing things']
  ),
  zoya: p(
    'baking, fairs, family recipes',
    'patience, warmth',
    'starts baking before dawn',
    'a loaf that does not rise',
    'sleeps early and says so',
    'thoughtful, dry humour',
    ['home', 'baking']
  ),
};

/** Hindi verbs agree with who speaks and who is spoken to. */
const WOMEN: ReadonlySet<PersonId> = new Set(['meera', 'anaya', 'riya', 'tara', 'noor', 'zoya']);
export const isWoman = (id: PersonId) => WOMEN.has(id);
/**
 * Fills in written lines: `{karta|karti}` agrees with the speaker and `[chahoge|chahogi]` with the
 * listener. Without a listener, as with the visitor, the first form stands.
 */
export const inflect = (text: string, speaker: PersonId, listener?: PersonId) =>
  text
    .replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, m, f) => (isWoman(speaker) ? f : m))
    .replace(/\[([^|[\]]*)\|([^|[\]]*)\]/g, (_, m, f) => (listener && isWoman(listener) ? f : m));

/** What each does with time of their own, as said in Hinglish and Hindi. */
export const DOING: Record<PersonId, [hinglish: string, hi: string]> = {
  aarav: ['app ideas sketch {karunga|karungi}', 'ऐप के आइडिया बनाऊ{ँगा|ँगी}'],
  meera: ['phoolon ki dekhbhaal {karunga|karungi}', 'फूलों की देखभाल करू{ँगा|ँगी}'],
  kabir: ['cricket ki baatein {karunga|karungi}', 'क्रिकेट की बातें करू{ँगा|ँगी}'],
  anaya: ['ek puzzle suljha{unga|ungi}', 'एक पहेली सुलझाऊ{ँगा|ँगी}'],
  arjun: ['imaaraton ke sketch bana{unga|ungi}', 'इमारतों के स्केच बनाऊ{ँगा|ँगी}'],
  riya: ['painting {karunga|karungi}', 'पेंटिंग करू{ँगा|ँगी}'],
  vikram: ['chess khel{unga|ungi}', 'शतरंज खेलू{ँगा|ँगी}'],
  ishaan: ['kitaab padh{unga|ungi}', 'किताब पढ़ू{ँगा|ँगी}'],
  tara: ['photos khinch{unga|ungi}', 'तस्वीरें खींचू{ँगा|ँगी}'],
  dev: ['nayi recipe soch{unga|ungi}', 'नई रेसिपी सोचू{ँगा|ँगी}'],
  noor: ['chai ke saath kavita padh{unga|ungi}', 'चाय के साथ कविता पढ़ू{ँगा|ँगी}'],
  leo: ['training {karunga|karungi}', 'ट्रेनिंग करू{ँगा|ँगी}'],
  omar: ['kuch cheezein repair {karunga|karungi}', 'कुछ चीज़ें ठीक करू{ँगा|ँगी}'],
  zoya: ['baking {karunga|karungi}', 'बेकिंग करू{ँगा|ँगी}'],
};
