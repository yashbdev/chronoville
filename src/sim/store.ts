/** Landing-page demo state, shared so a decision made in one section shows up in the later ones. */
import { createContext, useContext } from 'react';
import type { DecisionId } from '../data/decisions';
import { DECISION_DAY } from './engine';

export type Branch = 'A' | 'B';

export type SimState = {
  /** Decision applied in "Shape Their World" (null until applied). */
  applied: DecisionId | null;
  timelineA: DecisionId;
  /** Null until an alternate timeline is created. */
  timelineB: DecisionId | null;
  /** The alternate made in Time Travel, which "Reset Comparison" goes back to. */
  alternate: DecisionId | null;
  branch: Branch;
  days: Record<Branch, number>;
};

export const INITIAL: SimState = {
  applied: null,
  timelineA: 'company',
  timelineB: null,
  alternate: null,
  branch: 'A',
  days: { A: 1, B: DECISION_DAY },
};

export const otherThan = (d: DecisionId): DecisionId =>
  d === 'university' ? 'company' : 'university';

export function createActions(set: (fn: (s: SimState) => SimState) => void) {
  return {
    apply: (d: DecisionId) =>
      set((s) => ({
        ...s,
        applied: d,
        timelineA: d,
        timelineB: s.timelineB === d ? null : s.timelineB,
        alternate: s.alternate === d ? null : s.alternate,
        branch: 'A',
      })),
    resetExperiment: () =>
      set((s) => {
        // Timeline A falls back to the default, so an identical alternate has to go.
        const timelineB = s.timelineB === 'company' ? null : s.timelineB;
        const alternate = s.alternate === 'company' ? null : s.alternate;
        const branch = timelineB ? s.branch : 'A';
        return { ...s, applied: null, timelineA: 'company', timelineB, alternate, branch };
      }),
    setDay: (day: number) => set((s) => ({ ...s, days: { ...s.days, [s.branch]: day } })),
    setBranch: (branch: Branch) =>
      set((s) => ({ ...s, branch: branch === 'B' && !s.timelineB ? 'A' : branch })),
    createAlternate: (d: DecisionId) =>
      set((s) => ({
        ...s,
        timelineB: d,
        alternate: d,
        branch: 'B',
        days: { ...s.days, B: DECISION_DAY },
      })),
    setTimeline: (which: Branch, d: DecisionId) =>
      set((s) => {
        const a = which === 'A' ? d : s.timelineA;
        const b = which === 'B' ? d : (s.timelineB ?? otherThan(s.timelineA));
        // Both sides must differ: if they collide, the untouched side takes the old value.
        if (a === b) {
          const old = which === 'A' ? s.timelineA : (s.timelineB ?? otherThan(s.timelineA));
          return which === 'A'
            ? { ...s, timelineA: a, timelineB: old }
            : { ...s, timelineA: old, timelineB: b };
        }
        return { ...s, timelineA: a, timelineB: b };
      }),
    swapTimelines: () =>
      set((s) => ({
        ...s,
        timelineA: s.timelineB ?? otherThan(s.timelineA),
        timelineB: s.timelineA,
      })),
    /** Puts the two pickers back without discarding the alternate or either day. */
    resetComparison: () =>
      set((s) => ({ ...s, timelineA: s.applied ?? 'company', timelineB: s.alternate })),
    resetTimelines: () =>
      set((s) => ({ ...INITIAL, applied: s.applied, timelineA: s.applied ?? 'company' })),
  };
}

type Store = SimState & ReturnType<typeof createActions>;
export const SimContext = createContext<Store | null>(null);

export function useSim() {
  const ctx = useContext(SimContext);
  if (!ctx) throw new Error('useSim must be used inside SimProvider');
  return ctx;
}
