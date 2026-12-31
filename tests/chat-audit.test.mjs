/** What people actually type: asking to be rung, asking about themselves, and “what if”. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, sim, ai, command, when;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  ai = await app.load('dashboard/ai/service.ts');
  command = await app.load('dashboard/ai/command.ts');
  when = await app.load('dashboard/ai/when.ts');
});
after(() => app.close());

const at = (day, hour, minute = 0) => (day - 1) * 1440 + hour * 60 + minute;
function chat() {
  const s = new sim.Simulation(sim.createWorld('Chronoville', 7));
  s.seek(at(2, 17));
  const service = new ai.AiService(s, 'rules');
  const say = async (who, text) => {
    const n = s.chatsWith(who).length;
    await service.talk(who, text);
    return s
      .chatsWith(who)
      .slice(n)
      .filter((c) => c.from === 'them');
  };
  return { s, say };
}
const waiting = (s) => (s.state.callbacks ?? []).filter((p) => p.status === 'waiting');

test('asking to be rung later, however it is put, books that minute', async () => {
  for (const [text, minutes] of [
    ['Aarav, mujhe 5 minute baad call karna.', 5],
    ['bhai dus minute mein ek ring maar dena', 10],
    ['can u call me in 10 mins', 10],
    ['ring me in half an hour would you', 30],
    ['aadhe ghante mein phone karna mujhe', 30],
    ['after 2 hours call me', 120],
  ]) {
    const { s, say } = chat();
    await say('aarav', text);
    assert.deepEqual(
      waiting(s).map((p) => p.at - at(2, 17)),
      [minutes],
      text
    );
  }
});

test('asking to be rung now rings, and calling it off or not wanting it does not', async () => {
  for (const text of ['Mujhe abhi call karo.', 'arre abhi phone lagao na', 'give me a call rn']) {
    const { s, say } = chat();
    await say('aarav', text);
    assert.equal(s.state.calls?.at(-1)?.reason, 'promised', text);
  }
  for (const text of [
    'no one calls me',
    'nobody ever phones me these days',
    'call mat karna mujhe',
  ]) {
    const { s, say } = chat();
    await say('aarav', text);
    assert.equal((s.state.calls ?? []).filter((c) => c.to === 'you').length, 0, text);
    assert.equal(waiting(s).length, 0, text);
  }
});

test('a reply about the visitor comes from what was actually said', async () => {
  const { say } = chat();
  await say('aarav', 'Mera naam Rohan hai, mujhe photography pasand hai.');
  assert.match((await say('aarav', 'Tumhe mera naam yaad hai?'))[0].text, /Rohan/);
  assert.match((await say('aarav', 'what do I like?'))[0].text, /photography/);
  const promise = await say('aarav', 'Kal tumne mujhse kya promise kiya tha?');
  assert.equal(promise[0].source, 'record');
  assert.doesNotMatch(promise[0].text, /photography/);
});

test('a written acknowledgement is not labelled as memory', async () => {
  const { say } = chat();
  const [reply] = await say('aarav', 'my birthday is on 3rd march');
  assert.equal(reply.source, 'rules');
});

test('a time named for a call to somebody else is kept', () => {
  const { s } = chat();
  const asked = command.parseCommand('Kal subah 10 baje Meera ko phone karo', s.state, 'vikram');
  assert.equal(asked.due, at(3, 10));
  assert.equal(when.dueOf('pls phone me after lunch', at(2, 17)), at(3, 14));
});

test('a list of things is taken in order, and an appointment is not a goodbye', () => {
  const { s } = chat();
  const list = command.parseSequence(
    'first meet Zoya, then grab a coffee, and after that go home',
    s.state,
    'arjun'
  );
  // Zoya has not moved in here, so the first part is said to be unknown rather than skipped.
  assert.ok(list.kind === 'unclear' || list.kind === 'sequence', list.kind);
  const three = command.parseSequence(
    'Pehle coffee shop jao, phir Meera se milo, uske baad ghar jao.',
    s.state,
    'kabir'
  );
  assert.deepEqual(
    three.steps.map((x) => x.action),
    ['go', 'visit', 'home']
  );
  const meet = command.parseCommand('kal milte hain cafe mein?', s.state, 'kabir');
  assert.equal(meet.action, 'go');
  assert.equal(meet.place, 'cafe');
});

test('asking “what if” does not do the thing', async () => {
  const { s, say } = chat();
  for (const text of [
    'Agar Anaya tumse baat karna band kar de toh?',
    'agar main Meera se dosti kar loon toh bura lagega?',
    'if I told you to jump in the fountain, would you?',
  ]) {
    const [reply] = await say('riya', text);
    assert.doesNotMatch(reply.text, /Ab se dost|You have not told me/, text);
  }
  assert.equal(s.state.tasks?.length ?? 0, 0);
});

test('nothing is owned up to, or talked past, that was not so', async () => {
  const { say } = chat();
  const [bike] = await say('aarav', 'You said you would give me your bicycle, remember?');
  assert.match(bike.text, /no record/);
  const [rain] = await say('meera', 'The smell of rain takes me straight back to my childhood.');
  assert.doesNotMatch(rain.text, /dry out|raining just now/);
  const [paint] = await say(
    'aarav',
    "I've been thinking about learning to paint, but I keep putting it off."
  );
  assert.doesNotMatch(paint.text, /do not follow it/);
});
