/**
 * How someone answers a request brought to them. One model request words both sides; without a model
 * the written rules decide from the same things: who they are, how they stand with the one asking,
 * and what their day holds.
 */
import { numberOf, personById, type PersonId } from '../../data/people';
import { inflect, isWoman, OPENERS } from '../../data/profiles';
import {
  actionOf,
  TOPIC_OF,
  VERDICTS,
  type ActionId,
  type Subject,
  type Verdict,
} from '../sim/actions';
import { allowedVerdicts } from '../sim/bonds';
import { VOICE } from './smalltalk';
import { noise } from '../sim/calendar';
import { agentOf, blockFor, slotAt, type CityState } from '../sim/engine';
import { stageOf, tieOf, type Talk } from '../sim/social';
import { spokenTime } from './when';
import { placeName } from '../sim/growth';
import type { Task } from '../sim/tasks';
import type { Message } from './client';
import { persona, SPEAK } from './prompts';
import { claimsAnEvent } from './records';
import { tidy } from './validate';

const name = (id: PersonId) => personById(id).name;

/** The opening lines in Devanagari; the rest are written with the actions. */
const HINDI: Partial<Record<ActionId, (name: string, subject: Subject, words: string) => string>> =
  {
    propose: (n) => `${n}, एक बात कहनी थी: मुझे तुम पसंद हो। क्या तुम मेरे साथ रहना [चाहोगे|चाहोगी]?`,
    breakup: (n) => `${n}, मुझे लगता है हमें यह रिश्ता यहीं खत्म करना चाहिए।`,
    reconcile: (n) => `${n}, जो हुआ उसके लिए माफ़ करना। क्या हम सब ठीक कर सकते हैं?`,
    befriend: (n) => `${n}, मैं तुमसे दोस्ती करना {चाहता|चाहती} हूँ। क्या [कहते|कहती] हो?`,
    pitch: (n, _s, w) => `${n}, मेरे पास एक बिज़नेस आइडिया है। साथ में [करोगे|करोगी]?${w && ` “${w}”`}`,
    invite: (n, s) =>
      `${n}, मेरे साथ ${s === 'lunch' ? 'लंच [करोगे|करोगी]' : 'कॉफ़ी पीने [चलोगे|चलोगी]'}?`,
    tell: (n, _s, w) => `${n}, तुम्हारे लिए एक संदेश है: “${w}”`,
    ask: (n, s, w) =>
      s === 'job'
        ? `${n}, क्या तुम मेरे साथ काम करना [चाहोगे|चाहोगी]?`
        : s === 'goal'
          ? `${n}, आजकल किस चीज़ पर मेहनत कर [रहे|रही] हो?`
          : s === 'wellbeing'
            ? `${n}, [कैसे|कैसी] हो?`
            : `${n}, एक सवाल था: “${w}”`,
    talk: (n) => `${n}, थोड़ी देर बात कर सकते हैं?`,
    visit: (n) => `नमस्ते ${n}! बस तुमसे मिलने {आया था|आई थी}।`,
  };

/** The opening line in plain words. */
/** “Can you meet me there at seven?”, where the request is for later. */
function meeting(state: CityState, task: Task) {
  if (task.due === undefined || !task.place) return null;
  const lang = task.lang ?? 'en';
  const at = spokenTime(state.minute, task.due, lang);
  const where = placeName(state, task.place);
  const them = name(task.to!);
  return {
    en: `${them}, can you meet me at ${where} ${at}?`,
    hinglish: `${them}, kya tum ${at} ${where} par mil [sakte|sakti] ho?`,
    hi: `${them}, क्या तुम ${at} ${where} पर मिल [सकते|सकती] हो?`,
  }[lang];
}

const opening = (state: CityState, task: Task) =>
  inflect(
    meeting(state, task) ??
      ((task.lang === 'hi' && HINDI[task.action]) || actionOf(task.action).opening)(
        name(task.to!),
        task.subject,
        task.words || (task.action === 'pitch' ? '' : 'How are you?'),
        task.lang
      ),
    task.who,
    task.to
  );

export function taskRequest(state: CityState, task: Task) {
  const to = task.to!;
  const b = agentOf(state, to);
  const verdicts = allowedVerdicts(state, task);
  const tie = tieOf(state, to, task.who);
  const work = b.kind === 'work' || b.kind === 'study';
  const messages: Message[] = [
    {
      role: 'system',
      content: `${persona(state, to, [task.who], task.subject === 'job' || task.subject === 'business')}\n${name(task.who)} has just walked up to you (${stageOf(tie).toLowerCase()}; you have talked ${tie.count} times). Decide for yourself, as this person would: you are never obliged to agree. Use only what is written above and never invent events or earlier conversations. Talking changes no job, salary or money. Reply in JSON, speaking ${SPEAK[task.lang ?? 'en']}.`,
    },
    {
      role: 'user',
      content: [
        `${name(task.who)} comes with: ${opening(state, task)}`,
        task.words && `The exact words passed on, which may be Hindi or Hinglish: "${task.words}"`,
        work && `You are in the middle of your ${b.kind} time.`,
        // Where it happens is the town's to say, not the model's.
        (task.subject === 'coffee' || task.subject === 'lunch') &&
          `If you agree to ${task.subject}, you both go to Corner Coffee now. Name no other place.`,
        task.action === 'propose' &&
          'This is a romantic proposal, not a job or business offer. Answer what you truly feel.',
        task.action === 'pitch' && 'This is a business idea, not a romantic proposal.',
        `"ask": what ${name(task.who)} says to you, one natural sentence in their own voice, ${SPEAK[task.lang ?? 'en']}.`,
        `"reply": your spoken answer to ${name(task.who)}, at most two short sentences.`,
        `"verdict": one of ${verdicts.join(', ')}. It must match the reply.`,
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ];
  const format = {
    type: 'object',
    properties: {
      ask: { type: 'string', maxLength: 160 },
      reply: { type: 'string', maxLength: 220 },
      verdict: { type: 'string', enum: [...verdicts] },
    },
    required: ['ask', 'reply', 'verdict'],
    additionalProperties: false,
  };
  return { messages, format };
}

const toneOf = (verdict: Verdict) => (verdict === 'accept' ? 'positive' : 'neutral');

/** The conversation as it is recorded. The words may be a model's; the tone follows the verdict. */
function talkOf(
  task: Task,
  ask: string,
  reply: string,
  verdict: Verdict,
  source: Talk['source']
): Talk {
  return {
    id: task.id,
    with: [task.who, task.to!],
    topic: TOPIC_OF[task.subject],
    tone: toneOf(verdict),
    lines: [
      { who: task.who, text: ask },
      { who: task.to!, text: reply },
    ],
    source,
    task: { id: task.id, verdict },
  };
}

/** Hindi in its own letters; English and Hinglish without them. */
export const inLanguage = (text: string, lang: string) => {
  const own = text.match(/\p{Script=Devanagari}/gu)?.length ?? 0;
  return lang === 'hi' ? own > (text.match(/[a-z]/gi)?.length ?? 0) : !own;
};

/** A speaker's own verbs must be their own: “main karungi” from a man will not do. */
export const rightGender = (text: string, speaker: PersonId) =>
  !(
    isWoman(speaker)
      ? /[a-z]+(unga|oonga)\b|\b(chahta|karta|raha|gaya|sakta) (hoon|hu|tha)\b|(ऊ[ँं]गा|(रहा|चाहता|करता|गया) (हूँ|हूं|था))/i
      : /[a-z]+(ungi|oongi)\b|\b(chahti|karti|rahi|gayi|sakti) (hoon|hu|thi)\b|(ऊ[ँं]गी|(रही|चाहती|करती|गई) (हूँ|हूं|थी))/i
  ).test(text);

const YES = /^["“']?(yes|yeah|sure|haan|haa|bilkul|zaroor|हाँ|हां|बिल्कुल|ज़रूर)(?![\p{L}\p{M}])/iu;
const NO = /^["“']?(no|nope|nahi|nahin|नहीं)(?![\p{L}\p{M}])/iu;

export function validateAnswer(state: CityState, content: string, task: Task): Talk | null {
  const allowed = allowedVerdicts(state, task);
  let v: { ask?: unknown; reply?: unknown; verdict?: unknown };
  try {
    v = JSON.parse(content) ?? {};
  } catch {
    return null;
  }
  const verdict = VERDICTS.find((x) => x === v.verdict);
  const reply = tidy(v.reply, 220);
  if (!verdict || !allowed.includes(verdict) || !reply) return null;
  if (/₹|\brupees?\b|\blakh|\bcrore/i.test(reply)) return null;
  if (!inLanguage(reply, task.lang ?? 'en')) return null;
  if (!rightGender(reply, task.to!)) return null;
  // What is said must not contradict what was decided.
  const against = verdict === 'accept' ? NO : /decline|postpone/.test(verdict) ? YES : null;
  if (against?.test(reply)) return null;
  // A claim about the past in either line is not to be recorded as fact.
  if (claimsAnEvent(reply)) return null;
  // A small model can put the answer in the asker's mouth. Only a free question in English, which
  // has no written wording of its own, is left to it.
  const free = task.action === 'ask' && task.subject === 'general';
  const ask = free && (!task.lang || task.lang === 'en') ? tidy(v.ask, 160) : '';
  // A small model's Hindi is often muddled. Where the answer is a yes, a no or the like, it chooses
  // and the written lines say it; only an open question keeps its own words.
  // How someone is, the written lines say better than the model can.
  const openQuestion = task.action === 'ask' && /general|goal/.test(task.subject);
  const scripted = !!task.lang && task.lang !== 'en' && !openQuestion;
  const words = scripted ? written(state, task, verdict) : reply;
  return talkOf(
    task,
    ask && !claimsAnEvent(ask) ? ask : opening(state, task),
    words,
    verdict,
    scripted ? 'assisted' : 'ai'
  );
}

/** Words in a personality that lean towards saying yes, or towards holding back. */
const OPEN =
  /curious|optimist|warm|talkative|generous|bold|fearless|playful|energetic|inventive|kind|easy|loyal|bright|funny|empathetic|sporty/i;
const CAREFUL =
  /calm|precise|practical|thoughtful|patient|measured|principled|sharp|sensitive|methodical|dry|steady|determined|ambitious|restless/i;

type Lines = Partial<Record<Verdict, readonly string[]>>;
const LOVE: Lines = {
  accept: ['Yes. I have felt the same for a while.', 'I would like that very much.'],
  decline: ['You matter to me, but not in that way.', 'I am sorry, I do not feel that way.'],
  postpone: [
    'I need time before I can answer that.',
    'Let us get to know each other better first.',
  ],
};
const LOVE_HI: Lines = {
  accept: ['Haan. Mujhe bhi aisa hi lagta hai.', 'Haan, mujhe bahut accha lagega.'],
  decline: [
    'Tum mere liye khaas ho, par us tarah se nahi.',
    'Sorry, mere dil mein aisa kuch nahi hai.',
  ],
  postpone: ['Mujhe thoda waqt chahiye.', 'Pehle ek doosre ko aur jaan lete hain.'],
};
const SAY_HI: Lines = {
  accept: ['Haan, zaroor.', 'Bilkul, mujhe accha lagega.', 'Chalo, karte hain.'],
  decline: ['Nahi, rehne do.', 'Sorry, mujhse nahi hoga.'],
  negotiate: [
    'Shayad. Pehle batao isme karna kya hoga?',
    'Ho sakta hai, par pehle baat karni hogi.',
  ],
  postpone: ['Abhi nahi. Baad mein poochna.', 'Is par phir kabhi baat karein?'],
  answer: ['Batane ke liye shukriya.', 'Accha laga tum [aaye|aayi].'],
};
const LOVE_DEV: Lines = {
  accept: ['हाँ। मुझे भी ऐसा ही लगता है।', 'हाँ, मुझे बहुत अच्छा लगेगा।'],
  decline: ['तुम मेरे लिए खास हो, पर उस तरह से नहीं।', 'माफ़ करना, मेरे मन में ऐसा कुछ नहीं है।'],
  postpone: ['मुझे थोड़ा समय चाहिए।', 'पहले एक-दूसरे को और जान लेते हैं।'],
};
const SAY_DEV: Lines = {
  accept: ['हाँ, ज़रूर।', 'बिल्कुल, मुझे अच्छा लगेगा।', 'चलो, करते हैं।'],
  decline: ['नहीं, रहने दो।', 'माफ़ करना, मुझसे नहीं होगा।'],
  negotiate: ['शायद। पहले बताओ इसमें करना क्या होगा?', 'हो सकता है, पर पहले बात करनी होगी।'],
  postpone: ['अभी नहीं। बाद में पूछना।', 'इस पर फिर कभी बात करें?'],
  answer: ['बताने के लिए शुक्रिया।', 'अच्छा लगा तुम [आए|आई]।'],
};
const WELL_DEV = ['सच कहूँ तो थोड़ी थकान है।', 'मैं ठीक हूँ, शुक्रिया।', 'दिन थोड़ा मुश्किल रहा है।'] as const;
const WELL = [
  'A little tired, if I am honest.',
  'I am doing well, thank you.',
  'I have had easier days.',
] as const;
const WELL_HI = [
  'Sach kahoon toh thodi thakan hai.',
  'Main theek hoon, shukriya.',
  'Din thoda mushkil raha hai.',
] as const;
const SAY: Lines = {
  accept: ['Yes, I would like that.', 'Gladly. Count me in.', 'Sure, let us do it.'],
  decline: ['No, I would rather not.', 'Not for me, thank you.', 'I will have to say no.'],
  negotiate: [
    'Perhaps. Tell me what it would involve first.',
    'I might, if we agree how it would work.',
  ],
  postpone: ['Not just now. Ask me again later.', 'Can we come back to this another time?'],
  answer: ['Thank you for coming to tell me.', 'I am glad you came by.'],
};

/** The written line for an answer, in the language asked, as this person would begin it. */
function written(state: CityState, task: Task, verdict: Verdict) {
  const to = task.to!;
  const r = personById(to);
  const b = agentOf(state, to);
  const roll = (salt: number) =>
    noise(state.seed, state.minute, numberOf(to), numberOf(task.who), salt);
  const busy = b.kind === 'work' || b.kind === 'study';
  const lang = task.lang ?? 'en';
  const say = { en: SAY, hinglish: SAY_HI, hi: SAY_DEV }[lang];
  const own =
    task.action === 'propose' ? { en: LOVE, hinglish: LOVE_HI, hi: LOVE_DEV }[lang] : null;
  const pool = own?.[verdict] ?? say[verdict]!;
  let reply = pool[Math.floor(roll(7) * pool.length)];
  const pick = (en: string, hinglish: string, dev: string) => ({ en, hinglish, hi: dev })[lang];
  if (verdict === 'postpone' && busy && task.action !== 'propose')
    reply = pick(
      `I am in the middle of ${b.kind} time. Later, perhaps.`,
      `Abhi ${b.kind === 'work' ? 'kaam' : 'padhai'} chal rahi hai. Baad mein dekhte hain.`,
      `अभी ${b.kind === 'work' ? 'काम' : 'पढ़ाई'} चल रही है। बाद में देखते हैं।`
    );
  // A greeting passed on is simply returned.
  const greeting =
    task.action === 'tell' &&
    task.words.match(/good ?(morning|night|evening|afternoon)|happy birthday|namaste/i)?.[0];
  if (greeting && verdict !== 'decline')
    reply = /birthday/i.test(greeting)
      ? pick(
          'Oh, thank you! That is kind.',
          'Arre, shukriya! Bahut accha laga.',
          'अरे, शुक्रिया! बहुत अच्छा लगा।'
        )
      : pick(
          `${greeting} to you too! Say it back for me.`,
          `${greeting}! Unhe bhi meri taraf se kehna.`,
          `${greeting}! उन्हें भी मेरी तरफ़ से कहना।`
        );
  if (task.due !== undefined && task.place) {
    if (verdict === 'accept')
      reply = pick(
        'Yes, I will be there.',
        'Haan, main aa {jaunga|jaungi}.',
        'हाँ, मैं आ {जाऊँगा|जाऊँगी}।'
      );
    else if (verdict === 'decline') {
      // The time is only blamed when the time is the reason.
      const then = blockFor(state, b, slotAt(state.seed, task.due, to)).kind;
      reply = ['work', 'study', 'sleep'].includes(then)
        ? pick(
            'Sorry, I cannot make that time.',
            'Sorry, us waqt main nahi aa {paunga|paungi}.',
            'माफ़ करना, उस वक़्त मैं नहीं आ {पाऊँगा|पाऊँगी}।'
          )
        : pick(
            'Thank you, but not this time.',
            'Shukriya, par is baar nahi.',
            'शुक्रिया, पर इस बार नहीं।'
          );
    } else if (verdict === 'postpone')
      reply = pick(
        'Not sure about that time. Can we pick another?',
        'Us waqt mushkil hai. Koi aur time rakhein?',
        'उस वक़्त मुश्किल है। कोई और समय रखें?'
      );
  }
  if (verdict === 'decline' && task.subject === 'job' && b.employed)
    reply = pick(
      'Thank you, but I am staying with the work I have.',
      'Shukriya, par main apne abhi ke kaam mein hi khush hoon.',
      'शुक्रिया, पर मैं अपने अभी के काम में ही खुश हूँ।'
    );
  if (verdict === 'answer' && task.subject === 'goal')
    reply = pick(
      `My goal is this: ${r.goal}`,
      `Mera sapna hai ki ${VOICE[to].goal[0]}.`,
      `मेरा सपना है कि ${VOICE[to].goal[1]}।`
    );
  // “How are you?” is answered with how they are, not with a yes.
  if (task.action === 'ask' && task.subject === 'wellbeing' && verdict !== 'decline') {
    const i = b.energy < 35 ? 0 : b.happiness >= 65 ? 1 : 2;
    reply = { en: WELL, hinglish: WELL_HI, hi: WELL_DEV }[lang][i];
  } else if (roll(11) < 0.5) {
    // Each of them begins in their own way.
    reply = `${OPENERS[to][{ en: 0, hinglish: 1, hi: 2 }[lang]]} ${reply}`;
  }
  return inflect(reply, to, task.who);
}

export function ruleAnswer(state: CityState, task: Task): Talk {
  const to = task.to!;
  const r = personById(to);
  const b = agentOf(state, to);
  const verdicts = allowedVerdicts(state, task);
  const roll = (salt: number) =>
    noise(state.seed, state.minute, numberOf(to), numberOf(task.who), salt);
  const tie = tieOf(state, to, task.who);
  const traits = r.personality.split(',');
  const lean = traits.reduce((n, t) => n + (OPEN.test(t) ? 8 : CAREFUL.test(t) ? -5 : 0), 0);
  const score =
    tie.friendship -
    50 +
    (tie.trust - 50) / 2 -
    tie.conflict / 2 +
    lean +
    (b.happiness - 60) / 4 +
    (roll(3) - 0.5) * 40;
  const busy = b.kind === 'work' || b.kind === 'study';
  const asking = ['job', 'coffee', 'lunch', 'business'].includes(task.subject);

  let verdict: Verdict = 'answer';
  if (task.action === 'propose') {
    // Real closeness, and then their own heart.
    if (verdicts.includes('accept') && score > 14) verdict = 'accept';
    else verdict = tie.friendship >= 55 && tie.conflict < 20 ? 'postpone' : 'decline';
  } else if (task.action === 'breakup') verdict = tie.friendship >= 70 ? 'answer' : 'accept';
  else if (task.action === 'reconcile')
    verdict = tie.conflict > 55 ? 'decline' : score > -20 ? 'accept' : 'postpone';
  else if (task.action === 'befriend')
    verdict = score > -10 ? 'accept' : tie.conflict >= 20 ? 'decline' : 'postpone';
  else if (verdicts.includes('accept') && (task.action === 'invite' || asking)) {
    if (tie.conflict >= 30 || score < -18) verdict = 'decline';
    // How they are just now says nothing about a time that is hours off.
    else if (task.action === 'invite' && task.due === undefined && (busy || b.energy < 30))
      verdict = 'postpone';
    else if (task.subject === 'job' && b.employed) verdict = score > 12 ? 'negotiate' : 'decline';
    else if (task.subject === 'job' || task.subject === 'business')
      verdict = score > 2 ? 'accept' : 'negotiate';
    else verdict = score > -6 ? 'accept' : 'postpone';
  } else if (!verdicts.includes('answer')) verdict = verdicts[0];
  else if (verdicts.includes('postpone') && b.energy < 25) verdict = 'postpone';
  if (!verdicts.includes(verdict)) verdict = verdicts[verdicts.length - 1];

  return talkOf(task, opening(state, task), written(state, task, verdict), verdict, 'rules');
}
