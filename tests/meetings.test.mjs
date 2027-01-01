/** Meetings set for later: asked about at once, walked to only when they are due. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

const DAY = 1440;
let app, sim, ai, tasks, command, social, engine;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  ai = await app.load('dashboard/ai/service.ts');
  tasks = await app.load('dashboard/sim/tasks.ts');
  command = await app.load('dashboard/ai/command.ts');
  social = await app.load('dashboard/sim/social.ts');
  engine = await app.load('dashboard/sim/engine.ts');
});
after(() => app.close());

function town(hour = 12, day = 2) {
  const s = new sim.Simulation(sim.createWorld('Chronoville', 7));
  s.seek((day - 1) * DAY + hour * 60);
  return s;
}
const agent = (s, id) => s.state.agents.find((a) => a.id === id);
const last = (s) => s.state.tasks.filter((t) => t.who === 'aarav').at(-1);
const read = (s, text) => command.parseCommand(text, s.state, 'aarav');

const ASKED = [
  ['Meet Meera tomorrow at 10 am.', 'meera', 'cafe', 2 * DAY + 10 * 60],
  ['Kal subah 10 baje Meera se milna.', 'meera', 'cafe', 2 * DAY + 10 * 60],
  ['Meet Anaya at Corner Coffee tomorrow at 6 pm.', 'anaya', 'cafe', 2 * DAY + 18 * 60],
];

test('a meeting set ahead is read with its time and place, and asked about in writing', () => {
  const s = town();
  for (const [text, to, place, due] of [
    ...ASKED,
    ['meet Meera at the park at 5 pm', 'meera', 'garden', DAY + 17 * 60],
    ['meet Meera this evening', 'meera', 'cafe', DAY + 18 * 60],
    ['shaam ko Meera se milo', 'meera', 'cafe', DAY + 18 * 60],
    ['ask Meera to meet you at Corner Coffee at 5 pm', 'meera', 'cafe', DAY + 17 * 60],
  ]) {
    const p = read(s, text);
    assert.deepEqual(
      [p?.action, p?.to, p?.place, p?.due, p?.via],
      ['invite', to, place, due, 'text'],
      text
    );
  }
});

test('without a time, meeting someone is still going to them now', () => {
  const s = town();
  for (const text of ['meet Meera', 'Meera se milo', 'go to Meera']) {
    const p = read(s, text);
    assert.deepEqual(
      [p.action, p.to, p.due, p.via],
      ['visit', 'meera', undefined, undefined],
      text
    );
  }
});

test('going to someone at a time waits for that time', async () => {
  const s = town();
  const where = agent(s, 'aarav').place;
  await new ai.AiService(s, 'rules').talk('aarav', 'go to Meera tomorrow at 10 am');
  assert.deepEqual([last(s).action, last(s).due], ['visit', 2 * DAY + 10 * 60]);
  s.seek(s.state.minute + 5);
  assert.equal(last(s).status, 'waiting');
  assert.equal(last(s).engaged, undefined);
  assert.equal(agent(s, 'aarav').task ?? null, null, where);
});

/** Lives the town on until the request is over, checking that nobody walks before the meeting. */
async function follow(s, service, t, due) {
  let booked = false;
  for (let i = 0; i < 3000; i++) {
    const now = s.state.tasks.find((x) => x.id === t.id);
    if (now.ready) await service.answer(now.id);
    booked ||= !!now.meeting;
    if (s.state.minute < due - 120) {
      assert.equal(now.engaged, undefined, 'nobody set off to ask');
      for (const id of [now.who, now.to]) assert.notEqual(agent(s, id).task, t.id);
    }
    if (!tasks.isUnfinished(now)) return { ...now, booked, minute: s.state.minute };
    s.seek(s.state.minute + 1);
  }
  assert.fail('it never came to an end');
}
const blockAt = (s, id, minute) =>
  engine.blockFor(s.state, agent(s, id), engine.slotAt(s.state.seed, minute, id)).kind;

async function order(text, to) {
  const s = town();
  social.move(s.state, 'aarav', to, { friendship: 45, trust: 30 });
  const service = new ai.AiService(s, 'rules');
  await service.talk('aarav', text);
  const t = last(s);
  assert.match(s.chatsWith('aarav').at(-1).text, /Corner Coffee/);
  return { s, service, t };
}

for (const [text, to, place, due] of ASKED)
  test(`“${text}” waits for its time, and keeps to who is free`, async () => {
    const { s, service, t } = await order(text, to);
    assert.deepEqual([t.due, t.place], [due, place]);
    const busy = ['work', 'study', 'sleep'].includes(blockAt(s, to, due));
    const done = await follow(s, service, t, due);
    // Nobody promises a time they will be at work, in class or in bed.
    if (busy) assert.deepEqual([done.status, done.booked], ['declined', false], done.note);
    if (done.booked && done.status === 'completed') assert.ok(done.minute >= due - 60);
  });

test('at a time both are free, it is agreed, booked and kept', async () => {
  let kept = 0;
  for (const [to, name] of [
    ['meera', 'Meera'],
    ['anaya', 'Anaya'],
    ['riya', 'Riya'],
    ['arjun', 'Arjun'],
  ]) {
    const { s, service, t } = await order(`Meet ${name} at Corner Coffee tomorrow at 8 pm`, to);
    const due = 2 * DAY + 20 * 60;
    assert.equal(t.due, due);
    const done = await follow(s, service, t, due);
    if (done.status === 'completed') {
      assert.ok(done.booked && done.minute >= due - 60, 'kept at its time');
      assert.ok(s.state.plans.some((p) => p.task === t.id && p.at === due));
      kept++;
    }
    const again = new sim.Simulation(JSON.parse(JSON.stringify(s.world)));
    assert.equal(JSON.stringify(again.state), JSON.stringify(s.state), 'reloads the same');
  }
  assert.ok(kept > 0);
});
