/** Residents' own lives: plans, promises, romance, and that none of it rewrites a saved past. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, sim, bonds;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  bonds = await app.load('dashboard/sim/bonds.ts');
});
after(() => app.close());

const DAY = 1440;
const town = (seed = 7) => new sim.Simulation(sim.createWorld('Chronoville', seed));
const count = (list, key) => list.reduce((n, x) => ((n[key(x)] = (n[key(x)] ?? 0) + 1), n), {});

test('forty days of daily life: plans are made and kept, nobody is stuck or worn down', () => {
  const s = town();
  const seen = new Map();
  const began = performance.now();
  for (let day = 2; day <= 40; day++) {
    s.seek(day * DAY);
    for (const p of s.state.plans ?? []) seen.set(p.id, structuredClone(p));
  }
  const ms = performance.now() - began;
  const plans = [...seen.values()];
  console.log(
    'plans',
    count(plans, (p) => `${p.kind}:${p.status}`)
  );
  console.log('couples', s.state.couples ?? [], 'ms per day', Math.round(ms / 39));
  const done = plans.filter((p) => p.status === 'done').length;
  assert.ok(done > plans.length * 0.6, `${done} of ${plans.length} kept`);
  assert.ok(plans.some((p) => p.kind === 'coffee' && p.status === 'done'));
  assert.ok(plans.some((p) => p.kind === 'pastime' && p.status === 'done'));
  for (const a of s.state.agents) {
    assert.ok(
      a.energy > 10 && a.happiness > 25 && a.savings > 0,
      `${a.id} ${a.energy} ${a.savings}`
    );
    assert.ok(!a.detour || a.detour.until > s.state.minute);
  }
  // Nobody has two partners.
  const open = (s.state.couples ?? []).filter((c) => c.ended === undefined);
  const taken = open.flatMap((c) => [c.a, c.b]);
  assert.equal(new Set(taken).size, taken.length);
});

test('the same seed lives the same life, and looking back changes nothing', () => {
  const a = town();
  const b = town();
  a.seek(12 * DAY);
  b.seek(12 * DAY);
  const shape = (s) =>
    JSON.stringify([s.state.plans, s.state.ties, s.state.couples, s.state.agents.map((x) => x.at)]);
  assert.equal(shape(a), shape(b));
  const log = a.timeline.log.length;
  const now = shape(a);
  a.seek(3 * DAY + 600);
  a.seek(12 * DAY);
  assert.equal(shape(a), now);
  assert.equal(a.timeline.log.length, log);
});

test('a city saved before this keeps its past, and begins its own life from there', () => {
  const s = town();
  s.world.timelines[0].since.life = undefined;
  // Lived without it, as an old save was.
  s.world.timelines[0].since.life = Number.MAX_SAFE_INTEGER;
  s.seek(6 * DAY);
  assert.equal(s.state.plans, undefined);
  const past = JSON.stringify(s.timeline.log);
  const saved = JSON.parse(JSON.stringify(s.world));
  delete saved.timelines[0].since.life;
  saved.minute = s.state.minute;
  const again = new sim.Simulation(saved);
  assert.equal(again.timeline.since.life, again.timeline.head + 1);
  assert.equal(JSON.stringify(again.timeline.log), past);
  again.seek(9 * DAY);
  assert.ok((again.state.plans ?? []).every((p) => p.made >= 6 * DAY));
  assert.ok((again.state.plans ?? []).length > 0);
  assert.equal(JSON.stringify(again.timeline.log.slice(0, JSON.parse(past).length)), past);
});

/** A city lived as before residents had lives of their own, saved, and opened again. */
const reopened = (minute, act) => {
  const s = town();
  s.world.timelines[0].since.life = Number.MAX_SAFE_INTEGER;
  s.seek(minute);
  act?.(s);
  const saved = JSON.parse(JSON.stringify(s.world));
  delete saved.timelines[0].since.life;
  saved.minute = s.state.minute;
  return { old: s, again: new sim.Simulation(saved) };
};
const lived = (s) => JSON.stringify([{ ...s.state, since: undefined }, s.timeline.log]);

test('a city saved at the planning minute is not given plans for it', () => {
  const { old, again } = reopened(5 * DAY + 7 * 60 + 30);
  assert.equal(lived(again), lived(old));
});

test('a talk at the saved minute is replayed as it happened, with no new mood', () => {
  const { old, again } = reopened(5 * DAY + 600, (s) => {
    const ids = s.state.agents.map((a) => a.id);
    const talk = { id: 't1', topic: 'career', tone: 'positive', lines: [], source: 'rules' };
    for (let i = 0; i < 3000; i++) {
      if (ids.some((a) => ids.some((b) => s.talk({ ...talk, with: [a, b] })))) return;
      s.seek(s.state.minute + 1);
    }
    assert.fail('nobody could talk');
  });
  assert.equal(lived(again), lived(old));
});

test('teachers do not court students, and a no is respected', () => {
  const s = town();
  assert.equal(bonds.romantic(s.state, 'ishaan', 'anaya'), false);
  assert.equal(bonds.romantic(s.state, 'aarav', 'vikram'), false);
});

test('feelings show in the body, and fade', async () => {
  const { carriageOf, EVERYDAY } = await app.load('dashboard/city/mood.ts');
  const s = town();
  const a = s.state.agents[0];
  const at = (emotion, strength = 1) => carriageOf({ emotion, strength }, 10, 1.9);
  assert.ok(at('sad').pitch > 0.2 && at('sad').tempo < 1 && at('sad').spirits < 0);
  assert.ok(at('excited').pitch < 0 && at('excited').tempo > 1.3 && at('excited').hands > 1);
  assert.ok(at('angry').anger === 1 && at('angry').lean > 0);
  assert.ok(at('sad', 0.1).pitch < at('sad', 1).pitch);
  assert.deepEqual(carriageOf(null, 3), EVERYDAY);
  bonds.feel(s.state, a, 'angry');
  assert.equal(bonds.moodOf(a, s.state.minute).strength, 1);
  assert.ok(bonds.moodOf(a, s.state.minute + 120).strength < 0.6);
  assert.equal(bonds.moodOf(a, s.state.minute + 5 * 60), null);
});

test('plans are told from the record, in the visitor’s language', async () => {
  const ai = await app.load('dashboard/ai/service.ts');
  const s = town();
  s.seek(DAY * 3 + 8 * 60);
  const service = new ai.AiService(s, 'rules');
  const who = s.state.plans.find((p) => p.status === 'planned').who;
  const last = () => s.chatsWith(who).at(-1).text;
  // Spoken as a person would say it: no list, no stamped times.
  await service.talk(who, 'what are your plans today?');
  assert.match(last(), /going to|I am seeing|I mean to|Nothing fixed/);
  await service.talk(who, 'aaj kya plan hai?');
  assert.match(last(), /plan|milna|baat/);
  assert.doesNotMatch(last(), /\d\d:\d\d [AP]M|—/);
  await service.talk(who, 'आज क्या करोगे?');
  assert.match(last(), /[\u0900-\u097f]/);
  await service.talk(who, 'why did you cancel?');
  assert.match(last(), /not moved or called off/);
});

test('Devanagari is answered in Devanagari, and each person begins in their own way', async () => {
  const task = await app.load('dashboard/ai/task.ts');
  const s = town();
  const ask = {
    id: 't1',
    who: 'aarav',
    action: 'invite',
    to: 'meera',
    subject: 'coffee',
    lang: 'hi',
    words: '',
  };
  const talk = task.ruleAnswer(s.state, ask);
  for (const line of talk.lines) assert.ok(task.inLanguage(line.text, 'hi'), line.text);
  const spoken = new Set();
  for (let m = 0; m < 60; m++) {
    s.state.minute += 1;
    spoken.add(task.ruleAnswer(s.state, { ...ask, lang: 'en' }).lines[1].text);
  }
  assert.ok(
    [...spoken].some((x) => x.startsWith('Honestly.')),
    [...spoken].join('|')
  );
  assert.equal(task.inLanguage('Haan, zaroor', 'hi'), false);
});

test('“Dev ko bhi” repeats the last request with somebody else', async () => {
  const command = await app.load('dashboard/ai/command.ts');
  const s = town();
  const before = { action: 'invite', to: 'meera', words: '', subject: 'coffee' };
  for (const line of ['Dev ko bhi', 'same with Dev', 'what about Dev?', 'देव को भी'])
    assert.equal(command.sameAgain(line, s.state, 'aarav', before)?.to, 'dev', line);
  assert.equal(command.sameAgain('tell me more about the garden', s.state, 'aarav', before), null);
  assert.equal(
    command.sameAgain('wahan jao', s.state, 'aarav', { ...before, to: undefined, place: 'cafe' })
      ?.place,
    'cafe'
  );
});

/** A town that two of the four newcomers have moved into. Two towns cover all fourteen. */
function grown(a, b, seed = 7) {
  const s = town(seed);
  s.seek(2 * DAY + 10 * 60);
  assert.equal(s.deal({ type: 'arrive', who: a, flat: 'home1-3' }), null);
  assert.equal(s.deal({ type: 'arrive', who: b, flat: 'home3-3' }), null);
  s.seek(4 * DAY + 11 * 60);
  return s;
}
const PAIRS = [
  ['noor', 'leo'],
  ['zoya', 'omar'],
];

test('all fourteen residents take requests, answer them and are let go again', async () => {
  const ai = await app.load('dashboard/ai/service.ts');
  const tasks = await app.load('dashboard/sim/tasks.ts');
  const people = await app.load('data/people.ts');
  const covered = new Set();
  const lines = [
    (to) => `${to} se baat karo`,
    (to) => `invite ${to} for coffee`,
    (to) => `${to} ke paas jao aur usse pucho kya haal hai`,
  ];
  for (const [a, b] of PAIRS) {
    const s = grown(a, b);
    const service = new ai.AiService(s, 'rules');
    const ids = s.state.agents.map((x) => x.id);
    for (let i = 0; i < ids.length; i++) {
      const who = ids[i];
      const to = ids[(i + 1) % ids.length];
      s.seek((Math.floor(s.state.minute / DAY) + 1) * DAY + 11 * 60);
      await service.talk(who, lines[i % 3](people.personById(to).name));
      const task = s.state.tasks.at(-1);
      assert.deepEqual([task.who, task.to], [who, to], who);
      for (let m = 0; m < 900 && tasks.isActive(tasks.taskById(s.state, task.id)); m++) {
        if (tasks.taskById(s.state, task.id).ready) await service.answer(task.id);
        s.seek(s.state.minute + 1);
      }
      const end = tasks.taskById(s.state, task.id);
      assert.ok(
        ['completed', 'declined'].includes(end.status),
        `${who}: ${end.status} ${end.note}`
      );
      assert.ok(
        s.state.agents.every((x) => x.task !== task.id),
        who
      );
      covered.add(who);
    }
  }
  assert.equal(covered.size, 14, [...covered].join());
});

test('a hundred and twenty days: records stay bounded and the town stays well', () => {
  for (const [a, b] of PAIRS) {
    const s = grown(a, b, 23);
    const began = performance.now();
    s.seek(124 * DAY);
    const perDay = (performance.now() - began) / 120;
    const { plans, couples = [], agents } = s.state;
    console.log(
      a,
      b,
      'ms/day',
      Math.round(perDay),
      'plans kept',
      plans.length,
      'couples',
      couples.length,
      'parted',
      couples.filter((c) => c.ended !== undefined).length,
      'save KB',
      Math.round(JSON.stringify(s.world).length / 1024)
    );
    assert.ok(plans.length <= 90 && perDay < 250);
    assert.ok(plans.filter((p) => p.status === 'going' || p.status === 'there').length <= 14);
    for (const x of agents) {
      assert.ok(x.energy > 10 && x.happiness > 25, `${x.id} ${x.energy} ${x.happiness}`);
      assert.ok(x.savings > 0, `${x.id} ${x.savings}`);
      assert.ok(x.memories.length < 200, `${x.id} ${x.memories.length}`);
    }
    const open = couples.filter((c) => c.ended === undefined).flatMap((c) => [c.a, c.b]);
    assert.equal(new Set(open).size, open.length);
    // Nobody asks again what was just refused.
    const proposals = s.timeline.log.filter((e) => /Would you be with me/.test(e.text));
    assert.ok(proposals.length < 40, String(proposals.length));
  }
});

test('save, rebuild and branches keep the life that was lived', () => {
  const s = grown('noor', 'leo');
  s.seek(20 * DAY + 13 * 60);
  const now = JSON.stringify(s.state);
  const log = JSON.stringify(s.timeline.log);
  const stored = JSON.parse(JSON.stringify(s.world));
  assert.equal(JSON.stringify(new sim.Simulation(structuredClone(stored)).state), now, 'reload');
  const rebuilt = new sim.Simulation(sim.relive({ ...structuredClone(stored), rules: 0 }));
  assert.equal(JSON.stringify(rebuilt.state), now, 'rebuild from seed and commands');
  assert.equal(JSON.stringify(rebuilt.timeline.log), log);
  s.seek(10 * DAY + 777);
  // A branch numbers its own transactions from here on, and differs in nothing else.
  const lived = () => JSON.stringify({ ...s.state, lines: null });
  const then = lived();
  const id = s.branch();
  assert.ok(id);
  assert.equal(lived(), then, 'the branch begins where it was taken');
  s.seek(16 * DAY);
  s.visit('A', 20 * DAY + 13 * 60);
  assert.equal(JSON.stringify(s.state), now, 'the first timeline is untouched');
});

test('in Hindi and Hinglish the model decides and correct written lines say it', async () => {
  const task = await app.load('dashboard/ai/task.ts');
  const s = town();
  const ask = {
    id: 't1',
    who: 'aarav',
    action: 'invite',
    to: 'meera',
    subject: 'coffee',
    lang: 'hinglish',
    words: '',
  };
  const muddled = JSON.stringify({
    ask: '',
    reply: 'Haan, ek chhota sa baat karo saath mein hai',
    verdict: 'accept',
  });
  const talk = task.validateAnswer(s.state, muddled, ask);
  assert.equal(talk.task.verdict, 'accept');
  assert.doesNotMatch(talk.lines[1].text, /chhota sa baat/);
  const open = { ...ask, action: 'ask', subject: 'goal' };
  const own = JSON.stringify({
    ask: '',
    reply: 'Mujhe ek health class chalani hai.',
    verdict: 'answer',
  });
  assert.equal(
    task.validateAnswer(s.state, own, open).lines[1].text,
    'Mujhe ek health class chalani hai.'
  );
});
