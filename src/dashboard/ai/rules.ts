/** What residents do without the model: seeded by the day, so it can be repeated. */
import { inflect } from '../../data/profiles';
import { langOf } from './command';
import { numberOf, personById, type PersonId } from '../../data/people';
import { dayOf, noise } from '../sim/calendar';
import {
  CHOICES,
  CHOICE_IDS,
  allowedActions,
  canDecide,
  decidedOn,
  type ChoiceId,
} from '../sim/choices';
import { mindFor } from '../sim/context';
import { agentOf, occupationOf, type Agent, type Answer, type CityState } from '../sim/engine';
import { recall } from '../sim/memory';
import { stageOf, tieOf } from '../sim/social';

/** Each resident's turn comes once a day, spread from 07:00 to the evening. */
export const turnOf = (id: PersonId) =>
  // Newcomers think between two of the ten.
  420 + (numberOf(id) < 10 ? numberOf(id) * 75 : (numberOf(id) - 10) * 150 + 37);
/** A turn missed by more than this waits for tomorrow. */
export const WINDOW = 180;

export function choiceFor(state: CityState, id: PersonId): ChoiceId {
  const a = agentOf(state, id);
  const open = CHOICE_IDS.filter((c) => CHOICES[c].applies(a));
  const roll = noise(state.seed, dayOf(state.minute), numberOf(id), 17);
  return open[Math.floor(roll * open.length)];
}

/** The resident whose turn has waited longest, if any. */
export function dueResident(state: CityState): { id: PersonId; waited: number } | null {
  const day = dayOf(state.minute);
  const time = state.minute % 1440;
  let best: { id: PersonId; waited: number } | null = null;
  for (const a of state.agents) {
    const waited = time - turnOf(a.id);
    if (waited < 0 || waited > WINDOW || !canDecide(a) || decidedOn(a, day)) continue;
    if (!best || waited > best.waited) best = { id: a.id, waited };
  }
  return best;
}

export function ruleDecision(state: CityState, id: PersonId, choice: ChoiceId): Answer {
  const a = agentOf(state, id);
  const open = allowedActions(a, choice);
  const roll = noise(state.seed, dayOf(state.minute), numberOf(id), 53);
  const { lean } = mindFor(state, id, choice);
  const led = a.energy >= 35 ? open.find((x) => x.id === lean?.action) : undefined;
  const action =
    led ?? (a.energy < 35 ? open[open.length - 1] : open[Math.floor(roll * open.length)]);
  return {
    who: id,
    choice,
    action: action.id,
    next: action.next,
    emotion: a.energy < 35 ? 'tired' : a.happiness >= 65 ? 'content' : 'uncertain',
    reason: led
      ? lean!.reason
      : a.energy < 35
        ? 'Low energy, so the gentlest option.'
        : 'Chosen by the town rules.',
    source: 'rules',
    because: mindFor(state, id, choice).notes,
  };
}

const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** What a question is about, by the words in it. The first that fits is answered. */
const ASKED: ReadonlyArray<readonly [RegExp, (state: CityState, a: Agent) => string | null]> = [
  [
    /\b(remember|memor(y|ies)|happened|news|lately|recent(ly)?|yesterday|today)\b/i,
    (state, a) => {
      const [m] = recall(a, state.minute, [], 1);
      return m ? `I still think about this, from Day ${dayOf(m.minute)}: ${m.text}` : null;
    },
  ],
  [
    /\b(why|decid\w*|decision|choice|chose|choose)\b/i,
    (_, a) => {
      const d = a.decisions?.[0];
      return d
        ? `My last choice was “${d.label}”, on Day ${dayOf(d.minute)}. ${d.reason}`
        : 'I have not had to make a notable choice yet.';
    },
  ],
  [
    /\b(friends?|know|trust|like|people|partner|colleagues?|relationships?)\b/i,
    (state, a) => {
      const known = personById(a.id).relationships.map(([other]) => ({
        name: personById(other).name,
        tie: tieOf(state, a.id, other),
      }));
      const best = known.sort((x, y) => y.tie.friendship - x.tie.friendship)[0];
      return best
        ? `I am closest to ${best.name}. If I had to put a word to it: ${stageOf(best.tie).toLowerCase()}.`
        : null;
    },
  ],
  [
    /\b(money|sav(e|ed|ings?)|rich|poor|afford|rent|loan|pay|paid|salary|income|earn\w*|tax(es)?)\b/i,
    (_, a) =>
      `I have ${rupees(a.savings)} put aside, and ${
        a.income ? `${rupees(a.income)} a month coming in` : 'nothing coming in at the moment'
      }.`,
  ],
  [
    /\b(work(ing)?|jobs?|career|boss|office|employ\w*)\b/i,
    (_, a) =>
      a.employed ? `${occupationOf(a)}, that is what I do.` : 'I do not have a job at the moment.',
  ],
  [
    /\b(goals?|dreams?|plans?|future|hop(e|ing)|want|wish)\b/i,
    (_, a) => `My goal is to ${lower(personById(a.id).goal)}`,
  ],
  [
    /\b(feel\w*|mood|happy|sad|tired|how are (you|things)|energy|(you|tum) ok(ay)?)\b/i,
    (_, a) =>
      a.energy < 30
        ? 'Tired, to be honest. I could do with some rest.'
        : a.happiness >= 72
          ? 'I am in good spirits.'
          : a.happiness >= 50
            ? 'All right, on the whole.'
            : 'It has not been the easiest time.',
  ],
];

/**
 * An answer without a model: the record that fits the question, said plainly. It never invents
 * anything, and says so when it does not follow.
 */
/** What the resident's own record says to a question, or null if it does not cover it. */
export function recorded(state: CityState, id: PersonId, question: string) {
  const a = agentOf(state, id);
  for (const [about, answer] of ASKED) {
    const said = about.test(question) && answer(state, a);
    if (said) return said;
  }
  return null;
}

export function ruleReply(state: CityState, id: PersonId, question = '') {
  const said = recorded(state, id, question);
  if (said) return said;
  const lang = langOf(question);
  if (lang === 'hi')
    return /पसंद|प्यार/.test(question)
      ? inflect(
          'हम अभी सिर्फ़ इस चैट में मिले हैं, तो जल्दी कुछ बड़ा नहीं कहू{ँगा|ँगी}। पर तुमसे बात करना अच्छा लग रहा है।',
          id
        )
      : 'इस पर क्या कहूँ, समझ नहीं आया। मेरे काम, दोस्तों या योजनाओं के बारे में पूछो।';
  const hi = lang !== 'en';
  // How they feel about the visitor: an honest answer, with nothing made up.
  if (
    /\b(like me|love me|miss me|my friend)\b|\bmujhe\b.*\b(pasand|pyar|pyaar|chahte|chahti|like)\b|मुझे.*(पसंद|प्यार)/i.test(
      question
    )
  )
    return hi
      ? inflect(
          'Hum abhi sirf is chat mein mile hain, toh itni jaldi kuch bada nahi {kahoonga|kahoongi}. Par tumse baat karna accha lag raha hai.',
          id
        )
      : 'We only know each other from this chat, so I will not claim too much. But I am glad you are talking with me.';
  return hi
    ? 'Is par kya kahoon, samajh nahi aaya. Mere kaam, doston ya plans ke baare mein poochho.'
    : 'I am not sure what to say to that. Ask me about my work, my friends or my plans.';
}
