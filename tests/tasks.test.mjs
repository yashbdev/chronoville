/** Lists, telephone calls and promises: carried out in order, and only then called done. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

const DAY = 1440;
let app, sim, ai, tasks, when, command;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  ai = await app.load('dashboard/ai/service.ts');
  tasks = await app.load('dashboard/sim/tasks.ts');
  when = await app.load('dashboard/ai/when.ts');
  command = await app.load('dashboard/ai/command.ts');
});
after(() => app.close());

function town(hour = 10, day = 2) {
  const s = new sim.Simulation(sim.createWorld('Chronoville', 7));
  s.seek((day - 1) * DAY + hour * 60);
  return s;
}
const mine = (s) => (s.state.tasks ?? []).filter((t) => t.who === 'aarav');
const agent = (s, id) => s.state.agents.find((a) => a.id === id);
/** Lives the town on until nothing is left, noting where Aarav was as each request ended. */
async function live(s, service, limit = 3000) {
  const ended = [];
  for (let i = 0; i < limit; i++) {
    for (const t of s.state.tasks ?? []) {
      if (t.ready) await service.answer(t.id);
      if (!tasks.isUnfinished(t) && !ended.some((e) => e.id === t.id))
        ended.push({ id: t.id, t: { ...t }, minute: s.state.minute, at: agent(s, t.who).place });
    }
    if (!(s.state.tasks ?? []).some(tasks.isUnfinished)) break;
    s.seek(s.state.minute + 1);
  }
  return ended;
}

test('times are read against the town’s clock', () => {
  const now = DAY + 10 * 60;
  const at = (text) => when.dueOf(text, now);
  assert.equal(at('kal subah 10 baje Meera se milna'), 2 * DAY + 10 * 60);
  assert.equal(at('aaj shaam'), DAY + 18 * 60);
  assert.equal(at('do ghante baad'), now + 120);
  assert.equal(at('in 30 minutes'), now + 30);
  assert.equal(at('shaam 7 baje'), DAY + 19 * 60);
  assert.equal(at('office ke baad'), DAY + 18 * 60);
  // Day 1 is a Monday, so the next Sunday is Day 7.
  assert.equal(at('agle Sunday'), 6 * DAY + 10 * 60);
  assert.equal(at('coffee shop jao'), null);
});

test('three things are done in the order given, and all three', async () => {
  const s = town(17);
  const service = new ai.AiService(s, 'rules');
  await service.talk(
    'aarav',
    'Pehle coffee shop jao, phir Meera se milo aur uske baad ghar chale jaana.'
  );
  assert.deepEqual(
    mine(s).map((t) => [t.action, t.to ?? t.place ?? 'home']),
    [
      ['go', 'cafe'],
      ['visit', 'meera'],
      ['home', 'home'],
    ]
  );
  const ended = (await live(s, service)).filter((e) => e.t.who === 'aarav');
  assert.deepEqual(
    ended.map((e) => e.t.action),
    ['go', 'visit', 'home']
  );
  // (By the time it is noticed he has turned towards the next, so his own report is read.)
  assert.match(ended[0].t.note, /Corner Coffee/);
  assert.equal(ended[0].t.status, 'completed');
  assert.equal(ended[2].t.status, 'completed');
  assert.ok(ended[2].at.startsWith('home'), ended[2].at);
});

test('a list with a part not understood is not half done', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  await service.talk('aarav', 'Coffee shop jao phir blorp zzz kar dena');
  assert.equal(mine(s).length, 0);
  assert.match(s.chatsWith('aarav').at(-1).text, /blorp/);
});

test('stop means the whole list; one card cancelled lets the rest go on', async () => {
  const s = town(17);
  const service = new ai.AiService(s, 'rules');
  await service.talk('aarav', 'coffee shop jao phir ghar jao');
  await service.talk('aarav', 'ruk jao');
  assert.deepEqual(
    mine(s).map((t) => t.status),
    ['cancelled', 'cancelled']
  );
  await service.talk('aarav', 'garden jao phir ghar jao');
  const [first] = mine(s).filter(tasks.isUnfinished);
  s.order({ pause: first.id });
  s.seek(s.state.minute + 20);
  assert.equal(mine(s).find((t) => t.id === first.id).status, 'paused');
  s.order({ cancel: first.id });
  const ended = await live(s, service);
  assert.equal(ended.at(-1).t.action, 'home');
  assert.equal(ended.at(-1).t.status, 'completed');
});

test('a telephone call moves nobody, and an agreed meeting is kept at its time', async () => {
  const s = town(12);
  const service = new ai.AiService(s, 'rules');
  const where = agent(s, 'aarav').place;
  await service.talk(
    'aarav',
    'Anaya ko phone karo aur pucho ki kya woh shaam 7 baje coffee shop mein mil sakti hai?'
  );
  const t = mine(s).at(-1);
  assert.equal(t?.via, 'phone');
  assert.equal(t.to, 'anaya');
  assert.equal(t.place, 'cafe');
  assert.equal(t.due, DAY + 19 * 60);
  assert.equal(agent(s, 'aarav').phone?.mode, 'phone');
  s.seek(s.state.minute + 3);
  assert.equal(agent(s, 'aarav').place, where, 'nobody set off to call');
  const ended = await live(s, service);
  const done = ended.find((e) => e.id === t.id);
  assert.ok(done, 'it came to an end');
  if (done.t.status === 'completed') {
    assert.ok(done.minute >= DAY + 19 * 60, 'not called done before the meeting');
    assert.match(done.t.note, /met/);
  } else assert.ok(['declined', 'failed'].includes(done.t.status), done.t.status);
  assert.equal(agent(s, 'aarav').phone, undefined);
});

test('an accepted meeting stays scheduled until the two have met', async () => {
  // Friends say yes to coffee; bare acquaintances may well not.
  const social = await app.load('dashboard/sim/social.ts');
  const seen = new Set();
  for (const who of ['Meera', 'Anaya', 'Riya', 'Arjun']) {
    const s = town(12);
    social.move(s.state, 'aarav', who.toLowerCase(), { friendship: 45, trust: 30 });
    const service = new ai.AiService(s, 'rules');
    await service.talk(
      'aarav',
      `${who} ko phone karke pucho kya woh shaam 7 baje coffee shop mein milegi?`
    );
    const t = mine(s).at(-1);
    const ended = await live(s, service);
    const done = ended.find((e) => e.id === t.id);
    seen.add(done.t.status);
    if (done.t.status === 'completed') {
      assert.ok(done.minute >= DAY + 19 * 60, 'not called done before the meeting');
      assert.match(done.t.note, /met/);
    }
  }
  assert.ok(seen.has('completed'), [...seen].join());
});

test('a promise for tomorrow survives a reload, and is kept or honestly missed', async () => {
  const s = town(12);
  const service = new ai.AiService(s, 'rules');
  await service.talk(
    'aarav',
    'Kal subah 10 baje Meera se milna aur usse meri taraf se Good Morning bolna.'
  );
  const t = mine(s).at(-1);
  assert.equal(t.due, 2 * DAY + 10 * 60);
  assert.ok(tasks.isLater(s.state, t));
  // Something else in the meantime does not wipe out the promise.
  await service.talk('aarav', 'garden jao');
  assert.ok(tasks.isUnfinished(mine(s).find((x) => x.id === t.id)));
  const again = new sim.Simulation(JSON.parse(JSON.stringify(s.world)));
  assert.equal(JSON.stringify(again.state), JSON.stringify(s.state));
  const ended = await live(again, new ai.AiService(again, 'rules'));
  const done = ended.find((e) => e.id === t.id);
  assert.ok(done.minute >= 2 * DAY + 9 * 60, 'not before tomorrow');
  assert.ok(['completed', 'declined', 'failed'].includes(done.t.status));
  if (done.t.status === 'completed') assert.match(done.t.note, /in time|late/);
});

test('calls, texts and supposing are told apart', () => {
  const s = town();
  const read = (text) => command.parseCommand(text, s.state, 'aarav');
  assert.equal(read('Meera ko phone karo')?.via, 'phone');
  assert.equal(read('call Anaya')?.via, 'phone');
  assert.equal(read('Meera ko message karo ki kal movie hai')?.via, 'text');
});

test('a greeting promised for tomorrow is delivered word for word, and said to be on time', async () => {
  const s = town(12);
  const service = new ai.AiService(s, 'rules');
  await service.talk(
    'aarav',
    'Kal subah 10 baje Meera se milna aur usse meri taraf se Good Morning bolna.'
  );
  assert.equal(mine(s).at(-1).words, 'Good Morning');
  assert.match(s.chatsWith('aarav').at(-1).text, /kal subah 10 baje/);
  const done = (await live(s, service)).at(-1).t;
  assert.equal(done.status, 'completed', done.note);
  assert.match(done.ask, /Good Morning/);
  assert.match(done.reply, /Good Morning/i);
  assert.match(done.note, /in time|late/);
});

test('chat in Hinglish is refused in Hinglish; an insult is not taken for a bad day', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const last = () => s.chatsWith('aarav').at(-1).text;
  await service.talk('aarav', 'Meera ko propose karo');
  assert.doesNotMatch(last(), /\bI\b|Feelings/);
  await service.talk('aarav', 'Tum kisi kaam ke nahi ho, mujhe tum par bahut gussa aa raha hai');
  assert.match(last(), /kharab|galat/);
  await service.talk('aarav', 'Maine abhi tumhe kya bataya tha?');
  assert.match(last(), /gussa aa raha hai/);
  await service.talk('aarav', 'Agar tumhe ek din ki chhutti mile toh tum kya karoge?');
  assert.doesNotMatch(last(), /bura lagega|faisla/);
});
