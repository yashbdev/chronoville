/** What one person has on their mind for a choice: only their own ties and memories. */
import { personById, type PersonId } from '../../data/people';
import { DAY, dayOf } from './calendar';
import { friendFor, type ChoiceId } from './choices';
import { agentOf, type CityState } from './engine';
import { confidant, stageOf, tieOf } from './social';

const name = (id: PersonId) => personById(id).name;

export function mindFor(state: CityState, id: PersonId, choice: ChoiceId) {
  const a = agentOf(state, id);
  const notes: string[] = [];
  let lean: { action: string; reason: string } | null = null;
  const friend = friendFor(state.seed, dayOf(state.minute), id);
  const tie = tieOf(state, id, friend);
  if (choice === 'social' || choice === 'money') {
    const stage = stageOf(tie);
    if (tie.conflict >= 25) {
      notes.push(`You and ${name(friend)} have unresolved tension.`);
      if (choice === 'social' && tie.conflict >= 35)
        lean = {
          action: 'say_another_day',
          reason: `Still sore after disagreeing with ${name(friend)}.`,
        };
    } else if (stage === 'Close Friend' || stage === 'Best Friend') {
      notes.push(`${name(friend)} is your ${stage.toLowerCase()}.`);
      if (choice === 'social')
        lean = { action: 'meet_up', reason: `${name(friend)} is a ${stage.toLowerCase()}.` };
    }
  }
  if (choice === 'job' || choice === 'career') {
    const c = confidant(state, id);
    if (c && c.tie.trust >= 62) {
      notes.push(`${name(c.id)}, whom you trust, recommends saying yes.`);
      lean = {
        action: choice === 'job' ? 'accept_offer' : 'take_more_responsibility',
        reason: `${name(c.id)}, someone trusted, recommended it.`,
      };
    }
  }
  if (choice === 'money' || choice === 'business' || choice === 'education') {
    const tight = a.memories.find(
      (m) =>
        m.category === 'finance' &&
        m.text.startsWith('Money got tight') &&
        state.minute - m.minute < 20 * DAY
    );
    if (tight) {
      notes.push(`You remember: ${tight.text}`);
      const action = { money: 'keep_saving', business: 'pass', education: 'skip_course' }[choice];
      lean = { action, reason: 'Remembered how tight money got last time.' };
    }
  }
  return { notes, lean, friend };
}
