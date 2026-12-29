/** Asking the local model to word a newspaper's stories, and checking what comes back. */
import { faithful, type Story, type Wording } from '../sim/paper';
import type { Message } from './client';
import { tidy } from './validate';

/** Stories per request: a longer answer would be cut off by the local proxy. */
export const AT_ONCE = 2;

/** The model sees the recorded events and nothing else. */
export function paperRequest(stories: ReadonlyArray<Story>) {
  const messages: Message[] = [
    {
      role: 'system',
      content:
        'You are the sub-editor of a small town newspaper. Rewrite each item in your own words as one or two lively, plain sentences in the past tense: use different verbs and a different sentence structure, and never hand an item back unchanged. Use only what the item says. Copy every name, amount, percentage, day and time exactly, and keep them in the same order. Add no reasons, feelings, quotes or forecasts. For example, "Mill Street Bakery cut prices by 5%: bread from ₹40 to ₹38. First sold Day 3, 08:00 AM." may become "Mill Street Bakery brought its prices down by 5%, taking bread from ₹40 to ₹38. Customers paid the new price from Day 3, 08:00 AM." And "Work began on Harbour Baths, a swimming pool. It opens Day 9, 10:00 AM." may become "Builders have started on Harbour Baths, a swimming pool due to open its doors on Day 9, 10:00 AM." Reply in English JSON only.',
    },
    {
      role: 'user',
      content: stories.map((s, i) => `${i + 1}. ${s.source.text}`).join('\n'),
    },
  ];
  const format = {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        minItems: stories.length,
        maxItems: stories.length,
        items: {
          type: 'object',
          properties: {
            number: { type: 'integer', minimum: 1, maximum: stories.length },
            text: { type: 'string', maxLength: 320 },
          },
          required: ['number', 'text'],
          additionalProperties: false,
        },
      },
    },
    required: ['items'],
    additionalProperties: false,
  };
  return { messages, format };
}

/** Keeps the stories whose wording says exactly what their events say. The rest stay as recorded. */
export function validatePaper(content: string, stories: ReadonlyArray<Story>): Wording[] {
  let items: unknown;
  try {
    items = (JSON.parse(content) as { items?: unknown } | null)?.items;
  } catch {
    return [];
  }
  if (!Array.isArray(items)) return [];
  const words = new Map<Story, Wording>();
  for (const item of items as ({ number?: unknown; text?: unknown } | null)[]) {
    const story = stories[Number(item?.number) - 1];
    const text = tidy(item?.text, 320);
    if (!story || words.has(story) || !text || !faithful(text, story)) continue;
    // An item handed back as it came has not been reworded.
    if (text === tidy(story.source.text, 320)) continue;
    words.set(story, { minute: story.source.minute, of: story.source.text, text });
  }
  return [...words.values()];
}
