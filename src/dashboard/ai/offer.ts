/** Asking a resident about a job offer: the model's request, its check, and the rules. */
import { personById } from '../../data/people';
import { EMOTIONS } from '../sim/choices';
import { agentOf, careerOf, promotionProgress, type CityState } from '../sim/engine';
import { jobById, type JobId, type OfferAnswer } from '../sim/jobs';
import { recall } from '../sim/memory';
import { confidant } from '../sim/social';
import type { Message } from './client';
import { persona } from './prompts';
import { tidy } from './validate';

const rupees = (n: number) => `₹${Math.round(n)}`;

/** The facts this person weighs: money, goal, and what they remember about work and money. */
export function offerNotes(state: CityState, id: JobId) {
  const job = jobById(id);
  const a = agentOf(state, job.who);
  const notes = [
    ...(job.requires
      ? [`You have completed ${promotionProgress(state, job).shifts} work shifts.`]
      : []),
    `Pay would go from ${rupees(a.income)} to ${rupees(job.pay)} a month.`,
    `Your savings are ${rupees(a.savings)}.`,
  ];
  for (const m of recall(a, state.minute, [], 32)
    .filter(
      (m) => m.category === 'career' || m.category === 'finance' || m.category === 'achievement'
    )
    .slice(0, 2))
    notes.push(`You remember: ${m.text}`);
  return notes;
}

export function offerRequest(state: CityState, id: JobId) {
  const job = jobById(id);
  const now = careerOf(state, job.who);
  const messages: Message[] = [
    {
      role: 'system',
      content: `${persona(state, job.who)}\nDecide as this person would, weighing your goal, money and memories. Accepting is not always right. Reply in English JSON only. "reason" is one first-person sentence under 18 words.`,
    },
    {
      role: 'user',
      content: [
        job.requires
          ? `${job.employer}, where you have completed ${promotionProgress(state, job).shifts} work shifts, offers to promote you to ${job.title}. ${job.about}`
          : `${job.employer} offers you the role of ${job.title}. ${job.about}`,
        `Offered: ${rupees(job.pay)} a month, ${job.hours}.`,
        `Now: ${now.title} (${now.employer}), ${rupees(now.pay)} a month.`,
        `Your goal: ${personById(job.who).goal}`,
        ...offerNotes(state, id),
        `characterId: "${job.who}". decision is "accept" or "reject".`,
      ].join('\n'),
    },
  ];
  const format = {
    type: 'object',
    properties: {
      characterId: { type: 'string', enum: [job.who] },
      decision: { type: 'string', enum: ['accept', 'reject'] },
      reason: { type: 'string', maxLength: 200 },
      emotion: { type: 'string', enum: [...EMOTIONS] },
    },
    required: ['characterId', 'decision', 'reason', 'emotion'],
    additionalProperties: false,
  };
  return { messages, format };
}

export function validateOffer(content: string, state: CityState, id: JobId): OfferAnswer | null {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(content) ?? {};
  } catch {
    return null;
  }
  const emotion = EMOTIONS.find((e) => e === v.emotion);
  const reason = tidy(v.reason, 160);
  if (v.characterId !== jobById(id).who || !emotion || !reason) return null;
  if (v.decision !== 'accept' && v.decision !== 'reject') return null;
  return {
    id,
    accept: v.decision === 'accept',
    reason,
    emotion,
    source: 'ai',
    because: offerNotes(state, id),
  };
}

/** Without the model: the same things, weighed the same way every time. */
export function ruleOffer(state: CityState, id: JobId): OfferAnswer {
  const job = jobById(id);
  const a = agentOf(state, job.who);
  const rise = (job.pay - a.income) / Math.max(a.income, 1);
  const tight =
    a.savings < a.income || a.memories.some((m) => m.text.startsWith('Money got tight'));
  const tired = job.slots.length > 1 && a.energy < 35;
  const trusted = !!confidant(state, job.who);
  const score =
    rise * 2 + job.fit + (tight && rise > 0 ? 0.3 : 0) + (trusted ? 0.1 : 0) - (tired ? 0.4 : 0);
  const accept = score > 0;
  const goal = personById(job.who).goal.replace(/\.$/, '');
  const reason = accept
    ? job.fit > 0
      ? `It moves me toward my goal to ${goal[0].toLowerCase()}${goal.slice(1)}.`
      : 'Better pay is worth it for me right now.'
    : job.fit < 0
      ? `It pulls me away from my goal to ${goal[0].toLowerCase()}${goal.slice(1)}.`
      : tired
        ? 'I am too worn out for longer days.'
        : 'The pay does not make the change worth it.';
  return {
    id,
    accept,
    reason,
    emotion: accept ? 'excited' : 'calm',
    source: 'rules',
    because: offerNotes(state, id),
  };
}
