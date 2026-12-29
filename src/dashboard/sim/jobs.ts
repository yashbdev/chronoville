/** Roles Northstar Labs can offer. An offer is fixed data; only the answer varies. */
import type { PersonId } from '../../data/people';
import type { Emotion } from './choices';

export type JobId = 'research' | 'comms' | 'design' | 'senior';
export type Job = {
  id: JobId;
  who: PersonId;
  title: string;
  employer: string;
  /** Monthly, in rupees. Replaces the current pay. */
  pay: number;
  /** Routine blocks spent at work: 1 is the morning, 3 the afternoon. Weekdays only. */
  slots: number[];
  hours: string;
  doing: string;
  /** Whether it serves the resident's goal: 1 yes, -1 pulls away from it, 0 neither. */
  fit: 1 | 0 | -1;
  about: string;
  /** Set on a promotion: the role it follows, and the shifts that must be completed in it. */
  requires?: { job: JobId; shifts: number };
};

/** Minutes at the workplace for a day's shift to count as completed. */
export const SHIFT_MINUTES = 120;
/** The research role and the promotion that follows it. */
export const PROMOTION: JobId = 'senior';

const FULL = '09:00 AM – 06:30 PM weekdays, lunch at 12:30';

export const JOBS: Job[] = [
  {
    id: 'research',
    who: 'anaya',
    title: 'Junior Research Associate',
    employer: 'Northstar Labs',
    pay: 28_000,
    slots: [1],
    hours: '09:00 AM – 12:30 PM weekdays',
    doing: 'Running experiments at Northstar Labs',
    fit: 1,
    about: 'Paid lab work in the mornings; afternoons stay free for study.',
  },
  {
    id: 'comms',
    who: 'tara',
    title: 'Communications Lead',
    employer: 'Northstar Labs',
    pay: 68_000,
    slots: [1, 3],
    hours: FULL,
    doing: 'Writing Northstar’s announcements',
    fit: -1,
    about: 'Speaking for the company instead of reporting on the city.',
  },
  {
    id: 'design',
    who: 'arjun',
    title: 'Workplace Design Lead',
    employer: 'Northstar Labs',
    pay: 92_000,
    slots: [1, 3],
    hours: FULL,
    doing: 'Planning Northstar’s new workspaces',
    fit: 0,
    about: 'Leading the design of the company’s offices.',
  },
  {
    id: 'senior',
    who: 'anaya',
    title: 'Senior Research Associate',
    employer: 'Northstar Labs',
    pay: 36_000,
    slots: [1],
    hours: '09:00 AM – 12:30 PM weekdays',
    doing: 'Leading experiments at Northstar Labs',
    fit: 1,
    about: 'Leading your own experiments, with more responsibility in the same hours.',
    requires: { job: 'research', shifts: 10 },
  },
];
export const jobById = (id: JobId) => JOBS.find((j) => j.id === id)!;

export type OfferAnswer = {
  id: JobId;
  accept: boolean;
  reason: string;
  emotion: Emotion;
  source: 'ai' | 'rules';
  because?: string[];
};
export type OfferRecord = OfferAnswer & { minute: number };
