import { useState } from 'react';
import { refusal, type Deal } from '../sim/economy';
import type { Simulation } from '../sim/simulation';
import { useBranching } from './useBranching';

export type Message = { text: string; ok: boolean; minute: number } | null;

/** Simulated minutes for which the outcome stays on show. */
const FRESH = 90;

/** Carries out a deal. In the past it offers a branch first, and changes nothing without one. */
export function useDeals(sim: Simulation) {
  const branch = useBranching();
  const [message, setMessage] = useState<Message>(null);
  const deal = (order: Deal, done: string, then?: () => void) => {
    const act = () => {
      const why = sim.deal(order);
      setMessage({ text: why ?? done, ok: !why, minute: sim.state.minute });
      if (!why) then?.();
    };
    if (sim.atPresent) return act();
    const why = refusal(sim.state, order);
    if (why) setMessage({ text: why, ok: false, minute: sim.state.minute });
    else branch({ then: act });
  };
  const fresh = message && Math.abs(sim.state.minute - message.minute) <= FRESH;
  return { deal, message: fresh ? message : null, past: !sim.atPresent };
}
