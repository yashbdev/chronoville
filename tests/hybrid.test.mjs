/** Who answers what: the local model for open talk, the town's record for facts, rules to act. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

const real = globalThis.fetch;
let app, sim, service, followup, records;
/** What the stand-in model says next, and what it was asked. */
let reply = 'That sounds like a lot. What happened?';
let asked = [];
before(async () => {
  globalThis.location = { hostname: 'localhost' };
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('/status'))
      return new Response(JSON.stringify({ ollama: true, available: true, model: 'stand-in' }));
    asked.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ content: JSON.stringify({ reply }), ms: 1 }));
  };
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  service = await app.load('dashboard/ai/service.ts');
  followup = await app.load('dashboard/ai/followup.ts');
  records = await app.load('dashboard/ai/records.ts');
});
after(async () => {
  globalThis.fetch = real;
  delete globalThis.location;
  await app.close();
});

function chat() {
  const s = new sim.Simulation(sim.createWorld('Chronoville', 7));
  s.seek(1440 + 17 * 60);
  const ai = new service.AiService(s, 'local');
  ai.setEnabled(true);
  const say = async (text, who = 'aarav') => {
    asked = [];
    await ai.talk(who, text);
    return { ...s.chatsWith(who).at(-1), asked: asked.length };
  };
  return { s, say };
}

test('open talk, feelings and follow-ups in English go to the model', async () => {
  const { say } = chat();
  for (const [i, text] of [
    'long day here',
    'my manager moved the deadline up again',
    'why does that always happen?',
    'what should I do about it?',
    'I adopted a puppy this weekend!',
  ].entries()) {
    reply = [
      'Sounds heavy. What happened?',
      'Ugh, deadlines that move are the worst to plan around. Is it close?',
      'Often someone higher up changes their mind. Does that fit?',
      'Ask which part matters most and start there.',
      'Oh, how lovely! What is the little one called?',
    ][i];
    const said = await say(text);
    assert.equal(said.source, 'ai', `${text} -> ${said.text}`);
  }
});

test('facts, memory, promises and requests never reach it', async () => {
  const { s, say } = chat();
  for (const text of [
    'my name is Rohan',
    'do you remember my name?',
    'how much money do you have?',
    'what is your job?',
    'are you in a relationship?',
    'call me in 5 minutes',
    'go to the cafe',
  ]) {
    const said = await say(text);
    assert.equal(said.asked, 0, text);
    assert.notEqual(said.source, 'ai', text);
  }
  assert.equal(s.state.callbacks.at(-1).at, s.state.minute + 5);
});

test('Hindi and Hinglish follow-ups answer what the talk was about, without a model', async () => {
  const { say } = chat();
  const first = await say('yaar aaj office mein boss ne daant diya');
  const todo = await say('kya karu?');
  const how = await say('kaise?');
  const why = await say('kyun?');
  for (const said of [first, todo, how, why]) assert.equal(said.asked, 0);
  assert.match(todo.text, /manager/);
  assert.equal(new Set([first.text, todo.text, how.text, why.text]).size, 4);
  const hindi = chat();
  await hindi.say('मेरा भाई मुझसे बात नहीं कर रहा');
  assert.match((await hindi.say('मैं क्या करूँ?')).text, /संदेश/);
  assert.equal(followup.followUp([], 'aarav', 'kyun?', 'hinglish'), null);
});

test('a model reply that recalls, claims or promises what never happened is not shown', async () => {
  const { say } = chat();
  for (const invented of [
    'Remember when we walked by the lake?',
    'I just finished a long run by the falls.',
    'Let’s grab a coffee tomorrow.',
    'I will let you know how it goes.',
    'As you said before, work is hard.',
  ]) {
    reply = invented;
    const said = await say('something is on my mind lately');
    assert.notEqual(said.text, invented);
    assert.equal(said.source, 'rules', invented);
  }
  for (const fine of ['If I was you, I would sleep on it.', 'That sounds hard. What would help?']) {
    assert.equal(records.claimsAMemory(fine), false, fine);
    assert.equal(records.claimsAPromise(fine), false, fine);
  }
});

test('asked of themselves by name, a resident knows who is meant', async () => {
  const { say } = chat();
  const said = await say('Agar Anaya tumse naraz ho jaye toh?', 'anaya');
  assert.match(said.text, /Anaya toh main hi/);
});

test('asking what they are doing is not asking what to do', () => {
  assert.equal(followup.isFollowUp('ab kya kar rahe ho?'), false);
  assert.equal(followup.isFollowUp('toh ab kya?'), true);
});
