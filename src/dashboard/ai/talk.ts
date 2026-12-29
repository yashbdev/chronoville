/**
 * One request writes a whole short conversation. It is given only what both
 * people could know, plus the one thing the person starting it chooses to share.
 */
import { NEWCOMERS, RESIDENTS, numberOf, personById, type PersonId } from '../../data/people';
import { noise } from '../sim/calendar';
import { agentOf, occupationOf, type CityState } from '../sim/engine';
import { placeName } from '../sim/growth';
import { TOPIC_LABEL, stageOf, tieOf, type Opening, type Talk } from '../sim/social';
import type { Message } from './client';
import { tidy } from './validate';

const name = (id: PersonId) => personById(id).name;
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);

/** What the first speaker brings up: coarse, and theirs to tell. */
export function shared(state: CityState, { a, b, topic }: Opening) {
  const me = agentOf(state, a);
  const r = personById(a);
  switch (topic) {
    case 'money':
      return me.savings < r.income
        ? 'money feels tight at the moment'
        : 'they are trying to be careful with money';
    case 'career':
      return me.employed
        ? `they are thinking about their work as ${lower(occupationOf(me))}`
        : 'they are looking for work';
    case 'goals':
      return `their goal: ${lower(r.goal)}`;
    case 'city':
      return `the news: ${me.memories.find((m) => m.category === 'city')?.text ?? 'the city is changing'}`;
    case 'lunch':
      return 'they are taking a lunch break';
    case 'friendship':
      return `the last thing they did together: ${tieOf(state, a, b).shared[0]?.text ?? 'caught up'}`;
  }
}

/** Claims that something happened, which nothing in the request supports. */
const CLAIMS =
  /\b(landed|hired|promoted|raise|(got|accepted|started) (a|the|my) (new )?(job|role|offer|position)|bought|sold|lent|borrowed|remember (when|our|that)|yesterday|last (week|month|night|time)|you (always|never)|again)\b/i;

const TONE = {
  positive: 'warm and supportive',
  neutral: 'ordinary and polite',
  negative: 'tense: they disagree',
};

export function talkRequest(state: CityState, opening: Opening) {
  const { a, b, topic, tone } = opening;
  const tie = tieOf(state, a, b);
  const person = (id: PersonId) => {
    const r = personById(id);
    return `${r.name} (id "${id}"): ${occupationOf(agentOf(state, id))}, ${lower(r.personality)}.`;
  };
  const messages: Message[] = [
    {
      role: 'system',
      content:
        'You write short, natural small talk between two residents of the town of Chronoville. Reply in English JSON only. Each message is one sentence under 15 words. The only places to mention are Corner Coffee, Green Basket, Fountain Plaza and the Falls Garden. Never use numbers or amounts. Talk about feelings, opinions and plans only. Never say that something has already happened: no new job, meeting, purchase, gift or shared memory, unless it is listed below.',
    },
    {
      role: 'user',
      content: [
        person(a),
        person(b),
        `They are ${stageOf(tie) === 'Stranger' ? 'strangers' : `${stageOf(tie).toLowerCase()}s`} at ${placeName(state, agentOf(state, a).place)}.`,
        `${name(a)} starts, about ${TOPIC_LABEL[topic].toLowerCase()}. ${name(a)} wants to share that ${shared(state, opening)}.`,
        `Mood of the conversation: ${TONE[tone]}.`,
        'Write 2 to 4 messages.',
      ].join('\n'),
    },
  ];
  const ids = { type: 'string', enum: [a, b] };
  const format = {
    type: 'object',
    properties: {
      participants: { type: 'array', items: ids, minItems: 2, maxItems: 2 },
      topic: { type: 'string', enum: [topic] },
      messages: {
        type: 'array',
        minItems: 2,
        maxItems: 4,
        items: {
          type: 'object',
          properties: { speaker: ids, text: { type: 'string', maxLength: 140 } },
          required: ['speaker', 'text'],
          additionalProperties: false,
        },
      },
      sentiment: { type: 'string', enum: [tone] },
    },
    required: ['participants', 'topic', 'messages', 'sentiment'],
    additionalProperties: false,
  };
  return { messages, format };
}

/** The lines, if the answer is exactly what was asked for and claims nothing new. */
export function validateTalk(
  content: string,
  state: CityState,
  opening: Opening
): Talk['lines'] | null {
  let v: { participants?: unknown; topic?: unknown; messages?: unknown; sentiment?: unknown };
  try {
    v = JSON.parse(content) ?? {};
  } catch {
    return null;
  }
  const { a, b, topic, tone } = opening;
  const { participants: p, messages } = v;
  if (!Array.isArray(p) || p.length !== 2 || !p.includes(a) || !p.includes(b)) return null;
  if (v.topic !== topic || v.sentiment !== tone) return null;
  if (!Array.isArray(messages) || messages.length < 2 || messages.length > 4) return null;
  // Someone else may be named only if they were part of what was given.
  const given = shared(state, opening);
  const strangers = [...RESIDENTS, ...NEWCOMERS].filter(
    (r) => r.id !== a && r.id !== b && !given.includes(r.name)
  );
  const lines: Talk['lines'] = [];
  for (const m of messages as { speaker?: unknown; text?: unknown }[]) {
    const who = m?.speaker === a ? a : m?.speaker === b ? b : null;
    const text = tidy(m?.text, 140);
    if (!who || !text || /[0-9₹]|rupee|lakh|crore/i.test(text) || CLAIMS.test(text)) return null;
    if (strangers.some((r) => new RegExp(`\\b${r.name}\\b`, 'i').test(text))) return null;
    if (lines.some((l) => l.text === text)) return null;
    lines.push({ who, text });
  }
  if (lines[0].who !== a || !lines.some((l) => l.who === b)) return null;
  return lines;
}

type Lines = readonly [string, ...string[]];
const FIRST: Record<Opening['topic'], Lines> = {
  career: [
    'I have been thinking about where my work is going.',
    'Some days I wonder what I want from my work.',
    'I would like my work to count for something.',
  ],
  money: [
    'Money has been on my mind lately.',
    'I am trying to be sensible with money.',
    'I keep counting what I can put aside.',
  ],
  goals: [
    'I want to make real progress on my goal.',
    'My plan feels closer than it used to.',
    'I keep coming back to the same goal.',
  ],
  lunch: [
    'It is good to stop for lunch.',
    'I needed this break.',
    'Lunch tastes better in company.',
  ],
  friendship: [
    'It has been good spending time together.',
    'I am glad we make time for this.',
    'I like that we can simply talk.',
  ],
  city: [
    'Have you seen what is changing in the city?',
    'This city does not stand still.',
    'I am curious what this place will become.',
  ],
};
const REPLY: Record<Opening['tone'], Lines> = {
  positive: [
    'I am glad you told me. Let us keep talking about it.',
    'I feel much the same way.',
    'That sounds right to me. I am with you.',
  ],
  neutral: [
    'I see. Let us see how it goes.',
    'That is one way to look at it.',
    'Perhaps. I have not made up my mind.',
  ],
  negative: [
    'I do not agree with how you are looking at it.',
    'We see that very differently.',
    'I wish you would think about the other side of it.',
  ],
};
const LAST: Record<Opening['tone'], Lines> = {
  positive: ['Thank you. That helps.', 'It is good to hear that.', 'Then we are two.'],
  neutral: ['Sure.', 'Fair enough.', 'We will see.'],
  negative: [
    'Then let us leave it there.',
    'I had hoped you would understand.',
    'We do not have to agree.',
  ],
};

/** Plain lines for when the model is not asked. The moment and the speaker pick among them. */
export function ruleLines({ a, b, topic, tone }: Opening, state?: CityState): Talk['lines'] {
  const pick = (from: Lines, salt: number) =>
    from[state ? Math.floor(noise(state.seed, state.minute, numberOf(a), salt) * from.length) : 0];
  return [
    { who: a, text: pick(FIRST[topic], 61) },
    { who: b, text: pick(REPLY[tone], 67) },
    { who: a, text: pick(LAST[tone], 71) },
  ];
}
