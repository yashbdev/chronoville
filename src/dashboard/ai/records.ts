/**
 * What actually happened. Anything a resident says about the past comes from here: the recorded
 * conversations, meetings and bonds of this timeline at this moment. A model is never the source.
 */
import { PEOPLE, personById, type PersonId } from '../../data/people';
import { inflect } from '../../data/profiles';
import type { Lang } from '../sim/actions';
import { clock, dayOf } from '../sim/calendar';
import { agentOf, type CityState } from '../sim/engine';
import { isOpenPlan, plansOf, planText } from '../sim/life';
import { partnerOf } from '../sim/bonds';
import type { Simulation } from '../sim/simulation';
import { stageOf, tieOf } from '../sim/social';

const name = (id: PersonId) => personById(id).name;

/** Asking what has been: “kal Meera se kya baat hui thi”, “did you talk to Meera?”. */
const PAST =
  /\b(yesterday|what happened|what did|said|told you|talked|spoke|met|asked)\b|\b(did|have|had) (you|he|she|they) ((ever|already|just) )?(talk|speak|spoken|meet|ask|say|tell|see|seen|invite|propose|visit)(ed)?\b|\b(kal|pehle|parso)\b.*\b(hua|hui|mile|mila|mili|kiya|kaha|bola|pucha|baat (ki|hui))\b|\b(kya (baat|hua|kaha|bola|pucha|jawab)|baat (ki|hui|kiya)( thi| tha| hai)?$|ki thi|kiya tha|hui thi|kaha tha|bola tha|pucha tha|mile the|mila tha|mili thi|bataya tha)\b/i;
const KNOWING =
  /\b(do you know|you know who)\b|\b(ko )?(jante|jaante|janti|jaanti|pehchante|pehchanti)\b/i;

/** Asking what they feel for the visitor: “do you like me?”, “tum mujhe pasand karte ho?”. */
const FEELINGS =
  /\b(do you (like|love|miss) me|am i your friend)\b|\b(mujhe|mujhse)\b.*\b(pasand|pyar|pyaar|chahte|chahti|like)\b|मुझे.*(पसंद|प्यार)|मुझसे.*प्यार/i;
export const asksFeelings = (text: string) => FEELINGS.test(text);

export const asksThePast = (text: string) => PAST.test(text.replace(/[?!.]/g, ''));
export const asksIfKnown = (text: string) => KNOWING.test(text);

/** A sentence of a model's reply that says something took place. */
const CLAIM =
  /\b(already|yesterday|last (night|week|time|month)|earlier|the other day|this morning|(i|we)('ve| have| had)? (just )?(asked|told|talked|spoke|spoken|met|saw|invited|proposed|discussed|promised|kissed|visited)|(she|he|they)('d| had| has| have)? (said|told|agreed|refused|asked|promised|mentioned|replied))\b|\b(maine|humne|hamne|usne|unhone)\b.*\b(pucha|kaha|bola|bataya|mila|mile|baat)\b|\b(pehle hi|kal (maine|hum|usne)|baat (hui|ki) thi)\b|मैंने .*(पूछा|कहा|बताया)|उसने .*(कहा|बताया)/i;
/** “I just finished…”, “catching up with…”: things done, however they are put. */
const DONE = /\b(i (just|recently) (\w+ed|had|got|came|went|saw|met)|(caught|catching) up with)\b/i;
/** Something said to have happened to another resident. */
const PAST_TENSE = /\b(was|were|had|did|told|said|came|went|met|saw|got|\w{3,}ed)\b/i;
const NAMED = new RegExp(`\\b(${PEOPLE.map((p) => p.name).join('|')})\\b`, 'i');

export const claimsAnEvent = (reply: string) =>
  CLAIM.test(reply) ||
  DONE.test(reply) ||
  (reply.match(/[^.!?।]+/g) ?? []).some((s) => NAMED.test(s) && PAST_TENSE.test(s));

/**
 * A model cannot ring, write or turn up: only a request recorded by the town does any of that, so a
 * reply that undertakes to is not passed on.
 */
const UNDERTAKING =
  /\b(i('ll| will| shall| can| am going to|'m going to)|let me) (\w+ )?(call|phone|ring|text|message|meet|come|be there|keep you posted|remind|visit|bring|send|join|drop by|let you know|check (on|in))\b|\b(call|text|message) you (later|tomorrow|soon|back|at)\b|\bsee you (tomorrow|at \d)|\b(let'?s|we (can|could|should|will)|shall we|wanna|want to|how about (we )?)\s*(meet|grab|get|go|catch up|have (a )?(coffee|chai|lunch|dinner))\b|\b(i'?ll|i will) (be|wait) (there|here) for you\b/i;
export const claimsAPromise = (reply: string) => UNDERTAKING.test(reply.replace(/’/g, "'"));

/**
 * A model knows nothing that was not put in front of it: a shared past it recalls, something the
 * visitor “said before”, or a thing it says it just did, is its own invention.
 */
const RECOLLECTION =
  /\bremember (when|how|that time)\b|\b(as|like) (you|i) (said|told|mentioned)\b|\byou (told|said|mentioned)( to me| me)?( that)?\b.{0,40}\b(before|yesterday|last|earlier)\b|\blast time (you|we)\b|\bwe (met|talked|spoke|went|had|were) \b|(?<!\bif )\bi (just |recently |actually )?(was|went|had|saw|made|finished|tried|met|ran|read|cooked|played|painted|watched|spent|took|started|did)\b(?! (you|say|not|never|no )\b)|\bi('ve| have) (just |been (?!thinking|wondering|feeling|meaning|curious)\b)\w+/i;
export const claimsAMemory = (reply: string) => RECOLLECTION.test(reply.replace(/’/g, "'"));

/** Asking what they mean to do: “what are your plans?”, “aaj kya karoge?”. */
const PLANS =
  /\b(your plans?|any plans|plans? (for )?(today|tonight|tomorrow)|what (are|will) you (doing|do) (today|tonight|tomorrow|later))\b|\b(aaj|kal|shaam|baad)\b.*\b(kya (karoge|karogi|karne wale|karne wali|plan)|plan)\b|\bkya plan\b|(आज|कल|शाम).*(क्या करोगे|क्या करोगी|प्लान)|क्या प्लान/i;
/** Asking why something did not happen as meant. */
const CHANGED =
  /\b(why).*\b(cancel(led)?|move[d]?|reschedul\w*|miss(ed)?|not (come|go))\b|\b(kyun|kyu|kyon)\b.*\b(cancel|nahi (aaye|aaya|gaye|gaya|aayi|gayi))\b|क्यों.*(कैंसल|नहीं (आए|आया|गए|गया))/i;
export const asksPlans = (text: string) => PLANS.test(text);
export const asksWhyChanged = (text: string) => CHANGED.test(text);

const when = (state: CityState, minute: number) =>
  `${clock(minute)}${dayOf(minute) === dayOf(state.minute) ? '' : ` (Day ${dayOf(minute)})`}`;

/** What they mean to do, as far as it is decided. */
export function plans(state: CityState, me: PersonId, lang: Lang) {
  const open = plansOf(state, me)
    .filter(isOpenPlan)
    .sort((a, b) => a.at - b.at)
    .slice(0, 3)
    .map((p) => `${when(state, p.at)} — ${planText(state, p, me)}`);
  const goal = agentOf(state, me).activity.toLowerCase();
  if (!open.length)
    return {
      en: `Nothing fixed beyond my usual day. Right now: ${goal}.`,
      hinglish: `Abhi koi khaas plan nahi hai, bas roz ka kaam. Is waqt: ${goal}.`,
      hi: `अभी कोई खास योजना नहीं है, बस रोज़ का काम। इस समय: ${goal}.`,
    }[lang];
  return `${{ en: 'What I have planned:', hinglish: 'Mera plan yeh hai:', hi: 'मेरी योजना:' }[lang]} ${open.join('; ')}.`;
}

/** Why the latest plan was moved or called off. */
export function whyChanged(state: CityState, me: PersonId, lang: Lang) {
  const p = plansOf(state, me)
    .filter((x) => x.note)
    .at(-1);
  if (!p)
    return {
      en: 'I have not moved or called off anything lately.',
      hinglish: 'Maine haal mein koi plan cancel ya shift nahi kiya.',
      hi: 'मैंने हाल में कोई योजना रद्द या आगे नहीं की।',
    }[lang];
  const what = planText(state, p, me);
  return p.status === 'cancelled'
    ? {
        en: `I called off ${what}: ${p.note}.`,
        hinglish: `Woh plan cancel hua (${what}), kyunki ${p.note}.`,
        hi: `वह योजना रद्द हुई (${what}), क्योंकि ${p.note}.`,
      }[lang]
    : {
        en: `I moved ${what} to ${when(state, p.at)}, because ${p.note}.`,
        hinglish: `Maine plan ${when(state, p.at)} par kar diya (${what}), kyunki ${p.note}.`,
        hi: `मैंने योजना ${when(state, p.at)} पर कर दी (${what}), क्योंकि ${p.note}.`,
      }[lang];
}

/** Facts about two people, stated plainly. */
export function standing(sim: Simulation, me: PersonId, other: PersonId, lang: Lang) {
  const tie = tieOf(sim.state, me, other);
  if (lang === 'hi') {
    if (partnerOf(sim.state, me) === other) return `${name(other)} और मैं साथ हैं।`;
    return stageOf(tie) === 'Stranger'
      ? inflect(`${name(other)} का नाम {जानता|जानती} हूँ, पर अभी ठीक से मुलाकात नहीं हुई।`, me)
      : inflect(`हाँ, ${name(other)} को {जानता|जानती} हूँ।`, me);
  }
  const hi = lang !== 'en';
  if (partnerOf(sim.state, me) === other)
    return hi ? `${name(other)} aur main saath hain.` : `${name(other)} and I are together.`;
  const stage = stageOf(tie);
  if (stage === 'Stranger')
    return hi
      ? inflect(
          `${name(other)} ka naam {jaanta|jaanti} hoon, par abhi theek se mulaqat nahi hui.`,
          me
        )
      : `I know the name ${name(other)}, but we have not really met.`;
  const word = stage.toLowerCase();
  return hi
    ? inflect(`Haan, ${name(other)} ko {jaanta|jaanti} hoon. Hamara rishta abhi: ${word}.`, me)
    : `Yes, I know ${name(other)}. We are ${stage === 'Acquaintance' ? 'acquaintances' : `${word}s`}.`;
}

/** The answer to a question about the past, quoting only what is on record. */
export function recall(
  sim: Simulation,
  me: PersonId,
  other: PersonId | undefined,
  lang: Lang,
  yesterday = false
) {
  const hi = lang !== 'en';
  const today = dayOf(sim.state.minute);
  const none = () =>
    `${other ? `${name(other)} से ${yesterday ? 'कल ' : ''}कोई बात नहीं हुई` : 'मेरे रिकॉर्ड में ऐसा कुछ नहीं है'}।`;
  const onDay = (minute: number) => !yesterday || dayOf(minute) === today - 1;
  const talk = sim
    .conversations()
    .find((t) => t.with.includes(me) && (!other || t.with.includes(other)) && onDay(t.minute));
  if (talk && lang === 'hi') {
    const them = name(talk.with.find((id) => id !== me)!);
    const said = talk.lines
      .map((l) => `${l.who === me ? 'मैंने' : `${them} ने`} कहा “${l.text}”`)
      .join(', ');
    return `Day ${dayOf(talk.minute)} को ${them} से बात हुई थी: ${said}।`;
  }
  if (talk) {
    const them = name(talk.with.find((id) => id !== me)!);
    const said = talk.lines
      .map((l) =>
        l.who === me
          ? hi
            ? `maine kaha “${l.text}”`
            : `I said “${l.text}”`
          : hi
            ? `${them} ne kaha “${l.text}”`
            : `${them} said “${l.text}”`
      )
      .join(', ');
    return hi
      ? `Day ${dayOf(talk.minute)} ko ${them} se baat hui thi: ${said}.`
      : `On Day ${dayOf(talk.minute)} I spoke with ${them}: ${said}.`;
  }
  const memory = agentOf(sim.state, me).memories.find(
    (m) => (!other || m.related?.includes(other)) && onDay(m.minute)
  );
  if (lang === 'hi')
    return memory ? `मेरे रिकॉर्ड में Day ${dayOf(memory.minute)} का यह है: ${memory.text}` : none();
  if (memory)
    return hi
      ? `Mere record mein Day ${dayOf(memory.minute)} ka yeh hai: ${memory.text}`
      : `What I have on record, from Day ${dayOf(memory.minute)}: ${memory.text}`;
  if (other)
    return hi
      ? `Mere record mein ${name(other)} se ${yesterday ? 'kal ' : ''}koi baat nahi hui.`
      : `I have no record of talking with ${name(other)}${yesterday ? ' yesterday' : ''}.`;
  return hi
    ? `${yesterday ? 'Kal ka' : 'Aisa'} kuch mere record mein nahi hai.`
    : `I have nothing on record${yesterday ? ' from yesterday' : ''} about that.`;
}
