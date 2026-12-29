/** The promises the simulation makes: repeatable, exact with money, and never rewriting the past. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

const DAY = 1440;
const text = JSON.stringify;
let app, S, E, storage, rules;
before(async () => {
  app = await open();
  S = await app.load('dashboard/sim/simulation.ts');
  E = await app.load('dashboard/sim/engine.ts');
  storage = await app.load('dashboard/sim/storage.ts');
  rules = await app.load('dashboard/ai/rules.ts');
});
after(() => app.close());

const city = (name = 'Test') => new S.Simulation(S.createWorld(name));
const payments = (sim) => sim.timeline.log.filter((e) => e.tx).map((e) => e.tx);

test('the same seed lives the same story, however it is played', () => {
  const [a, b, c] = [city(), city(), city()];
  a.seek(5 * DAY);
  b.seek(2 * DAY);
  b.seek(5 * DAY);
  c.playing = true;
  c.speed = 10;
  for (let now = 0; c.state.minute < 5 * DAY;) c.tick(0.05, (now += 50));
  a.seek(c.state.minute);
  b.seek(c.state.minute);
  assert.equal(text(a.state), text(b.state));
  assert.equal(text(a.state), text(c.state));
  const other = city('Elsewhere');
  other.seek(5 * DAY);
  assert.notEqual(text(other.state), text(a.state));
});

test('going back and forth never pays anyone twice', () => {
  const sim = new S.Simulation(storage.demoWorld());
  sim.seek(11 * DAY);
  const log = text(sim.timeline.log);
  const state = text(sim.state);
  for (const day of [3, 10, 1, 7, 9.9, 5]) sim.seek(Math.round(day * DAY));
  sim.seek(11 * DAY);
  assert.equal(text(sim.timeline.log), log);
  assert.equal(text(sim.state), state);
  const all = payments(sim);
  assert.ok(all.length > 0);
  assert.equal(new Set(all.map((t) => t.id)).size, all.length);
  assert.ok(all.every((t) => Number.isSafeInteger(t.amount) && t.amount > 0));
});

test('a branch leaves the timeline it came from alone', () => {
  const sim = new S.Simulation(storage.demoWorld());
  sim.seek(10 * DAY);
  const original = text(sim.timelineById('A'));
  sim.seek(8 * DAY);
  assert.equal(sim.branch(), 'B');
  sim.seek(12 * DAY);
  assert.equal(text(sim.timelineById('A')), original);
  const mine = new Set(payments(sim).map((t) => t.id));
  sim.switchTo('A');
  sim.seek(12 * DAY);
  const shared = payments(sim).filter((t) => mine.has(t.id));
  assert.ok(shared.every((t) => sim.timeline.log.find((e) => e.tx === t).minute <= 8 * DAY));
});

test('a recorded AI decision is replayed, not asked for again', () => {
  const sim = city();
  sim.seek(2 * DAY + 600);
  const answer = {
    who: 'meera',
    choice: 'education',
    action: 'enrol',
    next: 'visit_cafe',
    emotion: 'excited',
    reason: 'I want to learn.',
    source: 'ai',
  };
  assert.ok(sim.decide(answer));
  sim.seek(4 * DAY);
  const state = text(sim.state);
  const again = new S.Simulation(JSON.parse(text(sim.world)));
  again.seek(DAY);
  again.seek(4 * DAY);
  assert.equal(text(again.state), state);
  assert.equal(E.agentOf(again.state, 'meera').decisions[0].reason, answer.reason);
});

test('an invented or unaffordable action is refused', () => {
  const sim = city();
  sim.seek(2 * DAY + 600);
  const answer = {
    who: 'meera',
    choice: 'education',
    next: 'go_home',
    emotion: 'calm',
    source: 'ai',
  };
  assert.ok(!sim.decide({ ...answer, action: 'print_money', reason: 'Why not.' }));
  assert.ok(!sim.decide({ ...answer, choice: 'money', action: 'enrol', reason: 'Why not.' }));
});

test('names a visitor types are only ever text in an exported page', async () => {
  const { compareAt } = await app.load('dashboard/sim/compare.ts');
  const { summaryOf, fileName } = await app.load('dashboard/sim/export.ts');
  const nasty = '<img src=x onerror=alert(1)>';
  const sim = new S.Simulation(S.createWorld(nasty));
  sim.seek(3 * DAY);
  sim.seek(2 * DAY);
  sim.branch({ name: nasty });
  sim.seek(3 * DAY);
  const page = summaryOf(sim.world, compareAt(sim.world, 'A', 'B', 3 * DAY));
  assert.ok(page.includes('&#60;img src=x'));
  assert.doesNotMatch(page, /<img|<script/i);
  assert.match(fileName(sim.world, '../../etc', 'json'), /^[a-z0-9-]+\.json$/);
});

test('without a model, residents answer from their own records', () => {
  const sim = new S.Simulation(storage.demoWorld());
  const say = (q, id = 'aarav') => rules.ruleReply(sim.state, id, q);
  const { savings } = E.agentOf(sim.state, 'aarav');
  assert.match(say('How much money do you have?'), new RegExp(savings.toLocaleString('en-IN')));
  assert.match(say('What is your dream?'), /My goal is to build a successful startup/);
  assert.match(say('Who are your friends?'), /closest to [A-Z]/);
  assert.match(say('What do you remember?'), /from Day \d+/);
  assert.match(say('Purple bicycle?'), /You can ask me about/);
  const kinds = new Set(['work', 'money', 'plans', 'feel', 'friends', ''].map((q) => say(q)));
  assert.equal(kinds.size, 6);
});

test('the interview demo: one snapshot, one payday, with and without the raise', async () => {
  const { compareAt } = await app.load('dashboard/sim/compare.ts');
  const { explain } = await app.load('dashboard/sim/explain.ts');
  const { employersOf, nextPayday } = await app.load('dashboard/sim/policies.ts');
  const sim = new S.Simulation(storage.demoWorld());
  sim.snapshot('Before payday');
  const snapshot = sim.timeline.snapshots.find((s) => s.label === 'Before payday');
  const employer = employersOf(sim.state).find((e) => e.name === 'Northstar Labs').name;
  assert.equal(sim.deal({ type: 'salary', employer, percent: 10 }), null);
  const payday = nextPayday(sim.state.minute);
  sim.skipUntil((state) => state.minute >= payday, 2);
  assert.equal(sim.branch({ name: 'No raise', snapshot, minute: snapshot.minute }), 'B');
  sim.liveOn('B', payday);
  const c = compareAt(sim.world, 'A', 'B', payday);
  const pay = c.diffs.find((d) => d.who === 'aarav' && d.id.startsWith('net:'));
  assert.deepEqual([pay.a, pay.b], ['₹2,493', '₹2,266']);
  assert.ok(explain(sim.world, c, pay).every((s) => s.text));
});
