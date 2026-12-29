import { createContext, useContext } from 'react';

type MotionState = {
  /** User prefers reduced motion (OS setting). */
  reduced: boolean;
  /** Continuous ambient animation is paused (user toggle or reduced motion). */
  paused: boolean;
  togglePaused: () => void;
};

export const MotionContext = createContext<MotionState>({
  reduced: false,
  paused: false,
  togglePaused: () => {},
});

export function useMotion() {
  return useContext(MotionContext);
}
