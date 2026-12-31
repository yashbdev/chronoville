/** Nothing the model says is used until it has passed through here. */
import type { PersonId } from '../../data/people';
import { EMOTIONS, NEXT_ACTIONS, type Action, type ChoiceId } from '../sim/choices';
import type { Answer } from '../sim/engine';

function parse(content: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(content);
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Plain English, ending at a sentence or a word: small models drift and get cut off. */
export function tidy(value: unknown, max: number) {
  if (typeof value !== 'string') return '';
  const text = value
    .replace(/[^\x20-\x7E\u00C0-\u00FF\p{Script=Devanagari}₹’‘“”–—…]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= max && /[.!?…"”।]$/.test(text)) return text;
  const head = text.slice(0, max);
  const sentence = head.match(/^.*[.!?](?=\s|$)/)?.[0];
  if (sentence) return sentence;
  if (text.length <= max) return text && `${text}.`;
  return `${head.slice(0, head.lastIndexOf(' '))}…`;
}

export function validateDecision(
  content: string,
  id: PersonId,
  choice: ChoiceId,
  open: Action[]
): Answer | null {
  const v = parse(content);
  if (!v || v.characterId !== id) return null;
  const action = open.find((x) => x.id === v.decision);
  const emotion = EMOTIONS.find((e) => e === v.emotion);
  const next = v.nextAction;
  const reason = tidy(v.reason, 160);
  if (!action || !emotion || !reason) return null;
  if (typeof next !== 'string' || !Object.hasOwn(NEXT_ACTIONS, next)) return null;
  return {
    who: id,
    choice,
    action: action.id,
    next: next as Answer['next'],
    emotion,
    reason,
    source: 'ai',
  };
}

export function validateReply(content: string) {
  return tidy(parse(content)?.reply, 280) || null;
}
