/**
 * What a message asks of the resident about the visitor themselves: to be rung or reminded, what was
 * promised or asked, what the visitor said before, and a few things that have one honest answer.
 * Everything said here comes from the record of the town. Nothing is made up, and no model is asked.
 */
import { personById, type PersonId } from '../../data/people';
import { inflect, PROFILES } from '../../data/profiles';
import type { Lang } from '../sim/actions';
import { features } from '../features';
import { partnerOf } from '../sim/bonds';
import type { CallOrder } from '../sim/calls';
import { clock, dayOf } from '../sim/calendar';
import { agentOf, type CityState } from '../sim/engine';
import type { Chat, Simulation } from '../sim/simulation';
import { stageOf, tieOf } from '../sim/social';
import { isUnfinished, type Task } from '../sim/tasks';
import { cardText } from './taskText';
import { findPeople, wordsOf, PRONOUNS } from './command';
import { dueOf, spokenTime } from './when';

export type Matter = {
  text: string;
  /** `record`: what the town holds. `rules`: a written line. */
  source: 'record' | 'rules';
  call?: CallOrder;
};

/** The short and misspelt forms people type, put the way the readings below expect them. */
const SHORT: [RegExp, string][] = [
  [/\bu\b/gi, 'you'],
  [/\br\b/gi, 'are'],
  [/\bur\b/gi, 'your'],
  [/\brn\b/gi, 'right now'],
  [/\b(whr|wher)\b/gi, 'where'],
  [/\b(wat|wht)\b/gi, 'what'],
  [/\bim\b/gi, "i'm"],
  [/\b(plz|pls|plis)\b/gi, 'please'],
  [/\b4 (a )?living\b/gi, 'for a living'],
  [/\bfeelin\b/gi, 'feeling'],
  [/\b(lonley|lonly|lonelly)\b/gi, 'lonely'],
  [/\b(tomorow|tommorow|tommorrow|tmrw|tmr)\b/gi, 'tomorrow'],
  [/\b(mins)\b/gi, 'minutes'],
  [/\b(mornin|morng)\b/gi, 'morning'],
];
export const spelledOut = (text: string) => SHORT.reduce((s, [re, as]) => s.replace(re, as), text);

const L = (lang: Lang, en: string, hinglish: string, hi: string) => ({ en, hinglish, hi })[lang];

/* ------------------------------- Ring me back ----------------------------- */

const RINGING = /\b(call|phone|fone|ring|buzz|dial)(s|ing|back|backs)?\b|कॉल|फ़ोन|फोन/i;
/** “Call me”, where it is not somebody else who calls: “no one calls me” asks for nothing. */
const CALL_ME =
  /(?<!\b(one|body|he|she|they|people|someone|who|never|i|to) )\b(call|phone|ring|buzz|dial) me\b/i;
const NOBODY =
  /\b(no ?one|nobody|koi (bhi )?(mujhe )?(call|phone|fone)\b.{0,12}\b(nahi|nahin))\b|कोई .*(कॉल|फ़ोन) नहीं/i;
const REMIND = /\bremind me\b|\byaad (dila|dilana|dilaana|dilado|dilaiye)\w*|याद दिला/i;
/** “Call karna”, “phone kar dena”: asked of the one spoken to. */
const IMPERATIVE =
  /\bring (maar|maarna|mar) ?(dena|do|dijiye)?\b|\b(call|phone|fone|ring) (kar(na|o|iye|ein)?( (dena|lena|do|dijiye))?|kar (do|dena|lena)|lagao|lagana)\b|(कॉल|फ़ोन|फोन) (करना|करो|कर (दो|देना)|कीजिए)/i;
const WILL_YOU =
  /\b(can|could|will|would) you\b.*\b(call|phone|ring)\b|\bgive (me )?a (call|ring|buzz)\b|\bcall back\b|\b(call|phone) (kar(oge|ogi|enge)|karegi|karega)\b|(कॉल|फ़ोन|फोन) (करोगे|करोगी|करेंगे|करेंगी)/i;
/** Telling of a call, or asking after one, rather than asking for one. */
const ABOUT_A_CALL =
  /\b(did|didn'?t|did not|why|have you|has|was|were|nahi kiya|nahin kiya|kiya tha|kyun|kyu|kyon|who called)\b|क्यों|किया था|नहीं किया/i;
const WHEN_CALL = /\b(what time|when|kab|kitne baje)\b|कब|कितने बजे/i;
const NO_MORE =
  /\b(don'?t|do not|never|stop|cancel|no need to)\b|\b(mat|band) (karo|karna|kar do)\b|\b(call|phone) (mat|na)\b|\bzaroorat nahi\b|मत (करो|करना)|रद्द|कैंसल/i;
const NOW = /\b(right now|now|abhi|turant|immediately|asap)\b|अभी|तुरंत/i;
const LATER =
  /\b(later|in a (bit|while)|after (some time|a while|sometime)|thodi der|baad (mein|me))\b|थोड़ी देर|बाद में/i;

/** The minute asked for: a time said, “later”, or else at once. */
function whenAsked(text: string, now: number) {
  const due = dueOf(text, now);
  if (due !== null) return due;
  const bare = /\bin (\d+)\b(?!\s*(am|pm|o'?clock|baje))/i.exec(text);
  if (bare) return now + Number(bare[1]);
  return LATER.test(text) && !NOW.test(text) ? now + 30 : now;
}

/**
 * While voice calls are not offered, what would have been said about one. Reminders are still kept,
 * and arrive as messages.
 */
const written = (lang: Lang, me: PersonId, en: string, hinglish: string, hi: string) =>
  features.voiceCalling ? null : L(lang, en, inflect(hinglish, me), inflect(hi, me));

const promises = (state: CityState, who: PersonId) =>
  (state.callbacks ?? []).filter((p) => p.who === who && p.status === 'waiting');

const clockAt = (state: CityState, minute: number) =>
  `${clock(minute)}${dayOf(minute) === dayOf(state.minute) ? '' : `, Day ${dayOf(minute)}`}`;

function ringMe(sim: Simulation, me: PersonId, text: string, lang: Lang): Matter | null {
  const reminding = REMIND.test(text);
  if ((!RINGING.test(text) && !reminding) || NOBODY.test(text)) return null;
  const { state } = sim;
  const others = findPeople(state, wordsOf(text), me);
  // “Meera ko phone karo” and “ask Dev to call me” are requests about somebody else.
  if (others.length && !reminding) return null;
  const waiting = promises(state, me);
  const all = /\b(all|every|sab|saare|callbacks|calls)\b|सब|सारे/i.test(text);
  if (NO_MORE.test(text) && !/\b(don'?t|do not) (forget|miss)\b|bhool(na)? (mat|na)/i.test(text)) {
    const any = all ? (state.callbacks ?? []).some((p) => p.status === 'waiting') : waiting.length;
    return {
      source: 'record',
      ...(any && { call: { do: 'drop', ...(!all && { who: me }) } }),
      text: any
        ? (written(
            lang,
            me,
            'All right, I will not send it. It is cancelled.',
            'Theek hai, cancel kar {diya|di}. Ab message nahi aayega.',
            'ठीक है, रद्द कर {दिया|दी}। अब संदेश नहीं आएगा।'
          ) ??
          L(
            lang,
            'All right, I will not ring. It is cancelled.',
            inflect('Theek hai, call cancel kar {diya|di}. Ab nahi {karunga|karungi}.', me),
            inflect('ठीक है, कॉल रद्द कर {दिया|दी}। अब नहीं करू{ँगा|ँगी}।', me)
          ))
        : (written(
            lang,
            me,
            'Nothing was waiting, so there is nothing to cancel.',
            'Kuch pending tha hi nahi, toh cancel karne ko kuch nahi.',
            'कुछ बाक़ी था ही नहीं, तो रद्द करने को कुछ नहीं।'
          ) ??
          L(
            lang,
            'There was no call waiting, so there is nothing to cancel.',
            'Koi call pending thi hi nahi, toh cancel karne ko kuch nahi.',
            'कोई कॉल बाक़ी थी ही नहीं, तो रद्द करने को कुछ नहीं।'
          )),
    };
  }
  if (WHEN_CALL.test(text) && RINGING.test(text))
    return {
      source: 'record',
      text: waiting.length
        ? (written(
            lang,
            me,
            `I will message you at ${clockAt(state, waiting[0].at)}, town time.`,
            `${clockAt(state, waiting[0].at)} par message {karunga|karungi}, town ke time se.`,
            `${clockAt(state, waiting[0].at)} पर संदेश भेजू{ँगा|ँगी}, शहर के समय से।`
          ) ??
          L(
            lang,
            `At ${clockAt(state, waiting[0].at)}, town time.`,
            inflect(
              `${clockAt(state, waiting[0].at)} par call {karunga|karungi}, town ke time se.`,
              me
            ),
            inflect(`${clockAt(state, waiting[0].at)} पर कॉल करू{ँगा|ँगी}, शहर के समय से।`, me)
          ))
        : (written(
            lang,
            me,
            'Voice calling is coming soon. Ask me to remind you, say when, and I will message you.',
            'Voice calling jald aa rahi hai. Yaad dilane ko kaho aur time batao, main message {karunga|karungi}.',
            'वॉइस कॉलिंग जल्द आ रही है। याद दिलाने को कहिए और समय बताइए, मैं संदेश भेजू{ँगा|ँगी}।'
          ) ??
          L(
            lang,
            'You have not asked me to ring. Say when, and I will.',
            inflect('Tumne call ka time nahi bataya. Batao kab, main {karunga|karungi}.', me),
            inflect('आपने कॉल का समय नहीं बताया। बताइए कब, मैं करू{ँगा|ँगी}।', me)
          )),
    };
  const asked =
    reminding ||
    WILL_YOU.test(text) ||
    IMPERATIVE.test(text) ||
    CALL_ME.test(text) ||
    /^\W*(please )?(call|phone|ring) (now|later|back)\b/i.test(text) ||
    /\b(mujhe|mujhko|muje)\b.{0,30}\b(call|phone|fone) (kar|lagao)\w*|मुझे.{0,30}(कॉल|फ़ोन|फोन) (कर|लगा)/i.test(
      text
    );
  if (ABOUT_A_CALL.test(text) && !WILL_YOU.test(text)) return afterCall(sim, me, lang);
  if (!asked) return null;
  // “Call me Sam” is a name.
  if (
    /^\W*(please )?call me \p{L}+\W*$/iu.test(text) &&
    !/\b(now|later|back|tonight|tomorrow|again|soon|please)\b/i.test(text) &&
    dueOf(text, state.minute) === null
  )
    return null;
  const at = whenAsked(text, state.minute);
  const note = reminding
    ? (
        /\bremind me (?:to |about |that )?(.+)$/i.exec(text)?.[1] ??
        /yaad (?:dila\w*)(?: ki| ke| na)?\s+(.+)$/i.exec(text)?.[1] ??
        text
      ).slice(0, 80)
    : undefined;
  const asleep = agentOf(state, me).kind === 'sleep' && !agentOf(state, me).path;
  const soon = at <= state.minute;
  const busy = !!agentOf(state, me).phone;
  const mins = at - state.minute;
  const span = mins < 90 ? `${mins}` : '';
  // A call wanted this minute cannot be had; a reminder, or a time ahead, becomes a message.
  if (!features.voiceCalling && soon && !reminding)
    return {
      source: 'rules',
      text: written(
        lang,
        me,
        'Voice calling is coming soon, so I cannot ring yet. I am right here on messages.',
        'Voice calling jald aa rahi hai, abhi call nahi kar {sakta|sakti}. Yahin message par hoon.',
        'वॉइस कॉलिंग जल्द आ रही है, अभी कॉल नहीं कर {सकता|सकती}। यहीं संदेश पर हूँ।'
      )!,
    };
  const when = span
    ? `in ${span} minutes, at ${clockAt(state, at)}`
    : spokenTime(state.minute, at, 'en');
  const instead = soon
    ? written(
        lang,
        me,
        'Sure, I will send it to you as a message.',
        'Theek hai, message mein bhej {deta|deti} hoon.',
        'ठीक है, संदेश में भेज {देता|देती} हूँ।'
      )
    : written(
        lang,
        me,
        `Voice calling is coming soon, so I will send you a message ${when} instead.`,
        `Voice calling jald aa rahi hai, isliye ${span ? `${span} minute baad, ${clockAt(state, at)} par` : spokenTime(state.minute, at, 'hinglish')} message {karunga|karungi}.`,
        `वॉइस कॉलिंग जल्द आ रही है, इसलिए ${span ? `${span} मिनट बाद, ${clockAt(state, at)} पर` : spokenTime(state.minute, at, 'hi')} संदेश भेजू{ँगा|ँगी}।`
      );
  const said = soon
    ? asleep
      ? L(
          lang,
          'You caught me asleep. I will ring the moment I am up.',
          inflect('Abhi so {raha|rahi} tha. Uthte hi call {karunga|karungi}.', me).replace(
            'rahi tha',
            'rahi thi'
          ),
          inflect('अभी सो {रहा था|रही थी}। उठते ही कॉल करू{ँगा|ँगी}।', me)
        )
      : busy
        ? L(
            lang,
            'I am on another call. I will ring as soon as it ends.',
            inflect('Abhi doosri call par hoon. Khatam hote hi {karunga|karungi}.', me),
            inflect('अभी दूसरी कॉल पर हूँ। ख़त्म होते ही करू{ँगा|ँगी}।', me)
          )
        : L(
            lang,
            'Calling you now.',
            inflect('Abhi call {karta|karti} hoon.', me),
            inflect('अभी कॉल {करता|करती} हूँ।', me)
          )
    : L(
        lang,
        `All right. I will ${reminding ? 'remind you' : 'ring you'} ${span ? `in ${span} minutes, at ${clockAt(state, at)}` : spokenTime(state.minute, at, 'en')}.`,
        inflect(
          `Theek hai. ${span ? `${span} minute baad, ${clockAt(state, at)} par` : `${spokenTime(state.minute, at, 'hinglish').replace(/^\w/, (c) => c.toUpperCase())}`} call {karunga|karungi}${reminding ? ' aur yaad {dilaunga|dilaungi}' : ''}.`,
          me
        ),
        inflect(
          `ठीक है। ${span ? `${span} मिनट बाद, ${clockAt(state, at)} पर` : spokenTime(state.minute, at, 'hi')} कॉल करू{ँगा|ँगी}${reminding ? ' और याद दिलाऊ{ँगा|ँगी}' : ''}।`,
          me
        )
      );
  return {
    source: 'rules',
    text: instead ?? said,
    call: { do: 'later', who: me, at, ...(note && { note }) },
  };
}

/** “Did you call?”, “why didn't you ring?”: what the record of calls says. */
function afterCall(sim: Simulation, me: PersonId, lang: Lang): Matter {
  const { state } = sim;
  const next = promises(state, me)[0];
  if (next)
    return {
      source: 'record',
      text:
        written(
          lang,
          me,
          `It is not time yet. I am to message you at ${clockAt(state, next.at)}.`,
          `Abhi time nahi hua. ${clockAt(state, next.at)} par message {karunga|karungi}.`,
          `अभी समय नहीं हुआ। ${clockAt(state, next.at)} पर संदेश भेजू{ँगा|ँगी}।`
        ) ??
        L(
          lang,
          `It is not time yet. I am to ring at ${clockAt(state, next.at)}.`,
          inflect(`Abhi time nahi hua. ${clockAt(state, next.at)} par call {karunga|karungi}.`, me),
          inflect(`अभी समय नहीं हुआ। ${clockAt(state, next.at)} पर कॉल करू{ँगा|ँगी}।`, me)
        ),
    };
  const last = (state.calls ?? []).filter((c) => c.from === me && c.to === 'you').at(-1);
  const wrote = last && sim.chatsWith(me).some((c) => c.call === last.id && !last.answered);
  if (!features.voiceCalling && (!last || wrote))
    return {
      source: 'record',
      text: last
        ? L(
            lang,
            `Voice calling is coming soon. I sent you a message at ${clockAt(state, last.minute)}.`,
            `Voice calling jald aa rahi hai. Maine ${clockAt(state, last.minute)} par message bheja tha.`,
            `वॉइस कॉलिंग जल्द आ रही है। मैंने ${clockAt(state, last.minute)} पर संदेश भेजा था।`
          )
        : L(
            lang,
            'Voice calling is coming soon. Ask me to remind you, and I will message you.',
            inflect(
              'Voice calling jald aa rahi hai. Yaad dilane ko kaho, main message bhej {dunga|dungi}.',
              me
            ),
            inflect('वॉइस कॉलिंग जल्द आ रही है। याद दिलाने को कहिए, मैं संदेश भेज {दूँगा|दूँगी}।', me)
          ),
    };
  if (!last)
    return {
      source: 'record',
      text: L(
        lang,
        'I have not rung you, and you had not asked me to. Say when, and I will.',
        inflect('Maine call nahi kiya, aur tumne kaha bhi nahi tha. Batao kab {karun|karun}.', me),
        'मैंने कॉल नहीं किया, और आपने कहा भी नहीं था। बताइए कब करूँ।'
      ),
    };
  const how =
    last.outcome === 'missed'
      ? L(lang, 'you did not pick up', 'tumne uthaya nahi', 'आपने उठाया नहीं')
      : last.outcome === 'declined'
        ? L(lang, 'you declined it', 'tumne decline kar diya', 'आपने काट दिया')
        : L(lang, 'we spoke', 'hamari baat hui thi', 'हमारी बात हुई थी');
  return {
    source: 'record',
    text: L(
      lang,
      `I rang you at ${clockAt(state, last.minute)}, and ${how}.`,
      `Maine ${clockAt(state, last.minute)} par call kiya tha, ${how}.`,
      `मैंने ${clockAt(state, last.minute)} पर कॉल किया था, ${how}।`
    ),
  };
}

/* ------------------------------ What was asked ---------------------------- */

const PROMISED =
  /\b(lined up|anything (planned|pending|scheduled))\b|\bwhat (have|do) (i|we) (got|have)\b.{0,20}\b(planned|pending|scheduled|with you)\b|\bpromise\w*\b|\bwhat did i (just )?(ask|tell) you to\b|\b(what|which)\b.*\bi (asked|ordered) you\b|\bremind me what i asked\b|\bmaine (tumhe|tumse|aapse|aapko) kya (kaha|bola) (tha )?karne\b|\bkya karne ko (kaha|bola)\b|\bvaada\b|\bwaada\b|वादा|क्या करने को कहा/i;

/** “Promise you will wake me”: a promise asked for, not one asked after. */
const ASK_PROMISE =
  /^\W*(please |pls )?(promise|swear)\b(?! (me )?(what|that you (said|promised)))|\b(can|will|would) you promise\b|\b(vaada|waada|wada|promise) (karo|kar|kijiye)\b(?!.{0,6}\b(tha|thi)\b)|वादा (करो|कीजिए)/i;

function promised(sim: Simulation, me: PersonId, text: string, lang: Lang): Matter | null {
  // “Promise you will call me” is simply asking for the call.
  if (ASK_PROMISE.test(text) && RINGING.test(text)) return null;
  if (ASK_PROMISE.test(text))
    return {
      source: 'rules',
      text:
        written(
          lang,
          me,
          'I will only promise what I can do from here: remind you with a message. Give me a time, like “remind me at 7”, and it goes on my list.',
          'Vaada usi ka {karunga|karungi} jo yahan se ho sake: message se yaad dilana. Time batao, jaise “7 baje yaad dilana”, toh likh {lunga|lungi}.',
          'वादा उसी का करू{ँगा|ँगी} जो यहाँ से हो सके: संदेश से याद दिलाना। समय बताइए, जैसे “7 बजे याद दिलाना”, तो लिख लू{ँगा|ँगी}।'
        ) ??
        L(
          lang,
          'I will only promise what I can do from here: ring you or remind you. Give me a time, like “call me at 7”, and it goes on my list.',
          inflect(
            'Vaada usi ka {karunga|karungi} jo yahan se ho sake: call karna ya yaad dilana. Time batao, jaise “7 baje call karna”, toh likh {lunga|lungi}.',
            me
          ),
          inflect(
            'वादा उसी का करू{ँगा|ँगी} जो यहाँ से हो सके: कॉल करना या याद दिलाना। समय बताइए, जैसे “7 बजे कॉल करना”, तो लिख लू{ँगा|ँगी}।',
            me
          )
        ),
    };
  if (!PROMISED.test(text)) return null;
  const { state } = sim;
  const today = dayOf(state.minute);
  // In a question about the past, “kal” is yesterday.
  const yesterday = /\b(yesterday|kal)\b|कल/i.test(text);
  const made = (minute: number) => !yesterday || dayOf(minute) === today - 1;
  const ahead = /\b(lined up|planned|pending|scheduled)\b/i.test(text);
  const calls = (state.callbacks ?? []).filter(
    (p) => p.who === me && (ahead ? p.status === 'waiting' : p.status !== 'dropped')
  );
  const tasks = (state.tasks ?? []).filter(
    (t) => t.who === me && (ahead ? isUnfinished(t) : t.status !== 'cancelled')
  );
  const line = (t: Task) => {
    const card = cardText(state, { ...t, lang }, false);
    return `${card.label} (${card.status})`;
  };
  const items = [
    ...calls
      .filter((p) => made(p.made))
      .map((p) =>
        L(
          lang,
          `to ${p.note ? `remind you (“${p.note}”)` : features.voiceCalling ? 'ring you' : 'message you'} at ${clockAt(state, p.at)}${p.status === 'rung' ? ', which I did' : ''}`,
          `${clockAt(state, p.at)} par ${p.note ? `yaad dilana (“${p.note}”)` : features.voiceCalling ? 'call karna' : 'message karna'}${p.status === 'rung' ? ', woh ho gaya' : ''}`,
          `${clockAt(state, p.at)} पर ${p.note ? `याद दिलाना (“${p.note}”)` : features.voiceCalling ? 'कॉल करना' : 'संदेश भेजना'}${p.status === 'rung' ? ', वह हो गया' : ''}`
        )
      ),
    ...tasks.filter((t) => made(t.started)).map(line),
  ].slice(-3);
  if (items.length)
    return {
      source: 'record',
      text: `${L(lang, yesterday ? 'Yesterday you asked, and I agreed:' : 'What you asked of me:', yesterday ? 'Kal tumne yeh kaha tha:' : 'Tumne mujhse yeh kaha tha:', yesterday ? 'कल आपने यह कहा था:' : 'आपने मुझसे यह कहा था:')} ${items.join('; ')}.`,
    };
  const still = promises(state, me)[0];
  if (/\b(asked|told you)\b/i.test(text) && !still)
    return {
      source: 'record',
      text: L(
        lang,
        `You did not ask me for anything${yesterday ? ' yesterday' : ''}, as far as my record goes.`,
        `Mere record mein ${yesterday ? 'kal ' : ''}aapne mujhse kuch karne ko nahi kaha.`,
        `मेरे रिकॉर्ड में ${yesterday ? 'कल ' : ''}आपने मुझसे कुछ करने को नहीं कहा।`
      ),
    };
  return {
    source: 'record',
    text:
      L(
        lang,
        ahead
          ? 'Nothing is lined up just now.'
          : `I have no promise${yesterday ? ' from yesterday' : ''} on record.`,
        `Mere record mein ${yesterday ? 'kal ka ' : ''}koi vaada nahi hai.`,
        `मेरे रिकॉर्ड में ${yesterday ? 'कल का ' : ''}कोई वादा नहीं है।`
      ) +
      (still
        ? L(
            lang,
            ` I am still to ${features.voiceCalling ? 'ring' : 'message'} you at ${clockAt(state, still.at)}.`,
            ` Haan, ${clockAt(state, still.at)} par ${features.voiceCalling ? 'call' : 'message'} karna baaki hai.`,
            ` हाँ, ${clockAt(state, still.at)} पर ${features.voiceCalling ? 'कॉल करना' : 'संदेश भेजना'} बाक़ी है।`
          )
        : ''),
  };
}

/** “Did you cancel it?” */
function cancelled(sim: Simulation, me: PersonId, text: string, lang: Lang): Matter | null {
  if (
    !/\bdid you (cancel|stop|drop) (it|that)?\b|\bcancel (kiya|kar diya)( kya)?\b|रद्द किया/i.test(
      text
    )
  )
    return null;
  const open =
    promises(sim.state, me).length +
    (sim.state.tasks ?? []).filter((t) => t.who === me && isUnfinished(t)).length;
  return {
    source: 'record',
    text: open
      ? L(
          lang,
          `No, ${open === 1 ? 'one thing is' : `${open} things are`} still to be done. Say “cancel” to drop it.`,
          `Nahi, ${open} kaam abhi baaki hai. Chhodna ho toh “cancel” bolo.`,
          `नहीं, ${open} काम अभी बाक़ी है। छोड़ना हो तो “cancel” कहिए।`
        )
      : L(
          lang,
          'Nothing of yours is waiting now.',
          'Haan, ab aapka koi kaam pending nahi hai.',
          'हाँ, अब आपका कोई काम बाक़ी नहीं है।'
        ),
  };
}

/** “Usne kya kaha?”, “what did she say?”: the reply that was recorded, or that there is none. */
function replyFrom(
  sim: Simulation,
  me: PersonId,
  text: string,
  lang: Lang,
  last?: PersonId
): Matter | null {
  if (
    !/\bdid you (tell|ask|message|text|call|invite) (him|her|them|\p{Lu}\p{L}+)\b|\b(kya hua (uska|unka|uski)|bata diya( kya)?)\b|\bwhat did (he|she|they|\p{L}+) (say|reply|answer)\b|\b(usne|unhone|\p{L}+ ne) kya (kaha|bola|jawab diya)\b|उसने क्या कहा|ने क्या कहा/iu.test(
      text
    )
  )
    return null;
  const { state } = sim;
  const named = findPeople(state, wordsOf(text), me)[0]?.id;
  const task = (state.tasks ?? [])
    .filter((t) => t.who === me && t.to && (!named || t.to === named))
    .at(-1);
  const them = named ?? task?.to ?? last;
  if (!task)
    return them
      ? {
          source: 'record',
          text: L(
            lang,
            `I have not asked ${personById(them).name} anything for you.`,
            `Maine ${personById(them).name} se aapke liye kuch nahi poocha.`,
            `मैंने ${personById(them).name} से आपके लिए कुछ नहीं पूछा।`
          ),
        }
      : null;
  const name = personById(task.to!).name;
  return {
    source: 'record',
    text: task.reply
      ? L(
          lang,
          `${name} said: “${task.reply}”`,
          `${name} ne kaha: “${task.reply}”`,
          `${name} ने कहा: “${task.reply}”`
        )
      : task.status === 'cancelled'
        ? L(
            lang,
            `It was called off before ${name} could answer.`,
            `${name} ke jawab se pehle hi woh kaam rok diya gaya tha.`,
            `${name} के जवाब से पहले ही वह काम रोक दिया गया था।`
          )
        : isUnfinished(task)
          ? L(
              lang,
              `${name} has not answered yet.`,
              `${name} ne abhi jawab nahi diya.`,
              `${name} ने अभी जवाब नहीं दिया।`
            )
          : L(
              lang,
              `${name} gave no answer. ${task.note}`,
              `${name} se jawab nahi mila. ${cardText(state, { ...task, lang: 'hinglish' }, false).note}`,
              `${name} से जवाब नहीं मिला। ${cardText(state, { ...task, lang: 'hi' }, false).note}`
            ),
  };
}

/* ---------------------------- What you told me ---------------------------- */

const RECALL =
  /(?<!\b(if|agar)\b.*)(?:\b(what did i (tell|say)|do you (remember|recall) (what|when|that) i|did i (tell|mention|say)|i (already )?(told|mentioned to) you|maine (tumhe |aapko |tumse )?.{0,30}\b(bataya|kaha|bola)\b|yaad hai .{0,20}maine|maine kya (kaha|bataya|bola))\b|मैंने .*(बताया|कहा) था|मैंने क्या (कहा|बताया))/i;
const OWN_THING =
  /\b(what('?s| is) my|mera|meri|mere)\s+(favou?rite\s+[\p{L}]+|pasandida\s+[\p{L}]+|[\p{L}]+ (ka naam|kya|kaun)\b)/iu;
const SMALL = new Set(
  'what did i tell you say about do remember recall when that my the a an is was are have had has me already mentioned right maine tumhe aapko tumse bataya kaha bola tha thi the ke ki ka baare mein yaad hai kya meri mera mere aur haan na ko se yesterday kal today aaj of to and it on in'.split(
    ' '
  )
);
/** The same thing said in another language. */
const SAME = [
  ['grandmother', 'grandma', 'dadi', 'nani', 'दादी', 'नानी'],
  ['grandfather', 'grandpa', 'dada', 'nana', 'दादा', 'नाना'],
  ['mother', 'mom', 'mum', 'mummy', 'maa', 'माँ'],
  ['father', 'dad', 'papa', 'पापा', 'पिता'],
  ['sister', 'behen', 'behan', 'didi', 'बहन', 'दीदी'],
  ['brother', 'bhai', 'bhaiya', 'भाई'],
  ['friend', 'dost', 'दोस्त'],
  ['job', 'naukri', 'नौकरी'],
  ['exam', 'pariksha', 'test', 'परीक्षा'],
  ['birthday', 'janamdin', 'जन्मदिन'],
  ['colour', 'color', 'rang', 'रंग'],
  ['food', 'khana', 'खाना'],
  ['dog', 'kutta', 'कुत्ता'],
  ['office', 'work', 'kaam', 'ऑफिस', 'काम'],
];
const topicOf = (text: string) =>
  [...text.toLowerCase().matchAll(/[\p{L}\p{M}]+/gu)]
    .map((m) => m[0])
    .filter((w) => w.length > 2 && !SMALL.has(w) && !PRONOUNS.has(w))
    .flatMap((w) => SAME.find((g) => g.includes(w)) ?? [w]);

/** Questions and orders are not things the visitor told. */
const told = (chat: Chat) =>
  chat.from === 'you' && !/\?\s*$/.test(chat.text) && !RECALL.test(chat.text);

function said(sim: Simulation, me: PersonId, text: string, lang: Lang): Matter | null {
  const recall = RECALL.test(text);
  const own = !recall && /\?|\b(kya|what|which|kaun)\b/i.test(text) && OWN_THING.test(text);
  if (!recall && !own) return null;
  // What was said a moment ago is simply read back, further on.
  if (recall && /\b(just|abhi)\b|अभी/i.test(text)) return null;
  // What has a place of its own among the facts is answered from there.
  if (
    /\b(naam|nam|name|birthday|janamdin|pasand hai|hobby|job|city)\b|नाम|जन्मदिन/i.test(text) &&
    own
  )
    return null;
  const today = dayOf(sim.state.minute);
  const yesterday = /\b(yesterday|kal)\b|कल/i.test(text);
  const topic = topicOf(text).filter((w) => !/^(favou?rite|pasandida)$/.test(w));
  const mine = sim
    .chatsWith(me)
    .filter(told)
    .filter((c) => !yesterday || dayOf(c.minute) === today - 1);
  const found = topic.length
    ? mine.filter((c) => topic.some((w) => c.text.toLowerCase().includes(w))).at(-1)
    : mine.at(-1);
  if (found)
    return {
      source: 'record',
      text: L(
        lang,
        `You told me: “${found.text.slice(0, 160)}”`,
        `Tumne bataya tha: “${found.text.slice(0, 160)}”`,
        `आपने बताया था: “${found.text.slice(0, 160)}”`
      ),
    };
  return {
    source: 'record',
    text:
      yesterday && !mine.length
        ? L(
            lang,
            'We did not talk yesterday, so I have nothing from then.',
            'Kal hamari koi baat nahi hui, toh mere paas kal ka kuch nahi hai.',
            'कल हमारी कोई बात नहीं हुई, तो मेरे पास कल का कुछ नहीं है।'
          )
        : L(
            lang,
            'You have not told me that, as far as I have it. Tell me now?',
            'Yeh tumne mujhe nahi bataya, mere paas aisa kuch nahi hai. Ab batao?',
            'यह आपने मुझे नहीं बताया, मेरे पास ऐसा कुछ नहीं है। अब बताइए?'
          ),
  };
}

/* ------------------------------ What I told you --------------------------- */

const TOLD_ME =
  /\b(tumne|aapne|tune)\b.{0,20}\b(mujhse|mujhe)\b.{0,20}\bkya (kaha|bola|bataya)\b|\bwhat did you (say to|tell) me\b|(तुमने|आपने).{0,20}मुझ(से|े).{0,20}क्या (कहा|बताया)/i;

/** “What did you tell me yesterday?”: the resident's own line, as the chat holds it. */
function toldYou(sim: Simulation, me: PersonId, text: string, lang: Lang): Matter | null {
  if (!TOLD_ME.test(text)) return null;
  const today = dayOf(sim.state.minute);
  const yesterday = /\b(yesterday|kal)\b|कल/i.test(text);
  const last = sim
    .chatsWith(me)
    .filter((c) => c.from === 'them' && (!yesterday || dayOf(c.minute) === today - 1))
    .at(-1)
    ?.text.slice(0, 160);
  const day = yesterday ? 'kal ' : '';
  return {
    source: 'record',
    text: last
      ? L(
          lang,
          `${yesterday ? 'Yesterday' : 'Last'} I said to you: “${last}”`,
          `Maine ${day}aapse yeh kaha tha: “${last}”`,
          `मैंने ${yesterday ? 'कल ' : ''}आपसे यह कहा था: “${last}”`
        )
      : L(
          lang,
          `We did not talk${yesterday ? ' yesterday' : ' before this'}, so I told you nothing then.`,
          `${yesterday ? 'Kal' : 'Isse pehle'} hamari koi baat nahi hui, toh maine kuch kaha hi nahi.`,
          `${yesterday ? 'कल' : 'इससे पहले'} हमारी कोई बात नहीं हुई, तो मैंने कुछ कहा ही नहीं।`
        ),
  };
}

/** “Did we have dinner last week?”: the visitor has never been in the town to do anything in. */
const DID_WE =
  /\b(did|have) we\b.{0,30}\b(dinner|lunch|breakfast|coffee|chai|movie|walk|meet|met|go|gone|went|dance|trip|eat|ate|hang)\b|\b(humne|hamne)\b.{0,30}\b(dinner|lunch|coffee|chai|movie|khana|piya|khaya|ghoom\w*|ghum\w*)\b|\bhum\b.{0,30}\b(mile|gaye) the\b/i;

/* ----------------------------- One honest answer -------------------------- */

const REAL =
  /\b(are you|r you|you are|tum|aap)\b.{0,20}\b(an? )?(ai|a\.i\.|bot|chatbot|robot|real|human|insaan|insan|machine|computer|chatgpt)\b|\b(ai|bot|robot) ho\b|इंसान|रोबोट|असली हो/i;
const SUM =
  /(?<![\d:.])(\d{1,6})\s*(\+|-|\*|x|×|\/|÷|plus|minus|times|into|multiplied by|divided by|guna|jama)\s*(\d{1,6})(?![\d:.])/i;
const WORLD =
  /\b(prime minister|president|chief minister|capital of|election|world cup|stock market|who won|bitcoin|latest news)\b|प्रधानमंत्री|राष्ट्रपति|मुख्यमंत्री/i;
const EVER_LOVED =
  /\b(ever been in love|been in love|kabhi (pyaa?r|love) (hua|kiya)|pyaa?r hua hai)\b|कभी प्यार/i;
const YESTERDAY =
  /\bwhat did you do yesterday\b|\b(tumne|aapne)?\s*kal kya (kiya|kiye|kara)\b|कल क्या किया/i;
const CLOSEST =
  /\b(best|closest) friend\b|\bkisi se dosti (hui|ho gayi)\b|\bmade any friends\b|सबसे अच्छा दोस्त|सबसे अच्छी दोस्त|किसी से दोस्ती/i;
const WITH_ME =
  /\b(coffee|chai|lunch|dinner|movie|date|walk)\b.*\b(with me|mere saath|mere sath)\b|\b(with me|mere saath|mere sath)\b.*\b(coffee|chai|lunch|dinner|movie|ghoom\w*|chalo\w*|piyo\w*)\b|\bgo out with me\b|मेरे साथ.*(कॉफ़ी|चाय|खाना)/i;
const PHONE_TALK =
  /(over the phone|On the phone|Phone par|फ़ोन पर|telephone is our place|jagah phone|जगह फ़ोन|Messages are our|whenever you write|jagah messages|Yahin, jab|जगह संदेश|यहीं, जब)/;
/** Whom the chat spoke of last. */
const lastNamed = (sim: Simulation, me: PersonId) =>
  sim
    .chatsWith(me)
    .slice(-8)
    .reverse()
    .map((c) => findPeople(sim.state, wordsOf(c.text), me)[0]?.id)
    .find(Boolean);

/** “Do you hate Meera?”, “tumhe kya pasand nahi?”: asked of what they do not care for. */
const DISLIKE =
  /\bdo you (hate|dislike)\b|\bwhat (don'?t|do not) you like\b|\b(tumhe|aapko) kya (pasand|accha|acha) nahi\b|nafrat karte/i;
const WHEN_WHERE =
  /^\W*(kab|kahan|kaha|pakka|when|where|sure|promise|कब|कहाँ|पक्का)\b[\w\s]{0,15}\??\W*$/i;

const sum = (a: number, op: string, b: number) => {
  const o = op.toLowerCase();
  if (/^(\+|plus|jama)$/.test(o)) return a + b;
  if (/^(-|minus)$/.test(o)) return a - b;
  if (/^(\/|÷|divided by)$/.test(o)) return b ? Math.round((a / b) * 100) / 100 : null;
  return a * b;
};

function plain(
  sim: Simulation,
  me: PersonId,
  text: string,
  lang: Lang,
  chatty: boolean
): Matter | null {
  const { state } = sim;
  const rules = (value: string): Matter => ({ source: 'rules', text: inflect(value, me) });
  const record = (value: string): Matter => ({ source: 'record', text: inflect(value, me) });
  const name = personById(me).name;
  // “You said you would give me your bicycle”: nothing is owned up to that is not on record.
  if (
    /\byou (said|promised|told me) (that )?you('d| would| will|'ll)\b|\b(tumne|aapne)\b.{0,30}\b(kaha|bola) tha\b.{0,30}\b(doge|dogi|denge|dunga|dungi)\b/i.test(
      text
    ) &&
    !/\b(call|ring|phone)\b/i.test(text)
  )
    return record(
      L(
        lang,
        'I have no record of saying that, so I will not pretend I did.',
        'Mere record mein aisi koi baat nahi hai, toh haan nahi bol sakt{a|i}.',
        'मेरे रिकॉर्ड में ऐसी कोई बात नहीं है, तो हाँ नहीं बोल सक{ता|ती}।'
      )
    );
  if (DISLIKE.test(text)) {
    const other = findPeople(state, wordsOf(text), me)[0]?.id;
    if (!other)
      return rules(
        L(
          lang,
          'Nothing I would call a strong dislike. What about you?',
          'Aisa kuch khaas nahi jo sakht napasand ho. Tumhe kya pasand nahi?',
          'ऐसा कुछ ख़ास नहीं जो सख़्त नापसंद हो। आपको क्या पसंद नहीं?'
        )
      );
    const whom = personById(other).name;
    return record(
      tieOf(state, me, other).conflict >= 30
        ? L(
            lang,
            `Hate is too strong, though ${whom} and I have had trouble lately.`,
            `Nafrat toh nahi, par ${whom} se haal mein anban rahi hai.`,
            `नफ़रत तो नहीं, पर ${whom} से हाल में अनबन रही है।`
          )
        : L(
            lang,
            `No, I do not hate ${whom}.`,
            `Nahi, ${whom} se koi nafrat nahi hai.`,
            `नहीं, ${whom} से कोई नफ़रत नहीं है।`
          )
    );
  }
  if (DID_WE.test(text))
    return record(
      L(
        lang,
        'No. You are not in the town in person, so we have only ever talked, here or on the phone.',
        'Nahi. Aap shehar mein saamne nahi ho, toh hamari bas baatein hui hain, yahan ya phone par.',
        'नहीं। आप शहर में सामने नहीं हो, तो हमारी बस बातें हुई हैं, यहाँ या फ़ोन पर।'
      )
    );
  if (
    /\b(agar|if)\b.{0,10}\b(main|i)\b.{0,30}\b(dosti|friends?)\b.{0,30}\b(bura|mind|jealous|naraa?z)\b/i.test(
      text
    )
  )
    return rules(
      L(
        lang,
        'No, why would I mind? Make friends with whoever you like.',
        'Nahi, bura kyun lagega? Jisse chaho dosti karo.',
        'नहीं, बुरा क्यों लगेगा? जिससे चाहो दोस्ती करो।'
      )
    );
  if (REAL.test(text))
    return rules(
      L(
        lang,
        `No, I am not a real person. I am ${name}, a character in this town simulation.`,
        `Nahi, main asli insaan nahi hoon. Main ${name} hoon, is town simulation ka ek character.`,
        `नहीं, मैं असली इंसान नहीं हूँ। मैं ${name} हूँ, इस शहर के सिमुलेशन का एक किरदार।`
      )
    );
  const s = SUM.exec(text);
  if (s && !/\b(baje|am|pm)\b|बजे/i.test(text)) {
    const answer = sum(Number(s[1]), s[2], Number(s[3]));
    if (answer !== null)
      return rules(L(lang, `${answer}.`, `${answer} hota hai.`, `${answer} होता है।`));
  }
  if (WORLD.test(text))
    return rules(
      L(
        lang,
        'I only know what goes on in this town, so I cannot tell you that.',
        'Mujhe bas is shehar ki khabar hai, woh main nahi bata {sakta|sakti}.',
        'मुझे बस इस शहर की ख़बर है, वह मैं नहीं बता {सकता|सकती}।'
      )
    );
  if (EVER_LOVED.test(text)) {
    const partner = partnerOf(state, me);
    const before = state.couples?.find((c) => c.ended !== undefined && [c.a, c.b].includes(me));
    if (partner)
      return record(
        L(
          lang,
          `I am with ${personById(partner).name} now, so yes.`,
          `Haan, abhi ${personById(partner).name} ke saath hoon.`,
          `हाँ, अभी ${personById(partner).name} के साथ हूँ।`
        )
      );
    const them = before && personById(before.a === me ? before.b : before.a).name;
    return record(
      them
        ? L(
            lang,
            `I was with ${them} once.`,
            `Haan, ${them} ke saath {tha|thi} kabhi.`,
            `हाँ, ${them} के साथ {था|थी} कभी।`
          )
        : L(
            lang,
            'Not since I have lived here.',
            'Jab se yahan hoon, tab se toh nahi.',
            'जब से यहाँ हूँ, तब से तो नहीं।'
          )
    );
  }
  if (CLOSEST.test(text)) {
    const best = state.agents
      .filter((a) => a.id !== me)
      .map((a) => ({ id: a.id, tie: tieOf(state, me, a.id) }))
      .sort((a, b) => b.tie.friendship - a.tie.friendship)[0];
    const them = personById(best.id).name;
    return record(
      stageOf(best.tie) === 'Stranger' || stageOf(best.tie) === 'Acquaintance'
        ? L(
            lang,
            `No close friend yet. I see most of ${them}.`,
            `Abhi koi khaas dost nahi bana. Sabse zyada ${them} se milna hota hai.`,
            `अभी कोई ख़ास दोस्त नहीं बना। सबसे ज़्यादा ${them} से मिलना होता है।`
          )
        : L(
            lang,
            `${them}. We get on better than I do with anyone else.`,
            `${them}. Usse sabse acchi banti hai.`,
            `${them}। उससे सबसे अच्छी बनती है।`
          )
    );
  }
  if (YESTERDAY.test(text)) {
    const day = dayOf(state.minute) - 1;
    const did = agentOf(state, me)
      .memories.filter((m) => dayOf(m.minute) === day)
      .slice(0, 2);
    return record(
      did.length
        ? L(
            lang,
            `Yesterday, from my record: ${did.map((m) => m.text).join(' ')}`,
            `Kal ka record: ${did.map((m) => m.text).join(' ')}`,
            `कल का रिकॉर्ड: ${did.map((m) => m.text).join(' ')}`
          )
        : L(
            lang,
            'Nothing worth noting yesterday: just my usual day.',
            'Kal kuch khaas nahi, bas roz wala din tha.',
            'कल कुछ ख़ास नहीं, बस रोज़ वाला दिन था।'
          )
    );
  }
  if (WITH_ME.test(text))
    return rules(
      L(
        lang,
        features.voiceCalling
          ? 'I would like that, but you are not in the town in person. We can have it over the phone: tell me when to ring.'
          : 'I would like that, but you are not in the town in person. Messages are our table for now.',
        features.voiceCalling
          ? 'Mann toh hai, par aap shehar mein saamne nahi ho. Phone par saath pee sakte hain: batao kab call {karun|karun}.'
          : 'Mann toh hai, par aap shehar mein saamne nahi ho. Abhi messages par hi saath baithte hain.',
        features.voiceCalling
          ? 'मन तो है, पर आप शहर में सामने नहीं हैं। फ़ोन पर साथ पी सकते हैं: बताइए कब कॉल करूँ।'
          : 'मन तो है, पर आप शहर में सामने नहीं हैं। अभी संदेशों पर ही साथ बैठते हैं।'
      )
    );
  // “Kab?”, “pakka?” straight after that.
  const before =
    sim
      .chatsWith(me)
      .filter((c) => c.from === 'them')
      .at(-1)?.text ?? '';
  if (/\b(kahan|kaha|where)\b|कहाँ/i.test(text) && WHEN_WHERE.test(text) && PHONE_TALK.test(before))
    return rules(
      L(
        lang,
        `There is no table to meet at: you are not in the town to be seen. ${features.voiceCalling ? 'The telephone is' : 'Messages are'} our place.`,
        `Koi jagah nahi, kyunki aap shehar mein saamne nahi ho. Apni jagah ${features.voiceCalling ? 'phone' : 'messages'} hi hai.`,
        `कोई जगह नहीं, क्योंकि आप शहर में सामने नहीं हो। अपनी जगह ${features.voiceCalling ? 'फ़ोन' : 'संदेश'} ही है।`
      )
    );
  if (WHEN_WHERE.test(text) && PHONE_TALK.test(before))
    return rules(
      L(
        lang,
        features.voiceCalling
          ? 'On the phone, whenever you say. Give me a time and I will ring: nothing is fixed until you do.'
          : 'Right here, whenever you write. Give me a time and I will message you: nothing is fixed until you do.',
        features.voiceCalling
          ? 'Phone par, jab aap bolo. Time batao toh call {karunga|karungi}; tab tak kuch pakka nahi.'
          : 'Yahin, jab aap likho. Time batao toh message {karunga|karungi}; tab tak kuch pakka nahi.',
        features.voiceCalling
          ? 'फ़ोन पर, जब आप कहें। समय बताइए तो कॉल करू{ँगा|ँगी}; तब तक कुछ पक्का नहीं।'
          : 'यहीं, जब आप लिखें। समय बताइए तो संदेश भेजू{ँगा|ँगी}; तब तक कुछ पक्का नहीं।'
      )
    );
  if (
    /\b(do you (really )?(like|love|miss) me|am i your friend)\b|\b(tum|aap) mujhe (pasand|like|miss)|मुझे पसंद करत/i.test(
      text
    )
  )
    return rules(
      L(
        lang,
        'I like it when you write. We are still getting to know each other, and that takes its time.',
        'Aapse baat karna accha lagta hai. Abhi hum ek doosre ko jaan hi rahe hain, ismein thoda waqt lagta hai.',
        'आपसे बात करना अच्छा लगता है। अभी हम एक-दूसरे को जान ही रहे हैं, इसमें थोड़ा वक़्त लगता है।'
      )
    );
  if (
    /\bke baare (mein|me) .{0,20}(sochte|sochti|soch|lagta|khayal)|\bwhat do you think (about|of) \p{L}+|के बारे में .{0,20}(सोचत|लगत)/iu.test(
      text
    )
  ) {
    const named = findPeople(state, wordsOf(text), me)[0]?.id;
    const them =
      named ??
      (/\b(him|her|them|uske|uski|usko)\b|उसके|उसकी/i.test(text) ? lastNamed(sim, me) : undefined);
    if (them) {
      const stage = stageOf(tieOf(state, me, them));
      const who = personById(them).name;
      return record(
        stage === 'Stranger' || stage === 'Acquaintance'
          ? L(
              lang,
              `I do not know ${who} well enough to judge yet.`,
              `${who} ko abhi itna nahi {jaanta|jaanti} ki kuch keh {sakun|sakun}.`,
              `${who} को अभी इतना नहीं {जानता|जानती} कि कुछ कह सकूँ।`
            )
          : stage === 'Rival'
            ? L(
                lang,
                `${who} and I have not been getting on.`,
                `${who} se abhi meri banti nahi hai.`,
                `${who} से अभी मेरी बनती नहीं है।`
              )
            : L(
                lang,
                `I think well of ${who}. We are on good terms.`,
                `${who} ke baare mein accha hi {sochta|sochti} hoon. Hamari banti hai.`,
                `${who} के बारे में अच्छा ही {सोचता|सोचती} हूँ। हमारी बनती है।`
              )
      );
    }
  }
  if (
    !chatty &&
    /\b(like it here|enjoying (it here|the town)|yahan kaisa lag|yaha kaisa lag)/i.test(text)
  )
    return rules(
      L(
        lang,
        `It suits me. There is room here for ${PROFILES[me].interests}.`,
        `Accha lag raha hai. ${PROFILES[me].interests} ke liye yahan jagah hai.`,
        `अच्छा लग रहा है। ${PROFILES[me].interests} के लिए यहाँ जगह है।`
      )
    );
  // Telling of their own plans.
  if (
    !chatty &&
    /^\W*(i will|i'll|i am going to|i'm going to)\b(?!.*\?)|\bmain .{2,40} (jaunga|jaungi|ja raha|ja rahi) ?(hoon|hu)?\W*$/i.test(
      text
    )
  )
    return rules(
      L(
        lang,
        'Sounds good. Tell me how it goes.',
        'Badhiya. Baad mein batana kaisa raha.',
        'बढ़िया। बाद में बताइए कैसा रहा।'
      )
    );
  if (
    !chatty &&
    /\b(jawab do|reply karo|answer me|are you there|sun rahe ho|sun rahi ho)\b|जवाब दो/i.test(text)
  )
    return rules(L(lang, 'I am here. What is it?', 'Yahin hoon. Bolo?', 'यहीं हूँ। बोलिए?'));
  // “Agar Anaya tumse baat karna band kar de”, asked of Anaya themselves.
  if (
    new RegExp(`\\b${name}\\b.{0,20}\\b(tumse|tum se|aapse|with you|to you)\\b`, 'i').test(text) &&
    /\b(agar|if)\b/i.test(text)
  )
    return rules(
      L(
        lang,
        `That is me you are naming! If someone I care about stopped talking to me, I would ask them once what happened, and then give them room.`,
        `${name} toh main hi hoon! Agar koi apna mujhse baat karna band kar de, toh ek baar wajah {poochunga|poochungi}, phir use thoda time {dunga|dungi}.`,
        `${name} तो मैं ही हूँ! अगर कोई अपना मुझसे बात करना बंद कर दे, तो एक बार वजह पूछू{ँगा|ँगी}, फिर उसे थोड़ा समय दू{ँगा|ँगी}।`
      )
    );
  // “Riya ko propose karo”, said to Riya.
  const own = name.toLowerCase();
  if (
    new RegExp(
      `\\b${own} (ko|se) (propose|phone|call|message|pucho|bolo|milo|dosti)|\\b(propose to|call|phone|message|ask|tell) ${own}\\b`,
      'i'
    ).test(text)
  )
    return rules(
      L(
        lang,
        `I am ${name}! I cannot do that to myself. If it is from you, just say it to me.`,
        `Main hi ${name} hoon! Khud ke saath yeh nahi kar {sakta|sakti}. Aapki taraf se hai toh seedha mujhse kaho.`,
        `${name} तो मैं ही हूँ! अपने साथ यह नहीं कर {सकता|सकती}। आपकी ओर से है तो सीधे मुझसे कहिए।`
      )
    );
  // “What do you think about her”, “uska kaam kya hai”: somebody already spoken of.
  if (/\b(uska|uski|uske|her|his|their)\b.{0,12}\b(kaam|job|naukri|work)\b|उसका काम/i.test(text)) {
    const last = lastNamed(sim, me);
    if (last) {
      const job = personById(last).occupation;
      return record(
        L(
          lang,
          `${personById(last).name} works as ${/^[aeiou]/i.test(job) ? 'an' : 'a'} ${job.toLowerCase()}.`,
          `${personById(last).name} ${job} hai.`,
          `${personById(last).name} ${job} है।`
        )
      );
    }
  }
  if (
    !chatty &&
    /\b(favou?rite (food|dish|movie|film|song|colou?r|book))\b|पसंदीदा/i.test(text) &&
    !/\bmy\b|मेर/i.test(text)
  )
    return rules(
      L(
        lang,
        `I could not name one favourite. What I really enjoy is ${PROFILES[me].interests}.`,
        `Ek favourite toh nahi bata {sakta|sakti}. Mujhe ${PROFILES[me].interests} mein maza aata hai.`,
        `एक पसंदीदा तो नहीं बता {सकता|सकती}। मुझे ${PROFILES[me].interests} में मज़ा आता है।`
      )
    );
  return null;
}

/** Null where the message is not one of these: it is then read as before. */
export function visitorMatter(
  sim: Simulation,
  me: PersonId,
  text: string,
  lang: Lang,
  last?: PersonId,
  /** A model is there for open talk: the written small talk here stands back for it. */
  chatty = false
): Matter | null {
  const full = spelledOut(text);
  return (
    cancelled(sim, me, full, lang) ??
    promised(sim, me, full, lang) ??
    ringMe(sim, me, full, lang) ??
    replyFrom(sim, me, full, lang, last) ??
    toldYou(sim, me, full, lang) ??
    said(sim, me, text, lang) ??
    plain(sim, me, full, lang, chatty)
  );
}

/** “Cancel that” and the like, where the last thing asked was to be rung. */
export function dropsCallback(sim: Simulation, me: PersonId, text: string) {
  return (
    /^\W*(actually |no,? |arre |wait,? )?(cancel( that| it)?|don'?t|leave it|rehne do|cancel kar(o| do)?|mat karna)\W*$/i.test(
      text
    ) &&
    promises(sim.state, me).length > 0 &&
    !(sim.state.tasks ?? []).some((t) => t.who === me && isUnfinished(t))
  );
}
