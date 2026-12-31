/** The manual tests that failed, said to the residents as they were typed. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

const DAY = 1440;
let app, sim, ai;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  ai = await app.load('dashboard/ai/service.ts');
});
after(() => app.close());

function town() {
  const s = new sim.Simulation(sim.createWorld('Chronoville', 7));
  s.seek(DAY + 10 * 60);
  return s;
}
async function say(service, s, who, text) {
  await service.talk(who, text);
  return s.chatsWith(who).at(-1).text;
}
const tasksOf = (s) => s.state.tasks ?? [];

test('a supposed question is answered, and nobody walks anywhere', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const reply = await say(
    service,
    s,
    'aarav',
    'Agar Anaya tumse baat karna band kar de toh tum kya karoge?'
  );
  s.seek(s.state.minute + 30);
  assert.equal(tasksOf(s).length, 0);
  assert.match(reply, /bura|soch|baat/i);
});

test('who the visitor is, is kept, told back, corrected and forgotten', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const first = await say(
    service,
    s,
    'aarav',
    'Mera naam Yash hai, mujhe travelling aur photography pasand hai. Ye baat yaad rakhna.'
  );
  assert.match(first, /Yash/);
  assert.equal(tasksOf(s).length, 0);
  s.seek(s.state.minute + 2 * DAY);
  assert.equal(
    await say(service, s, 'aarav', 'Mera naam kya hai aur mujhe kya pasand hai?'),
    'Tumhara naam Yash hai aur tumhe travelling aur photography pasand hai.'
  );
  // Kept through a save and a reload, and known to nobody who was not told.
  const again = new sim.Simulation(JSON.parse(JSON.stringify(s.world)));
  const later = new ai.AiService(again, 'rules');
  assert.match(await say(later, again, 'aarav', 'what is my name?'), /Yash/);
  assert.doesNotMatch(await say(later, again, 'meera', 'mera naam kya hai?'), /Yash/);
  await say(later, again, 'aarav', 'mera naam bhool jao');
  assert.doesNotMatch(await say(later, again, 'aarav', 'mera naam kya hai?'), /Yash/);
});

test('a bad day is met with concern and a question, not a story of their own', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const reply = await say(
    service,
    s,
    'aarav',
    'Mera aaj office mein boss ke saath jhagda ho gaya.'
  );
  assert.match(reply, /\?/);
  assert.doesNotMatch(reply, /project|Meera|Anaya/);
  s.seek(s.state.minute + 1);
  assert.equal(s.state.agents.find((a) => a.id === 'aarav').feeling?.emotion, 'concerned');
  assert.equal(tasksOf(s).length, 0);
});

test('plans and standing are answered in ordinary words', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const plan = await say(service, s, 'aarav', 'Aaj kya plan hai? Shaam ko free ho?');
  assert.match(plan, /free|plan/);
  assert.doesNotMatch(plan, /[AP]M|—/);
  const tie = await say(service, s, 'aarav', 'Anaya tumhari kya lagti hai?');
  assert.match(tie, /Anaya/);
  assert.doesNotMatch(tie, /propose|"|:/i);
});

test('the same written line is not used twice running', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const a = await say(service, s, 'aarav', 'tum bahut bekaar ho');
  const b = await say(service, s, 'aarav', 'tum bilkul bekaar ho');
  assert.notEqual(a, b);
});
