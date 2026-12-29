/**
 * Who is speaking, and what. The bubbles over people's heads and the people themselves both ask
 * here, so that a mouth moves for exactly as long as its words can be read.
 */
import type { PersonId } from '../../data/people';
import type { Agent } from '../sim/engine';
import { TALK_MINUTES, type Tone } from '../sim/social';
import type { Simulation } from '../sim/simulation';

type Talk = { tone: Tone; lines: Array<{ who: PersonId; text: string }> };
export type Line = {
  who: PersonId;
  text: string;
  /** Which line of the conversation it is, and how many minutes each one is shown. */
  nth: number;
  minutes: number;
  tone: Tone;
};

// The running conversations, looked up again only when something changes.
const running = new WeakMap<Simulation, { key: string; talks: Map<string, Talk> }>();
function talksOf(sim: Simulation) {
  const key = `${sim.world.id}${sim.world.active}${sim.version}`;
  const known = running.get(sim);
  if (known?.key === key) return known.talks;
  const live = new Set(sim.state.agents.map((a) => a.talk?.id));
  const talks = new Map<string, Talk>(
    sim
      .conversations()
      .filter((t) => live.has(t.id) && t.lines.length)
      .map((t) => [t.id, { tone: t.tone, lines: t.lines }])
  );
  running.set(sim, { key, talks });
  return talks;
}

/** The line being said right now in someone's conversation. Null when they are not in one. */
export function lineOf(sim: Simulation, talk: Agent['talk']): Line | null {
  const found = talk && talksOf(sim).get(talk.id);
  if (!found) return null;
  const { lines, tone } = found;
  const passed = (sim.state.minute + sim.fraction - talk.from) / TALK_MINUTES;
  const nth = Math.max(0, Math.min(lines.length - 1, Math.floor(passed * lines.length)));
  return { ...lines[nth], nth, minutes: TALK_MINUTES / lines.length, tone };
}
