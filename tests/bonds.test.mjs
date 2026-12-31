/** Proposal, loyalty, parting and making up, in one controlled story. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

const DAY = 1440;
let app, sim, ai, tasks, bonds, social;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  ai = await app.load('dashboard/ai/service.ts');
  tasks = await app.load('dashboard/sim/tasks.ts');
  bonds = await app.load('dashboard/sim/bonds.ts');
  social = await app.load('dashboard/sim/social.ts');
});
after(() => app.close());

async function finish(s, service) {
  for (let i = 0; i < 900 && (s.state.tasks ?? []).some(tasks.isUnfinished); i++) {
    for (const t of s.state.tasks) if (t.ready) await service.answer(t.id);
    s.seek(s.state.minute + 1);
  }
  return s.state.tasks.at(-1);
}

test('a proposal, loyalty to it, a breakup and a making up', async () => {
  // Two who were close from the start: written where the timeline begins, so that it replays.
  const world = sim.createWorld('Chronoville', 7);
  const long = { friendship: 90, trust: 85, familiarity: 70, conflict: 0, count: 5 };
  const begun = world.timelines[0].snapshots[0].state;
  Object.assign(social.move(begun, 'anaya', 'aarav', {}), long);
  Object.assign(social.move(begun, 'aarav', 'anaya', {}), long);
  const s = new sim.Simulation(world);
  s.seek(7 * 60);
  const service = new ai.AiService(s, 'rules');
  const say = async (who, text) => {
    await service.talk(who, text);
    return finish(s, service).catch(() => undefined);
  };
  const last = (who) => s.chatsWith(who).at(-1).text;

  const proposal = await say('aarav', 'Anaya ko propose karo');
  assert.equal(proposal.verdict, 'accept', proposal.note);
  assert.equal(bonds.partnerOf(s.state, 'aarav'), 'anaya');

  await service.talk('aarav', 'Anaya tumhari kya lagti hai?');
  assert.equal(last('aarav'), 'Anaya aur main relationship mein hain.');

  // Loyal: no proposal to anyone else, said once.
  const other = await say('aarav', 'Meera ko propose karo');
  assert.equal(other.status, 'declined');
  const refusal = other.note;
  assert.equal(s.chatsWith('aarav').filter((c) => c.text.includes(refusal)).length, 1);

  // Someone courting Anaya is turned down, and Aarav minds.
  await say('arjun', 'Anaya ko propose karo');
  assert.equal(s.state.tasks.at(-1).status, 'declined', s.state.tasks.at(-1).note);
  assert.equal(bonds.partnerOf(s.state, 'anaya'), 'aarav');

  // They are happy, and he says so rather than do it.
  const kept = await say('aarav', 'Anaya se breakup karo');
  assert.equal(kept.status, 'declined');
  assert.equal(bonds.partnerOf(s.state, 'aarav'), 'anaya');
});

test('a couple who have grown apart can part, say so, and try to make it up', async () => {
  const world = sim.createWorld('Chronoville', 7);
  const begun = world.timelines[0].snapshots[0].state;
  const cool = { friendship: 55, trust: 50, familiarity: 70, conflict: 0, count: 5 };
  Object.assign(social.move(begun, 'anaya', 'aarav', {}), cool);
  Object.assign(social.move(begun, 'aarav', 'anaya', {}), cool);
  begun.couples = [{ a: 'aarav', b: 'anaya', since: 0 }];
  const s = new sim.Simulation(world);
  s.seek(7 * 60);
  const service = new ai.AiService(s, 'rules');
  const say = async (text) => {
    await service.talk('aarav', text);
    return finish(s, service);
  };
  const parting = await say('Anaya se breakup karo');
  assert.equal(parting.status, 'completed', parting.note);
  assert.equal(bonds.partnerOf(s.state, 'aarav'), undefined);
  await service.talk('aarav', 'Anaya tumhari kya lagti hai?');
  assert.match(s.chatsWith('aarav').at(-1).text, /pehle saath the/);
  s.seek(s.state.minute + 4 * DAY);
  const sorry = await say('Anaya ko sorry bolo');
  assert.ok(['completed', 'declined'].includes(sorry.status), sorry.note);
});
