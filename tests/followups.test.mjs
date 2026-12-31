/** Questions about the past, promises asked for and passed-on messages answer honestly. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, visitor, command, simulation;
before(async () => {
  app = await open();
  visitor = await app.load('dashboard/ai/visitor.ts');
  command = await app.load('dashboard/ai/command.ts');
  simulation = await app.load('dashboard/sim/simulation.ts');
});
after(() => app.close());

const town = () => new simulation.Simulation(simulation.createWorld('Chronoville', 7));
const ask = (sim, text, who = 'aarav') =>
  visitor.visitorMatter(sim, who, text, command.langOf(text))?.text ?? null;

test('nothing is remembered that could not have happened', () => {
  for (const text of ['did we have dinner together last week?', 'humne saath chai pi thi na?'])
    assert.match(ask(town(), text), /in person|saamne nahi/, text);
  assert.doesNotMatch(ask(town(), 'shall we have dinner?') ?? '', /only ever talked/);
});

test('a promise asked for is not mistaken for one asked after', () => {
  assert.match(ask(town(), 'promise you will wake me tomorrow'), /only promise what I can do/);
  assert.match(ask(town(), 'mujhse vaada karo'), /Vaada usi ka/);
  assert.match(ask(town(), 'what have you promised me?'), /no promise|asked of me/i);
  assert.match(ask(town(), 'promise you will call me at 7 pm'), /ring you/);
});

test('what they told you is read back from the chat, or nothing is', () => {
  const sim = town();
  assert.match(ask(sim, 'tumne kal mujhse kya kaha tha?'), /koi baat nahi hui/);
  sim.say({ who: 'aarav', from: 'them', text: 'Chai le lo.', source: 'rules' });
  assert.match(ask(sim, 'what did you tell me?'), /Chai le lo/);
});

test('what a public visitor is likeliest to put is read without a model', async () => {
  const user = await app.load('dashboard/ai/user.ts');
  const records = await app.load('dashboard/ai/records.ts');
  assert.deepEqual(user.asksAboutMe('Tumhe mera naam aur hobbies yaad hain?'), ['name', 'like']);
  assert.equal(command.parseCommand('offer Meera a job', town().state, 'aarav')?.subject, 'job');
  // Saying what one has not done, or is wondering, is no invented memory.
  for (const line of ['I had not thought of it that way.', 'I have been wondering that too.'])
    assert.equal(records.claimsAMemory(line), false, line);
  assert.equal(records.claimsAMemory('I had a lovely walk.'), true);
});

test('the longest Hindi chat still fits through the hosted model’s door', async () => {
  const conversation = await app.load('dashboard/ai/conversation.ts');
  const sim = town();
  const line = 'मैं दूसरे शहर जाने के बारे में सोच रहा हूँ लेकिन समझ नहीं आता। '.repeat(5);
  const history = Array.from({ length: 8 }, (_, i) => ({
    from: i % 2 ? 'them' : 'you',
    text: line.slice(0, 240),
  }));
  const request = conversation.converseRequest(
    sim.state,
    'anaya',
    history,
    line.slice(0, 300),
    'hi',
    'plain',
    ''
  );
  assert.ok(new TextEncoder().encode(JSON.stringify(request)).length <= 8000);
  assert.equal(request.messages.at(-1).role, 'user');
});

test('“pakka?” is taken as Hinglish', () => {
  assert.equal(command.langOf('pakka?'), 'hinglish');
});
