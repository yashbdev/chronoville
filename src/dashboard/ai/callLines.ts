/**
 * What a resident says first on the telephone, in the language the visitor last wrote to them in.
 * Written lines: a call starts at once, with or without a language model.
 */
import { personById } from '../../data/people';
import type { Lang } from '../sim/actions';
import type { Call, CallReason } from '../sim/calls';
import type { PersonId } from '../../data/people';
import { features } from '../features';

const LINES: Record<
  Exclude<CallReason, 'order' | 'check-in' | 'invite' | 'partner'>,
  Record<Lang, string>
> = {
  promised: {
    en: 'Hi, it’s {name}. You asked me to call.',
    hinglish: 'Hi, {name} this side. Aapne call karne ko kaha tha.',
    hi: 'नमस्ते, मैं {name}। आपने फ़ोन करने को कहा था।',
  },
  report: {
    en: 'Hi, it’s {name}. I’m ringing about what you asked me to do.',
    hinglish: 'Hi, {name} bol rahe hain. Aapne jo kaam diya tha, usi ke baare mein call kiya.',
    hi: 'नमस्ते, मैं {name}। आपने जो काम दिया था, उसी के बारे में फ़ोन किया।',
  },
  news: {
    en: 'Hi, it’s {name}. Something happened, and I wanted to tell you.',
    hinglish: 'Hi, {name} this side. Kuch hua hai, socha aapko bata doon.',
    hi: 'नमस्ते, मैं {name}। कुछ हुआ है, सोचा आपको बता दूँ।',
  },
  lonely: {
    en: 'Hi… it’s {name}. It has been a low day. Can we talk for a bit?',
    hinglish: 'Hi… {name} hoon. Aaj mann thoda udaas hai. Thodi der baat karein?',
    hi: 'नमस्ते… मैं {name}। आज मन थोड़ा उदास है। थोड़ी देर बात करें?',
  },
  hello: {
    en: 'Hi, it’s {name}! Just ringing to say hello. How are you?',
    hinglish: 'Hi, {name} this side! Bas hello bolne ke liye call kiya. Kaise ho?',
    hi: 'नमस्ते, मैं {name}! बस हालचाल पूछने के लिए फ़ोन किया। कैसे हैं?',
  },
  visitor: {
    en: 'Hello, {name} here.',
    hinglish: 'Hello, {name} bol rahe hain. Boliye?',
    hi: 'हैलो, मैं {name}। बोलिए?',
  },
};

/** The same reasons to get in touch, written instead of spoken, while calls are not offered. */
const MESSAGES: Record<keyof typeof LINES, Record<Lang, string>> = {
  promised: {
    en: 'Hi, it’s {name}. You asked me to get in touch, so here I am.',
    hinglish: 'Hi, {name} this side. Aapne kaha tha, isliye message kiya.',
    hi: 'नमस्ते, मैं {name}। आपने कहा था, इसलिए संदेश भेजा।',
  },
  report: {
    en: 'Hi, it’s {name}. I have news about what you asked me to do.',
    hinglish: 'Hi, {name} this side. Aapne jo kaam diya tha, uski khabar hai.',
    hi: 'नमस्ते, मैं {name}। आपने जो काम दिया था, उसकी ख़बर है।',
  },
  news: {
    en: 'Hi, it’s {name}. Something happened, and I wanted to tell you.',
    hinglish: 'Hi, {name} this side. Kuch hua hai, socha aapko bata doon.',
    hi: 'नमस्ते, मैं {name}। कुछ हुआ है, सोचा आपको बता दूँ।',
  },
  lonely: {
    en: 'Hi… it’s {name}. It has been a low day. Can we talk for a bit?',
    hinglish: 'Hi… {name} hoon. Aaj mann thoda udaas hai. Thodi der baat karein?',
    hi: 'नमस्ते… मैं {name}। आज मन थोड़ा उदास है। थोड़ी देर बात करें?',
  },
  hello: {
    en: 'Hi, it’s {name}! Just saying hello. How are you?',
    hinglish: 'Hi, {name} this side! Bas hello bolna tha. Kaise ho?',
    hi: 'नमस्ते, मैं {name}! बस हालचाल पूछना था। कैसे हैं?',
  },
  visitor: {
    en: 'Hello, {name} here.',
    hinglish: 'Hello, {name} this side.',
    hi: 'हैलो, मैं {name}।',
  },
};

export function openingLine(call: Call, who: PersonId, lang: Lang) {
  const all = features.voiceCalling ? LINES : MESSAGES;
  const lines = all[call.reason as keyof typeof LINES] ?? all.visitor;
  const reminder = call.reason === 'promised' && /^A reminder: (.+)$/.exec(call.gist)?.[1];
  const also = reminder
    ? { en: ' A reminder: “', hinglish: ' Yaad dilana tha: “', hi: ' याद दिलाना था: “' }[lang] +
      `${reminder}”`
    : '';
  return lines[lang].replace('{name}', personById(who).name) + also;
}
