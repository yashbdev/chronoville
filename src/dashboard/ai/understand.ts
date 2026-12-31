/**
 * What kind of sentence a message is, settled before any word in it is read as an order. Only a
 * request made of the resident can move anyone: something supposed, denied, told about oneself or
 * merely asked is conversation, however many names and verbs it holds.
 */
export type Speech =
  /** A request, or nothing that rules one out. */
  | 'open'
  | 'hypothetical'
  | 'negated'
  /** About the visitor's own life: a name, a like, what happened to them. */
  | 'personal'
  | 'emotional'
  /** Asking about something, not asking for it to be done. */
  | 'question'
  | 'criticism';

export type Mood =
  | 'angry'
  | 'sad'
  | 'happy'
  | 'nervous'
  | 'frustrated'
  | 'afraid'
  | 'excited'
  | 'embarrassed'
  | 'disappointed'
  | 'regretful'
  | 'worried';

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[?!.,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const SUPPOSED =
  /\b(what if|suppose|supposing|imagine|hypothetically|maan lo|man lo|socho|soch ke batao|kalpana)\b|कल्पना|मान लो|सोचो/;
const IF = /\b(if|agar|agr|yadi)\b|अगर|यदि/;
/** How a question about a supposed case ends. */
const WOULD =
  /\b(meri jagah|toh\s*$|agar\b.*\b(lagega|hoga)|would you|will you (do|feel)|what (would|will)|kya (karoge|karogi|karenge|karoga|hoga|karte|karti)|kaisa (lagega|lagta|feel)|kya (lagega|sochoge|sochogi)|karoge kya|karogi kya)\b|क्या (करोगे|करोगी|होगा)|कैसा लगेगा/;

const NOT =
  /\b(don'?t|do not|never|no need to)\b.*\b(go|call|phone|message|text|tell|ask|meet|visit|invite|talk)\b|\b(mat)\b\s*(jao|jana|jaana|karo|karna|bolo|bolna|pucho|puchna|milo|milna|bulao|bhejo)|\b(jao|karo|bolo|pucho|milo|bhejo) mat\b|\b(jaane|jane|karne) ki (zaroorat|jarurat) nahi\b|मत (जाओ|करो|बोलो|पूछो|मिलो)/;

/** Openers that make a sentence an instruction, however it goes on. */
const ORDER =
  /^(please |pls |plz |can you |could you |will you |would you )?(go|walk|head|run|call|phone|ring|message|text|msg|ask|tell|invite|meet|visit|find|take|come|stop|cancel|pause|resume|return|propose|apologi[sz]e|befriend|pitch|remind)\b|\b(jao|jaiye|chalo|karo|kar do|kardo|kar lo|karlo|kar dena|bolo|bol do|bol dena|bolna|pucho|puch lo|puchna|milo|milna hai|mil lo|bulao|bhejo|bhej do|chale jana|chale jaana|aa jana|aana|jaana|kar aao|karke aao|de do|dena|lagao|batana usse|sunao)\b|(करो|कर दो|जाओ|जाना|बोलो|बोलना|पूछो|मिलो|बुलाओ|भेजो|आना|दो)(\s|$)/;

const ABOUT_ME =
  /\b(my name is|i am called|call me|i (really )?(like|love|enjoy|hate|dislike|prefer|work|live|study)|i'?m (a|an|from)|my (favourite|favorite|hobby|job|city|birthday))\b|\b(mera|meri|mere) (naam|nam|shauk|shaukh|favourite|favorite|pasandida|kaam|ghar|janamdin|birthday|city|sheher|shehar)\b|\b(mujhe|mujhko|muje)\b.*\b(pasand|accha lagta|achha lagta|acha lagta|shauk)\b|मेरा नाम|मुझे .*(पसंद|अच्छा लगता)/;

export const MOODS: ReadonlyArray<readonly [Mood, RegExp]> = [
  [
    'angry',
    /\b(angry|furious|gussa|gusse|naraz|naraaz|jhagda|jhagdaa|ladai|ladayi|fight|fought|argument|argued|quarrel|lied|jhooth)\b|गुस्सा|झगड़ा|लड़ाई|झूठ/,
  ],
  [
    'frustrated',
    /\b(frustrat\w*|fed up|irritat\w*|annoy\w*|pareshan|tang aa|thak gaya hoon|sick of|da+nt (diya|di|padi)|scolded|shouted at|yelled at)\b|परेशान|तंग/,
  ],
  ['afraid', /\b(scared|afraid|frightened|dar lag|darr lag|da+r+a hua|darta|darti)\b|डर/],
  ['nervous', /\b(nervous|anxious|ghabra\w*|tension|stress\w*)\b|घबरा|तनाव/],
  [
    'worried',
    /\b(worried|worry|chinta|fikar|fikr|confused|pressure|hospital (mein|me)|in (the )?hospital|bee?ma+r|tabiyat)\b|चिंता|अस्पताल|बीमार/,
  ],
  [
    'disappointed',
    /\b(disappoint\w*|niraash|nirash|reject\w*|fail ho|failed|select nahi|nahi hua)\b|निराश/,
  ],
  ['regretful', /\b(regret\w*|guilty|pachta\w*|galti ho gayi|my fault)\b|पछता|गलती/],
  ['embarrassed', /\b(embarrass\w*|sharam|sharm|awkward|insult ho)\b|शर्म/],
  [
    'sad',
    /\b(sad|unhappy|upset|cry\w*|crying|lonely|udaas|udas|dukhi|dukh|akela|rona|bura lag|mann nahi|accha nahi lag|acha nahi lag|mood (kharab|off|bura)|din (bahut )?(kharab|bura)|(no ?one|nobody) (ever )?(calls|phones|texts|talks))\b|उदास|दुखी|रोना|अकेला/,
  ],
  [
    'excited',
    /\b(excited|can'?t wait|thrilled|mazza|maza aa|promotion mil|job lag gayi|pass ho)\b|उत्साहित/,
  ],
  ['happy', /\b(happy|glad|great day|khush|accha din|achha din|mast)\b|खुश/],
];
export const moodIn = (text: string) => MOODS.find(([, re]) => re.test(plain(text)))?.[0] ?? null;

/** The visitor speaking of themselves. */
const MINE =
  /\b(boss|dadi|nani|papa|mummy|family|da+nt|i|i'?m|i'?ve|my|me|main|mai|mera|meri|mere|mujhe|muje|mujhko|aaj|hum|hamara)\b|मैं|मेरा|मेरी|मुझे|आज/;

const CRITICISM =
  /\b(you(r| are|'re)? (so |very |really |honestly |such |just )?(useless|stupid|boring|rude|annoying|the worst|bad)|i hate you|shut up|tum (bahut |bilkul |kitne |kitni )?(bekaar|bekar|bewakoof|ghatiya|boring|matlabi|jhoothe|jhoothi|kharab|bure|buri)|tumse (nafrat|baat karna bekaar)|chup (raho|karo)|bakwas (mat|band)|(tum|tu) .{0,20}kaam (ke|ki|ka)? ?nahi|(tum|tumhare|tum par|tumpar) ?(par|pe)? .{0,12}(gussa|naraa?z)|tumse .{0,12}(gussa|naraa?z)|angry (at|with) you|you (are|'re) .{0,12}(useless|stupid|terrible|awful))\b|तुम (बहुत )?(बेकार|बेवकूफ़|घटिया|बुरे)/;

/** A plain question: about the resident, someone they know, or the past. */
const ASKING =
  /^(do|does|did|are|is|am|was|were|have|has|had|what|who|why|how|when|where|which|kya|kaun|kyun|kyu|kyon|kaise|kaisa|kaisi|kahan|kab|kitna|kitne)\b|\b(kya (lagti|lagta|hai|thi|tha|hua)|kaun hai|kaisi hai|kaisa hai|ke baare mein|kaisa laga|yaad hai)\b|क्या (लगती|लगता|है)|कौन है/;

export function speechOf(text: string): Speech {
  const s = plain(text);
  const order = ORDER.test(s);
  if (SUPPOSED.test(s) || (IF.test(s) && WOULD.test(s))) return 'hypothetical';
  if (NOT.test(s)) return 'negated';
  if (CRITICISM.test(s)) return 'criticism';
  // An instruction stays one even when it mentions the visitor: “meri taraf se … bolna”.
  if (order && !/^(mera|meri|mere|my|i)\b|^मेरा|^मेरी/.test(s)) return 'open';
  if (moodIn(s) && MINE.test(s)) return 'emotional';
  if (ABOUT_ME.test(s)) return 'personal';
  if (order) return 'open';
  if (ASKING.test(s)) return 'question';
  return 'open';
}

/** Whether anything in it may be acted upon. */
export const mayAct = (speech: Speech) => speech === 'open';
