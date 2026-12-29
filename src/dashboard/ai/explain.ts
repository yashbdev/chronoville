/** Asking the local model to say an explanation more plainly, and checking every sentence of it. */
import { faithful } from '../sim/paper';
import type { Statement } from '../sim/explain';
import type { CityEvent } from '../sim/engine';
import type { Explained } from '../sim/simulation';
import type { Message } from './client';
import { tidy } from './validate';

export const EXPLAIN_AT_ONCE = 3;
type Words = Explained['words'];

/** Which statement a sentence belongs to: its sources, or its place when it rests on none. */
export const sourceOf = (s: Statement, i: number) => s.refs[0] ?? `S${i + 1}`;
export type Asked = { statement: Statement; source: string };

export function explainRequest(items: ReadonlyArray<Asked>) {
  const messages: Message[] = [
    {
      role: 'system',
      content:
        'You make bookkeeping notes easier to read for a visitor of a small town. Rewrite each note in your own words as one or two short, plain sentences, and never hand one back unchanged. Use only what that note says. Copy every name, timeline letter, amount, percentage, day and time exactly, and keep them in the same order. Never leave out who or which timeline a figure belongs to. Add no reasons, guesses, feelings or advice. Return each note with its own source code exactly as given. For example, "Timeline D: 5% of ₹1,200 is ₹60.00: ₹60 was taken." may become "In Timeline D, 5% of ₹1,200 comes to ₹60.00, and ₹60 was held back." Reply in English JSON only.',
    },
    {
      role: 'user',
      content: items.map((x) => `[${x.source}] ${x.statement.text}`).join('\n'),
    },
  ];
  const format = {
    type: 'object',
    properties: {
      notes: {
        type: 'array',
        minItems: items.length,
        maxItems: items.length,
        items: {
          type: 'object',
          properties: {
            source: { type: 'string', enum: items.map((x) => x.source) },
            text: { type: 'string', maxLength: 420 },
          },
          required: ['source', 'text'],
          additionalProperties: false,
        },
      },
    },
    required: ['notes'],
    additionalProperties: false,
  };
  return { messages, format };
}

/**
 * Keeps the sentences that say exactly what their note says and name its source. The first and last
 * figure must still be there, so that no result is quietly left out.
 */
export function validateExplain(
  content: string,
  items: ReadonlyArray<Asked>,
  names: ReadonlyArray<string> = []
): Words {
  let notes: unknown;
  try {
    notes = (JSON.parse(content) as { notes?: unknown } | null)?.notes;
  } catch {
    return [];
  }
  if (!Array.isArray(notes)) return [];
  const words: Words = [];
  const used = new Set<string>();
  for (const note of notes as ({ source?: unknown; text?: unknown } | null)[]) {
    const item = items.find((x) => x.source === note?.source);
    const text = tidy(note?.text, 420);
    if (!item || used.has(item.source) || !text) continue;
    const of = item.statement.text;
    const story = { source: { text: of } as CityEvent };
    if (text === tidy(of, 420) || !faithful(text, story, { names, complete: true })) continue;
    used.add(item.source);
    words.push({ ref: item.source, of, text });
  }
  return words;
}
