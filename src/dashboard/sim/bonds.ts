import { inflect } from '../../data/profiles';
/**
 * The rules of closeness: who is willing to ask what of whom, which answers are open to the person
 * asked, and what an answer changes. A model chooses among these answers and words them; it cannot
 * widen them.
 */
import { numberOf, personById, type PersonId } from '../../data/people';
import { actionOf, type Verdict } from './actions';
import { DAY, dayOf, noise } from './calendar';
import { agentOf, type Agent, type CityState, blockFor, slotAt } from './engine';
import { remember } from './memory';
import { move, share, stageOf, tieOf } from './social';
import type { Task } from './tasks';

export type Couple = { a: PersonId; b: PersonId; since: number; ended?: number };

export type Feeling =
  | 'excited'
  | 'happy'
  | 'sad'
  | 'angry'
  | 'disappointed'
  | 'nervous'
  | 'embarrassed'
  | 'affectionate'
  | 'concerned'
  | 'jealous'
  | 'regretful'
  | 'afraid'
  | 'frustrated';
/** How long a strong feeling lasts before the everyday mood takes over again. */
const FADE: Record<Feeling, number> = {
  excited: 8 * 60,
  happy: 6 * 60,
  sad: DAY,
  angry: 4 * 60,
  disappointed: 10 * 60,
  nervous: 90,
  embarrassed: 3 * 60,
  affectionate: DAY,
  concerned: 3 * 60,
  jealous: 5 * 60,
  regretful: DAY,
  afraid: 2 * 60,
  frustrated: 4 * 60,
};
/** After a no, nobody is asked the same thing again for this long. */
const SPACE = 3 * DAY;

const name = (id: PersonId) => personById(id).name;
const clamp = (n: number) => Math.max(0, Math.min(100, n));

export const feelingOf = (a: Agent, minute: number) =>
  a.feeling && minute - a.feeling.since < FADE[a.feeling.emotion] ? a.feeling.emotion : null;

/** The feeling and how strongly it is still felt, from 1 when it happened towards 0. */
export function moodOf(a: Agent, minute: number) {
  const emotion = feelingOf(a, minute);
  if (!emotion) return null;
  const strength = 1 - Math.max(0, minute - a.feeling!.since) / FADE[emotion];
  return { emotion, strength };
}

export function feel(state: CityState, a: Agent, emotion: Feeling, happiness = 0) {
  a.feeling = { emotion, since: state.minute };
  // Happiness finds its way back by itself, a little every minute.
  a.happiness = clamp(a.happiness + happiness);
}

export const coupleOf = (state: CityState, id: PersonId) =>
  state.couples?.find((c) => c.ended === undefined && (c.a === id || c.b === id));
export function partnerOf(state: CityState, id: PersonId) {
  const c = coupleOf(state, id);
  return c ? (c.a === id ? c.b : c.a) : undefined;
}

const adult = (id: PersonId) => personById(id).age >= 18;
/** Whoever teaches or mentors someone does not court them, nor the other way about. */
const TEACHING = /teach|mentor|mentee|student/i;
/** Whether these two could ever be drawn to each other: both adults, and not every pair is. */
export function romantic(state: CityState, a: PersonId, b: PersonId) {
  if (a === b || !adult(a) || !adult(b)) return false;
  const teaching = [
    ...personById(a).relationships.filter(([o]) => o === b),
    ...personById(b).relationships.filter(([o]) => o === a),
  ].some(([, kind]) => TEACHING.test(kind));
  const [p, q] = numberOf(a) < numberOf(b) ? [a, b] : [b, a];
  return !teaching && noise(state.seed, numberOf(p), numberOf(q), 91) > 0.55;
}

/** Close enough, over enough meetings, for such a thing to be said; and not said lately. */
export function courted(state: CityState, who: PersonId, to: PersonId) {
  const tie = tieOf(state, to, who);
  const lately = state.plans?.some(
    (p) =>
      p.kind === 'propose' &&
      [p.who, p.with].includes(who) &&
      [p.who, p.with].includes(to) &&
      state.minute - p.at < 10 * DAY
  );
  return (
    !lately &&
    !refusedSince(state, 'propose', who, to) &&
    !refusedSince(state, 'propose', to, who) &&
    tie.friendship >= 66 &&
    tie.trust >= 55 &&
    tie.familiarity >= 45 &&
    tie.count >= 2
  );
}

export function refusedSince(state: CityState, action: string, who: PersonId, to: PersonId) {
  const said = state.refused?.[`${action}>${who}>${to}`];
  return said !== undefined && state.minute - said < SPACE ? said : undefined;
}

const key = (task: { action: string; who: PersonId; to?: PersonId }) =>
  `${task.action}>${task.who}>${task.to}`;

/** Why the one asked to go will not, in their own words, or null if they will. */
const speaking = (s: string) =>
  s
    .replace(/(karun|chahun)ga/g, '$1{ga|gi}')
    .replace(/doonga/g, 'doon{ga|gi}')
    .replace(/jaanta/g, 'jaan{ta|ti}');

export function refusal(state: CityState, task: Task): string | null {
  if (!task.to) return null;
  const { who, to, action } = task;
  const tie = tieOf(state, who, to);
  const them = name(to);
  const lang = (task as { lang?: string }).lang;
  // Said in the language asked in, with the speaker’s own verbs.
  const say = (en: string, hinglish: string) =>
    lang && lang !== 'en' ? inflect(speaking(hinglish), who) : en;
  const mine = partnerOf(state, who);
  if (action === 'breakup') {
    if (mine !== to)
      return say(
        `${them} and I are not together, so there is nothing to end.`,
        `${them} aur main saath hain hi nahi, toh khatam karne ko kuch nahi.`
      );
    return tie.friendship >= 75 && tie.conflict < 20
      ? say(
          `I do not want to end things with ${them}. We are happy.`,
          `Main ${them} se rishta khatam nahi karna chahunga. Hum khush hain.`
        )
      : null;
  }
  const said = refusedSince(state, action, who, to);
  if (said !== undefined)
    return say(
      `${them} said no on Day ${dayOf(said)}. I will respect that and give them space.`,
      `${them} ne Day ${dayOf(said)} ko mana kiya tha. Main uski baat ki izzat karunga aur thoda waqt doonga.`
    );
  if (action === 'propose') {
    if (!adult(who) || !adult(to)) return say('I will not do that.', 'Yeh main nahi karunga.');
    if (mine === to)
      return say(`${them} and I are already together.`, `${them} aur main pehle se saath hain.`);
    if (mine)
      return say(
        `I am with ${name(mine)}. I will not propose to anyone else.`,
        `Main ${name(mine)} ke saath hoon. Kisi aur ko propose nahi karunga.`
      );
    if (stageOf(tie) === 'Rival')
      return say(`${them} and I are not on good terms.`, `${them} se abhi meri banti nahi.`);
    if (stageOf(tie) === 'Stranger' || tie.familiarity < 30)
      return say(
        `I hardly know ${them}. Feelings take time: let me get to know them first.`,
        `${them} ko main theek se jaanta bhi nahi. Pehle jaan-pehchaan toh ho jaye.`
      );
    return null;
  }
  if (action === 'reconcile') {
    const parted = state.couples?.some(
      (c) => c.ended !== undefined && [c.a, c.b].includes(who) && [c.a, c.b].includes(to)
    );
    return tie.conflict < 5 && !parted
      ? say(
          `There is nothing between ${them} and me to mend.`,
          `${them} aur mere beech sulhaane jaisa kuch hai hi nahi.`
        )
      : null;
  }
  if (action === 'befriend' && ['Close Friend', 'Best Friend'].includes(stageOf(tie)))
    return say(
      `${them} and I are close friends already.`,
      `${them} aur main pehle se achhe dost hain.`
    );
  if (stageOf(tie) === 'Rival')
    return say(
      `I would rather not. ${them} and I are not on good terms.`,
      `Rehne do. ${them} se abhi meri banti nahi.`
    );
  return null;
}

/** The answers the person asked is free to give. */
export function allowedVerdicts(
  state: CityState,
  task: Task & { due?: number }
): readonly Verdict[] {
  const open = actionOf(task.action).verdicts;
  if (!task.to) return open;
  if (task.action === 'propose') {
    const tie = tieOf(state, task.to, task.who);
    const taken = partnerOf(state, task.to);
    if (!adult(task.to) || (taken && taken !== task.who)) return ['decline'];
    // Attraction takes time: without real closeness, the most that can be said is “not yet”.
    const close =
      tie.friendship >= 68 && tie.trust >= 55 && tie.familiarity >= 45 && tie.count >= 2;
    return close ? open : ['decline', 'postpone'];
  }
  // Ending it needs nobody's leave: asked to talk it over once, the second time it is so.
  if (
    task.action === 'breakup' &&
    state.tasks?.some(
      (t) =>
        t.action === 'breakup' && t.who === task.who && t.to === task.to && t.verdict === 'answer'
    )
  )
    return ['accept'];
  // Nobody promises a time they will be at work, in class or in bed.
  if (task.due !== undefined && (task as { place?: unknown }).place) {
    const b = agentOf(state, task.to);
    const { kind } = blockFor(state, b, slotAt(state.seed, task.due, b.id));
    if (kind === 'work' || kind === 'study' || kind === 'sleep')
      return open.filter((v) => v === 'decline' || v === 'postpone').length
        ? open.filter((v) => v === 'decline' || v === 'postpone')
        : open;
  }
  return open;
}

/** What an answer changes, beyond what any conversation does. */
export function outcome(
  state: CityState,
  task: Pick<Task, 'action' | 'who' | 'to'>,
  verdict: Verdict
) {
  const a = agentOf(state, task.who);
  const b = agentOf(state, task.to!);
  const both = [
    [a, b],
    [b, a],
  ] as const;
  const note = (text: (other: string) => string, importance: number, emotion: Feeling) => {
    for (const [p, q] of both)
      remember(
        p,
        state.minute,
        text(name(q.id)),
        {
          category: 'personal',
          importance,
          related: [q.id],
          emotion: emotion === 'sad' || emotion === 'disappointed' ? 'worried' : 'content',
          source: state.told,
        },
        state.seq++
      );
  };
  const bond = (by: Parameters<typeof move>[3], shared: string) =>
    share(move(state, a.id, b.id, by), state.minute, shared);

  if (verdict === 'decline') {
    if (['propose', 'befriend', 'invite', 'pitch', 'reconcile', 'ask'].includes(task.action))
      (state.refused ??= {})[key(task)] = state.minute;
    if (task.action === 'propose') {
      feel(state, a, 'disappointed', -8);
      feel(state, b, 'embarrassed', -1);
    } else if (task.action === 'reconcile') feel(state, a, 'sad', -3);
    else feel(state, a, 'disappointed', -3);
    return;
  }
  if (task.action === 'breakup') {
    const couple = coupleOf(state, a.id);
    if (couple) couple.ended = state.minute;
    bond({ friendship: -12, trust: -8, conflict: 10 }, 'Broke up');
    feel(state, a, 'regretful', -8);
    feel(state, b, 'sad', -10);
    note((other) => `${other} and I broke up.`, 5, 'sad');
    return;
  }
  if (verdict === 'postpone') {
    if (task.action === 'propose') feel(state, a, 'nervous');
    return;
  }
  if (verdict !== 'accept') return;
  if (task.action === 'propose') {
    (state.couples ??= []).push({ a: a.id, b: b.id, since: state.minute });
    bond({ friendship: 8, trust: 6, familiarity: 4 }, 'Started seeing each other');
    feel(state, a, 'excited', 10);
    feel(state, b, 'affectionate', 10);
    note((other) => `${other} and I started seeing each other.`, 5, 'happy');
  } else if (task.action === 'reconcile') {
    bond({ friendship: 6, trust: 4, conflict: -30 }, 'Made up');
    feel(state, a, 'happy', 6);
    feel(state, b, 'happy', 5);
    note((other) => `${other} and I made up.`, 4, 'happy');
  } else if (task.action === 'befriend') {
    bond({ friendship: 6, trust: 3, familiarity: 6 }, 'Decided to be friends');
    feel(state, a, 'happy', 4);
    feel(state, b, 'happy', 3);
    note((other) => `${other} and I agreed to be friends.`, 3, 'happy');
  } else feel(state, a, 'happy', 2);
}
