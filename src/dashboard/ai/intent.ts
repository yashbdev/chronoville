/**
 * When the written reading finds no request but the message may still hold one, the model is asked
 * what it means, in a fixed shape. It can only choose from the city's own actions, residents and
 * places, and what it chooses is checked before anything is done.
 */
import { personById, type PersonId } from '../../data/people';
import { ACTIONS, type ActionId, type Subject } from '../sim/actions';
import type { CityState } from '../sim/engine';
import { placeName } from '../sim/growth';
import { PLACES, type PlaceId } from '../sim/places';
import type { Message } from './client';
import { findPeople, subjectOf, wordsOf, PRONOUNS, type Parsed } from './command';

const MEANING: Record<ActionId | 'chat' | 'unclear' | 'job' | 'cancel', string> = {
  chat: 'ordinary talk, a question to you, a joke or a feeling; nothing to do',
  unclear: 'you are asked to do something, but it could mean more than one thing',
  cancel: 'stop what you are doing',
  go: 'walk to a place',
  home: 'go to your own home',
  visit: 'go to a person',
  talk: 'have a conversation with a person',
  ask: 'put a question to a person',
  tell: 'take a person a message',
  invite: 'invite a person for coffee or lunch',
  propose: 'make a romantic proposal or confess love to a person',
  breakup: 'end a romantic relationship',
  reconcile: 'apologise and make up with a person',
  befriend: 'try to become friends with a person',
  pitch: 'propose a business idea to a person',
  job: 'offer a person work or ask them to join a job',
};
const INTENTS = Object.keys(MEANING) as (keyof typeof MEANING)[];

/** Whether it is worth asking: someone or somewhere is named and it reads like a request. */
export const readsLikeRequest = (text: string) =>
  /\b(karo|kar do|kardo|kar lo|karna|karke|do|dedo|dena|jao|jaana|aao|lo|lena)\b|^(please|pls|can you|could you|will you|would you)\b|(करो|कर दो|जाओ|दो)\s*[।.!]?$/i.test(
    text.trim()
  );

export function intentRequest(state: CityState, speaker: PersonId, text: string) {
  const people = state.agents.filter((a) => a.id !== speaker).map((a) => a.id);
  const messages: Message[] = [
    {
      role: 'system',
      content: `A visitor writes to ${personById(speaker).name}, a resident of a small town, in English, Hindi or Hinglish, with spelling mistakes. Say what it asks ${personById(speaker).name} to do. Reply in JSON.\nIntents:\n${INTENTS.map((i) => `${i}: ${MEANING[i]}`).join('\n')}\n"to" is a resident id only if the message names them, else "none". "place" is a place id only for "go", else "none".\nResidents: ${people.map((id) => `${id} (${personById(id).name})`).join(', ')}.\nPlaces: ${PLACES.map((p) => `${p.id} (${placeName(state, p.id)})`).join(', ')}.`,
    },
    { role: 'user', content: text },
  ];
  const format = {
    type: 'object',
    properties: {
      intent: { type: 'string', enum: INTENTS },
      to: { type: 'string', enum: [...people, 'none'] },
      place: { type: 'string', enum: [...PLACES.map((p) => p.id), 'none'] },
    },
    required: ['intent', 'to', 'place'],
    additionalProperties: false,
  };
  return { messages, format };
}

/** The request it names, if every part of it holds up. Null means: just talk. */
export function validateIntent(
  content: string,
  state: CityState,
  speaker: PersonId,
  text: string,
  last?: PersonId
): Parsed | null {
  let v: { intent?: unknown; to?: unknown; place?: unknown };
  try {
    v = JSON.parse(content) ?? {};
  } catch {
    return null;
  }
  const intent = INTENTS.find((i) => i === v.intent);
  if (!intent || intent === 'chat') return null;
  if (intent === 'cancel') return { kind: 'cancel' };
  const words = wordsOf(text);
  const named = findPeople(state, words, speaker);
  // Nobody is acted upon unless the visitor named them, or plainly meant the one last spoken of.
  const to =
    named.find((p) => p.id === v.to)?.id ??
    (named.length === 1 ? named[0].id : undefined) ??
    (words.some((w) => PRONOUNS.has(w.latin)) ? last : undefined);
  if (intent === 'unclear') return { kind: 'clarify', about: 'what', to };
  if (intent === 'home') return { kind: 'task', action: 'home', words: '', subject: 'general' };
  if (intent === 'go') {
    const place = PLACES.find((p) => p.id === v.place)?.id as PlaceId | undefined;
    return place ? { kind: 'task', action: 'go', place, words: '', subject: 'general' } : null;
  }
  const action: ActionId = intent === 'job' ? 'ask' : intent;
  if (!ACTIONS[action]) return null;
  if (!to) return { kind: 'clarify', about: 'who', action };
  const said = ['ask', 'tell', 'pitch'].includes(action) ? text.slice(0, 200) : '';
  let subject: Subject = subjectOf(text);
  if (intent === 'job') subject = 'job';
  else if (action === 'propose' || action === 'breakup') subject = 'romance';
  else if (action === 'pitch') subject = 'business';
  else if (action === 'invite') subject = subject === 'lunch' ? 'lunch' : 'coffee';
  else if (action !== 'ask' && action !== 'tell') subject = 'general';
  return { kind: 'task', action, to, words: said, subject };
}
