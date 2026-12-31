/** Voice calling not yet offered: nobody rings the visitor, and everything else goes on. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, simulation, visitor, command, calls, dialing, lines;
before(async () => {
  app = await open({}, { voiceCalling: false });
  simulation = await app.load('dashboard/sim/simulation.ts');
  visitor = await app.load('dashboard/ai/visitor.ts');
  command = await app.load('dashboard/ai/command.ts');
  calls = await app.load('dashboard/sim/calls.ts');
  dialing = await app.load('dashboard/ui/dial.ts');
  lines = await app.load('dashboard/ai/callLines.ts');
});
after(() => app.close());

const town = () => new simulation.Simulation(simulation.createWorld('Chronoville', 7));
/** Runs the clock as the screen does, until something holds or the minute is reached. */
const play = (sim, until, stop) => {
  sim.setPlaying(true);
  let now = 0;
  while (sim.state.minute < until && sim.playing && !stop?.()) sim.tick(0.25, (now += 250));
};
const ask = (sim, text) =>
  visitor.visitorMatter(sim, 'aarav', text, command.langOf(text), undefined);

test('the flag is off as released', async () => {
  const released = await (await import('node:fs/promises')).readFile('src/dashboard/features.ts');
  assert.match(String(released), /voiceCalling: false/);
});

test('dialling says it is coming, and places no call', () => {
  const sim = town();
  assert.equal(dialing.dial(sim, 'aarav'), 'Voice Calling — Coming Soon');
  assert.equal((sim.state.calls ?? []).filter((c) => c.from === 'you').length, 0);
});

test('a call wanted now is not promised, in any of the three languages', () => {
  for (const [text, says] of [
    ['call me now', /coming soon/i],
    ['mujhe abhi call karo', /jald aa rahi/],
    ['मुझे अभी कॉल करो', /जल्द आ रही/],
  ]) {
    const said = ask(town(), text);
    assert.match(said.text, says, text);
    assert.equal(said.call, undefined, text);
  }
});

test('a time ahead and a reminder are still kept, as messages', () => {
  for (const text of ['call me in 20 minutes', 'remind me to drink water in 20 minutes']) {
    const said = ask(town(), text);
    assert.match(said.text, /message/i, text);
    assert.doesNotMatch(said.text, /I will ring|Calling you/, text);
    assert.equal(said.call.do, 'later', text);
  }
});

test('what rings in the town is written down as a message, not a ringing telephone', () => {
  const sim = town();
  sim.phone(ask(sim, 'remind me to drink water in 20 minutes').call);
  play(sim, sim.state.minute + 600, () => calls.liveCall(sim.state, 'you'));
  const call = calls.liveCall(sim.state, 'you');
  assert.ok(call, 'the reminder came due');
  assert.ok(sim.events.some((e) => /sent you a message/.test(e.text)));
  assert.ok(!sim.events.some((e) => /is ringing you/.test(e.text)));
  const text = lines.openingLine(call, call.from, 'en');
  assert.match(text, /drink water/);
  assert.doesNotMatch(text, /\bcall|\bring/i);
});

test('residents still ring each other', () => {
  const sim = town();
  play(sim, sim.state.minute + 5 * 1440);
  assert.ok((sim.state.calls ?? []).some((c) => c.from !== 'you' && c.to !== 'you'));
});

test('advice asked in Hinglish or Hindi is asked of the model as advice', async () => {
  const { converseRequest } = await app.load('dashboard/ai/conversation.ts');
  const system = (text, lang) =>
    converseRequest(town().state, 'aarav', [], text, lang, 'plain', '').messages[0].content;
  for (const [text, lang] of [
    ['Samajh nahi aa raha kal unka saamna kaise karun.', 'hinglish'],
    ['अब मैं क्या करूँ?', 'hi'],
  ])
    assert.match(system(text, lang), /They want help/, text);
  assert.doesNotMatch(system('Aaj kya kar rahe ho?', 'hinglish'), /They want help/);
});

test('“no heart in any work” is not taken for a bad day at work', async () => {
  const { feeling } = await app.load('dashboard/ai/followup.ts');
  const line = feeling([], 'meera', 'आज मेरा मन बहुत उदास है, किसी काम में दिल नहीं लग रहा।', 'hi');
  assert.doesNotMatch(line ?? '', /काम/);
  assert.match(feeling([], 'meera', 'आज काम पर बॉस ने डाँट दिया', 'hi'), /काम/);
});
