import { createContext, useContext } from 'react';
import type { Snapshot, TimelineId } from '../sim/simulation';

/** A branch being offered: from which moment, and what it is for. */
export type BranchOffer = {
  from?: TimelineId;
  minute?: number;
  snapshot?: Snapshot;
  /** What the visitor was about to change in the past. It is done in the new branch. */
  then?: () => void;
};
/** Opens “Create branch here”. Nothing is created until the visitor agrees. */
export const BranchContext = createContext<(offer?: BranchOffer) => void>(() => {});
export const useBranching = () => useContext(BranchContext);
