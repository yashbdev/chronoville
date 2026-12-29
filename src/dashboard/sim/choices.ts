/**
 * The meaningful choices a resident can face, and what each answer does. The
 * engine owns every effect: a model or a rule only names one of the listed
 * actions, so it can never set money, time or anything else itself.
 */
import { personById, type PersonId } from '../../data/people';
import { noise } from './calendar';
import type { Agent } from './engine';
import type { PlaceId } from './places';

export const EMOTIONS = [
  'content',
  'excited',
  'hopeful',
  'curious',
  'calm',
  'grateful',
  'proud',
  'tired',
  'worried',
  'uncertain',
  'frustrated',
] as const;
export type Emotion = (typeof EMOTIONS)[number];

export const NEXT_ACTIONS = {
  continue_routine: { label: 'carry on with the day', place: null },
  visit_cafe: { label: 'head to Corner Coffee', place: 'cafe' },
  visit_garden: { label: 'walk to the Falls Garden', place: 'garden' },
  visit_plaza: { label: 'go to Fountain Plaza', place: 'plaza' },
  go_home: { label: 'go home for a while', place: 'home' },
} as const satisfies Record<string, { label: string; place: PlaceId | 'home' | null }>;
export type NextAction = keyof typeof NEXT_ACTIONS;

export type ActionEffect = {
  happiness?: number;
  energy?: number;
  /** Paid once, out of savings. Actions that cannot be afforded are not offered. */
  cost?: number;
  income?: number;
  employed?: boolean;
  education?: boolean;
  /** Closeness with the friend named in the situation. */
  bond?: number;
};
export type Action = { id: string; label: string; effect: ActionEffect; next: NextAction };

export type ChoiceId = 'job' | 'career' | 'education' | 'money' | 'business' | 'social' | 'goal';

type Choice = {
  id: ChoiceId;
  title: string;
  applies: (a: Agent) => boolean;
  situation: (a: Agent, friend: string) => string;
  actions: Action[];
};

const act = (id: string, label: string, effect: ActionEffect, next: NextAction): Action => ({
  id,
  label,
  effect,
  next,
});
const TRADERS: PersonId[] = ['kabir', 'dev', 'riya', 'vikram', 'aarav'];

export const CHOICES: Record<ChoiceId, Choice> = {
  job: {
    id: 'job',
    title: 'A job offer',
    applies: (a) => !a.employed,
    situation: () =>
      'A local firm offers you a part-time contract worth ₹6,000 a month. It would take time from your own plans.',
    actions: [
      act(
        'accept_offer',
        'Accept the offer',
        { employed: true, income: 6000, happiness: 4, energy: -6 },
        'visit_cafe'
      ),
      act('decline_offer', 'Turn it down', { happiness: 1 }, 'continue_routine'),
      act('ask_for_time', 'Ask for time to think', { happiness: -1 }, 'visit_garden'),
    ],
  },
  career: {
    id: 'career',
    title: 'A change at work',
    // A role taken by offer has its own salary and path.
    applies: (a) => a.employed && !a.job,
    situation: () =>
      'You are offered extra responsibility for ₹3,000 more a month, with longer and harder days.',
    actions: [
      act(
        'take_more_responsibility',
        'Take the bigger role',
        { income: 3000, energy: -9, happiness: 3 },
        'continue_routine'
      ),
      act('keep_current_role', 'Keep the role as it is', { happiness: 2, energy: 2 }, 'visit_cafe'),
      act('ask_for_support', 'Ask for help before deciding', { happiness: 1 }, 'visit_plaza'),
    ],
  },
  education: {
    id: 'education',
    title: 'An evening course',
    applies: () => true,
    situation: () =>
      'The university opens an evening course related to your goal. The fee is ₹2,000.',
    actions: [
      act(
        'enrol',
        'Enrol in the course',
        { cost: 2000, education: true, happiness: 4, energy: -6 },
        'continue_routine'
      ),
      act(
        'attend_free_talk',
        'Go to the free talk only',
        { happiness: 2, energy: -2 },
        'visit_plaza'
      ),
      act('skip_course', 'Skip it for now', { energy: 2 }, 'continue_routine'),
    ],
  },
  money: {
    id: 'money',
    title: 'Some spare money',
    applies: (a) => a.savings > 1500,
    situation: (_, friend) =>
      `You have a little room in this month's budget, and ${friend} has been short lately.`,
    actions: [
      act('keep_saving', 'Keep saving', { happiness: 1 }, 'continue_routine'),
      act('treat_yourself', 'Treat yourself (₹900)', { cost: 900, happiness: 5 }, 'visit_cafe'),
      act(
        'help_friend',
        'Help the friend (₹1,000)',
        { cost: 1000, happiness: 3, bond: 8 },
        'visit_cafe'
      ),
    ],
  },
  business: {
    id: 'business',
    title: 'A stall at the square',
    applies: (a) => TRADERS.includes(a.id),
    situation: () =>
      'A stall at Fountain Plaza is free this month. Setting up costs ₹3,000 and could bring ₹2,500 a month.',
    actions: [
      act(
        'open_stall',
        'Open the stall',
        { cost: 3000, income: 2500, energy: -8, happiness: 5 },
        'visit_plaza'
      ),
      act('study_the_square', 'Watch the square first', { happiness: 1 }, 'visit_plaza'),
      act('pass', 'Pass on it', { energy: 2 }, 'continue_routine'),
    ],
  },
  social: {
    id: 'social',
    title: 'An invitation',
    applies: () => true,
    situation: (_, friend) => `${friend} asks whether you have time to meet up today.`,
    actions: [
      act('meet_up', 'Meet up', { happiness: 5, energy: -3, bond: 6 }, 'visit_cafe'),
      act(
        'walk_together',
        'Suggest a short walk',
        { happiness: 3, energy: -1, bond: 4 },
        'visit_garden'
      ),
      act('say_another_day', 'Say another day', { energy: 3, bond: -2 }, 'go_home'),
    ],
  },
  goal: {
    id: 'goal',
    title: 'A free hour',
    applies: () => true,
    situation: (a) => `You have an unexpected free hour. Your goal is: ${personById(a.id).goal}`,
    actions: [
      act('work_on_goal', 'Work on your goal', { happiness: 4, energy: -6 }, 'continue_routine'),
      act('rest', 'Rest', { energy: 10, happiness: 1 }, 'go_home'),
      act('get_fresh_air', 'Get some fresh air', { energy: 3, happiness: 2 }, 'visit_garden'),
    ],
  },
};
export const CHOICE_IDS = Object.keys(CHOICES) as ChoiceId[];

/** The friend a situation speaks of: the same one all day, so replays agree. */
export function friendFor(seed: number, day: number, id: PersonId): PersonId {
  const list = personById(id).relationships;
  return list[Math.floor(noise(seed, day, id.charCodeAt(0), id.length, 91) * list.length)][0];
}

/** Actions open to this person right now. */
export const allowedActions = (a: Agent, choice: ChoiceId) =>
  CHOICES[choice].actions.filter((x) => (x.effect.cost ?? 0) <= a.savings);

/** Awake, and not on the way somewhere. */
export const canDecide = (a: Agent) => a.kind !== 'sleep' && !a.path && !a.detour && !a.talk;

export const decidedOn = (a: Agent, day: number) =>
  (a.decisions ?? []).some((d) => Math.floor(d.minute / 1440) + 1 === day);
