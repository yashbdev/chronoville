/** Requests made in chat: understanding them, walking, asking, answering and going back. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, command, sim, tasks, people, places, ai;
before(async () => {
  app = await open();
  command = await app.load('dashboard/ai/command.ts');
  sim = await app.load('dashboard/sim/simulation.ts');
  tasks = await app.load('dashboard/sim/tasks.ts');
  people = await app.load('data/people.ts');
  places = await app.load('dashboard/sim/places.ts');
  ai = await app.load('dashboard/ai/service.ts');
});
after(() => app.close());

const DAY = 1440;
/** A town at a given hour of a day. */
function town(hour = 10, day = 2) {
  const s = new sim.Simulation(sim.createWorld('Chronoville', 7));
  s.seek((day - 1) * DAY + hour * 60);
  return s;
}
const read = (s, text, who = 'aarav') => command.parseCommand(text, s.state, who);
/** Lives the town on, answering by the rules, until nothing is left to do. */
async function live(s, service, limit = 600) {
  const seen = new Set();
  for (let i = 0; i < limit; i++) {
    for (const t of s.state.tasks ?? []) {
      if (tasks.isActive(t)) seen.add(t.status);
      if (t.ready) await service.answer(t.id);
    }
    if (!(s.state.tasks ?? []).some(tasks.isActive)) break;
    s.seek(s.state.minute + 1);
  }
  return seen;
}

test('the main request is understood in all three languages, mistakes and all', () => {
  const s = town();
  for (const text of [
    'Meera ke paas jao aur usse pucho kya tum mere saath job karogi?',
    'meera ke pas jaao or usse puchho kya tum mere sath job karogi',
    'मीरा के पास जाओ और उससे पूछो क्या तुम मेरे साथ जॉब करोगी?',
    'Go to Meera and ask her if she would work with me',
    'please ask Meeraa whether she wants a job with me',
  ]) {
    const p = read(s, text);
    assert.equal(p?.action, 'ask', text);
    assert.equal(p.to, 'meera', text);
    assert.equal(p.subject, 'job', text);
    assert.ok(p.words.length > 5, text);
  }
  assert.equal(
    read(s, 'Meera ke paas jao aur usse pucho kya tum mere saath job karogi?').words,
    'kya tum mere saath job karogi?'
  );
});

test('every resident and every place can be named', () => {
  const s = town();
  for (const { id } of s.state.agents) {
    if (id === 'aarav') continue;
    const name = people.personById(id).name;
    for (const text of [`go to ${name}`, `${name} ke paas jao`, `talk to ${name}`]) {
      const p = read(s, text);
      assert.equal(p?.to, id, text);
    }
  }
  for (const place of places.PLACES) {
    const p = read(s, `go to ${place.name}`);
    assert.equal(p?.place, place.id, place.name);
  }
  for (const [text, place] of [
    ['coofe shop jao', 'cafe'],
    ['coffe shop chalo', 'cafe'],
    ['कॉफ़ी शॉप जाओ', 'cafe'],
    ['hosptial jao', 'hospital'],
    ['go to the univercity', 'university'],
    ['garden me jao', 'garden'],
    ['Meera ke ghar jao', 'home2'],
  ])
    assert.equal(read(s, text)?.place, place, text);
  for (const text of ['go home', 'ghar jao', 'घर जाओ', 'return home please'])
    assert.equal(read(s, text)?.action, 'home', text);
  for (const text of ['cancel', 'ruk jao', 'rehne do', 'रुक जाओ', 'stop the task'])
    assert.equal(read(s, text)?.kind, 'cancel', text);
  assert.equal(read(s, 'invite Meera for coffee')?.action, 'invite');
  assert.equal(read(s, 'मीरा को कॉफ़ी के लिए बुलाओ')?.action, 'invite');
  assert.equal(read(s, 'ishan se baat karo')?.action, 'talk');
  assert.equal(read(s, 'Kabir ko lunch ke liye bulao')?.subject, 'lunch');
  assert.equal(read(s, 'tell Dev that I will be late')?.words, 'I will be late');
  assert.equal(read(s, 'Riya ko bolo ki main late aaunga')?.action, 'tell');
});

test('ordinary conversation is left as conversation', () => {
  const s = town();
  for (const text of [
    'hi',
    'how are you?',
    'what is your goal?',
    'tell me about Meera',
    'can you tell me where you work?',
    'talk to me',
    'mujhe batao Meera kaisi hai',
    'do you talk to Meera often?',
    'tum kahan jate ho?',
    'tumne Meera se kya pucha?',
    'where do you go after work?',
    'I love the garden',
    'tera ghar kahan hai',
    'I will go to the cafe',
    'Can you see the fountain from your home?',
  ])
    assert.equal(read(s, text), null, text);
});

test('asking walks there, gets an independent answer and goes back to the day', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const money = s.state.agents.map((a) => [a.savings, a.employed, a.income]);
  await service.talk('aarav', 'Meera ke paas jao aur usse pucho kya tum mere saath job karogi?');
  const [task] = s.state.tasks;
  assert.equal(task.to, 'meera');
  const seen = await live(s, service);
  const done = s.state.tasks[0];
  assert.ok(['completed', 'declined'].includes(done.status), `${done.status}: ${done.note}`);
  assert.ok(seen.has('walking') && seen.has('talking'), [...seen].join());
  assert.ok(done.ask && done.reply && done.verdict, done.note);
  const meera = s.state.agents.find((a) => a.id === 'meera');
  assert.ok(meera.memories.some((m) => m.text.includes('asked me')));
  assert.ok(s.timeline.log.some((e) => e.text.startsWith('Meera to Aarav')));
  assert.equal(s.conversations()[0].id, done.id);
  // Words change no job or money.
  const [a, m] = [s.state.agents[0], meera];
  assert.deepEqual([a.employed, a.income], money[0].slice(1));
  assert.deepEqual([m.employed, m.income], money[1].slice(1));
  assert.ok(s.state.agents.every((x) => !x.task));
  s.seek(s.state.minute + 300);
  assert.ok(s.state.agents.every((x) => !x.task && x.talk?.id !== done.id));

  // Replaying the recorded commands gives the same town.
  const again = new sim.Simulation(structuredClone({ ...s.world, minute: s.state.minute }));
  again.timeline.snapshots.splice(1);
  again.seek(s.state.minute);
  assert.deepEqual(again.state.tasks, s.state.tasks);
  assert.deepEqual(again.state.agents, s.state.agents);
});

test('requests to every resident end, and nobody is left waiting', async () => {
  const outcomes = {};
  const base = town();
  for (const { id } of base.state.agents) {
    if (id === 'aarav') continue;
    const s = town(11);
    const service = new ai.AiService(s, 'rules');
    await service.talk('aarav', `ask ${people.personById(id).name} if they will work with me`);
    await live(s, service, 1500);
    const t = s.state.tasks[0];
    assert.ok(!tasks.isActive(t), `${id}: ${t.status} ${t.note}`);
    outcomes[id] = t.verdict ?? t.note;
  }
  assert.ok(new Set(Object.values(outcomes)).size > 1, JSON.stringify(outcomes));
});

test('travel, coffee, cancelling and unavailable people', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  await service.talk('aarav', 'coofe shop jao');
  await live(s, service);
  assert.equal(s.state.tasks.at(-1).status, 'completed', s.state.tasks.at(-1).note);
  assert.equal(s.state.agents[0].place, 'cafe');

  await service.talk('aarav', 'go to the university');
  s.seek(s.state.minute + 3);
  await service.talk('aarav', 'cancel');
  assert.equal(s.state.tasks.at(-1).status, 'cancelled');
  assert.ok(s.state.agents.every((a) => !a.task));

  // At night the other person is asleep: the walk still happens, and the reason is given.
  const night = town(23);
  const late = new ai.AiService(night, 'rules');
  await late.talk('aarav', 'Meera se baat karo');
  await live(night, late, 2000);
  assert.ok(!tasks.isActive(night.state.tasks[0]), night.state.tasks[0].note);

  // A yes to coffee takes both of them to the café.
  let went = false;
  for (const name of ['Dev', 'Anaya', 'Vikram', 'Meera', 'Kabir', 'Riya', 'Tara', 'Ishaan']) {
    const day = town(19);
    const out = new ai.AiService(day, 'rules');
    await out.talk('aarav', `invite ${name} for coffee`);
    await live(day, out, 900);
    const t = day.state.tasks[0];
    if (t.verdict === 'accept') {
      assert.match(t.note, /coffee/, t.note);
      went = true;
      break;
    }
  }
  assert.ok(went, 'nobody accepted coffee');
});

test('a request made while they sleep waits for morning and is then carried out', async () => {
  const s = town(2);
  const service = new ai.AiService(s, 'rules');
  await service.talk('aarav', 'go to the garden');
  assert.equal(s.state.tasks[0].status, 'waiting');
  await live(s, service, 900);
  assert.equal(s.state.tasks[0].status, 'completed', s.state.tasks[0].note);
});

test('love, work, business and a meal are told apart, and doubt is asked about', () => {
  const s = town();
  for (const [text, action, subject] of [
    ['Anaya ko purpose karo', 'propose', 'romance'],
    ['Riya ko propose karo', 'propose', 'romance'],
    ['kabir se shaadi ke liye pucho', 'propose', 'romance'],
    ['Meera ko job offer do', 'ask', 'job'],
    ['Meera ko business proposal do', 'pitch', 'business'],
    ['invite Meera for coffee', 'invite', 'coffee'],
    ['Meera se dosti karo', 'befriend', 'general'],
    ['Meera ko sorry bolo', 'reconcile', 'general'],
    ['break up with Anaya', 'breakup', 'romance'],
  ]) {
    const p = read(s, text);
    assert.deepEqual([p?.action, p?.subject], [action, subject], text);
  }
  assert.deepEqual(read(s, 'Anaya ko proposal do'), {
    kind: 'clarify',
    about: 'what',
    to: 'anaya',
  });
  assert.equal(read(s, 'propose karo')?.about, 'who');
  assert.equal(
    command.parseCommand('usko bolo main milna chahta hoon', s.state, 'aarav', 'meera').to,
    'meera'
  );
  for (const text of [
    'Tum mujhe pasand karte ho?',
    'Kal tumne Meera se kya baat ki thi?',
    'what is your purpose?',
  ])
    assert.equal(read(s, text), null, text);
  assert.equal(read(s, 'shaam ko cafe jao').when, 'evening');
  assert.equal(read(s, 'tell Meera I will see her in the evening').when, undefined);
  assert.deepEqual(read(s, 'Agar busy ho toh shaam ko chale jaana'), {
    kind: 'later',
    when: 'evening',
    ifBusy: true,
  });
});

test('the past is only what was recorded, and a made-up past is not repeated', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  const last = () => s.chatsWith('aarav').at(-1).text;
  await service.talk('aarav', 'Kal tumne Meera se kya baat ki thi?');
  assert.match(last(), /koi baat nahi/);
  await service.talk('aarav', 'did you talk to Meera yesterday?');
  assert.match(last(), /no record/);
  await service.talk('aarav', 'Riya ko jante ho?');
  assert.match(last(), /mulaqat nahi/);
  await service.talk('aarav', 'ask Meera if she will work with me');
  await live(s, service);
  const reply = s.state.tasks[0].reply;
  await service.talk('aarav', 'what did Meera say?');
  assert.ok(last().includes(reply), last());
});

test('nobody is made to love: strangers wait, a no is respected, closeness can be a yes', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  await service.talk('aarav', 'Riya ko propose karo');
  assert.equal(s.state.tasks[0].status, 'declined');
  assert.match(s.state.tasks[0].note, /Riya ko main theek se jaanta bhi nahi/);
  await service.talk('aarav', 'Anaya ko purpose karo');
  await live(s, service);
  const first = s.state.tasks.at(-1);
  assert.equal(first.action, 'propose');
  assert.ok(['decline', 'postpone'].includes(first.verdict), 'no yes without closeness');
  assert.equal(s.state.couples, undefined);
  if (first.verdict === 'decline') {
    await service.talk('aarav', 'Anaya ko purpose karo');
    assert.match(s.state.tasks.at(-1).note, /thoda waqt doonga/);
  }

  // Two people who have grown close may say yes, and are then together until one of them ends it.
  let together = false;
  for (let seed = 1; seed <= 12 && !together; seed++) {
    const t = new sim.Simulation(sim.createWorld('Chronoville', 7));
    // Set at the start of their history, so that moving the clock keeps it.
    t.timeline.snapshots[0].state.ties['aarav:anaya'] = {
      friendship: 90,
      trust: 85,
      familiarity: 80,
      conflict: 0,
      count: 6,
      last: null,
      shared: [],
    };
    t.seek(DAY + 10 * 60 + seed * 3);
    const svc = new ai.AiService(t, 'rules');
    await svc.talk('aarav', 'Anaya ko purpose karo');
    await live(t, svc);
    if (t.state.couples?.length) {
      together = true;
      await svc.talk('aarav', 'Riya ko propose karo');
      assert.match(t.state.tasks.at(-1).note, /Main Anaya ke saath hoon/);
    }
  }
  assert.ok(together, 'closeness never led to a yes');
});

test('busy now, going in the evening', async () => {
  const s = town();
  const service = new ai.AiService(s, 'rules');
  await service.talk('aarav', 'shaam ko cafe jao');
  assert.equal(s.state.tasks[0].status, 'waiting');
  assert.match(s.state.tasks[0].note, /06:30 PM/);
  await service.talk('aarav', 'cancel');
  await service.talk('aarav', 'Meera se baat karo');
  await service.talk('aarav', 'Agar busy ho toh shaam ko chale jaana');
  await live(s, service, 1500);
  const met = s.state.tasks.at(-1);
  assert.equal(met.status, 'completed', met.note);
  assert.equal(met.after % DAY, 18 * 60 + 30, 'she was at work, so he went back in the evening');
});

test('a model’s account of something that never happened does not get through', async () => {
  const records = await app.load('dashboard/ai/records.ts');
  for (const line of [
    'I already asked Anaya yesterday. She said she’d love to work with me.',
    'I just finished catching up with Dev.',
    'Meera told me she is moving.',
    'Maine usse pehle hi pucha tha.',
  ])
    assert.ok(records.claimsAnEvent(line), line);
  for (const line of [
    'Haan, bilkul. Mujhe accha lagega.',
    'I would like to see Meera soon.',
    'I am doing well.',
  ])
    assert.ok(!records.claimsAnEvent(line), line);
  for (const line of ['ek joke sunao', 'aaj tumhara din kaisa tha?', 'Tum mujhe pasand karte ho?'])
    assert.equal(command.langOf(line), 'hinglish', line);
  assert.equal(command.langOf('what is your main goal?'), 'en');
});

test('an answer may not contradict its own verdict, and feelings are not invented', async () => {
  const answers = await app.load('dashboard/ai/task.ts');
  const records = await app.load('dashboard/ai/records.ts');
  const s = town();
  const task = { id: 't1', who: 'aarav', action: 'propose', to: 'anaya', subject: 'romance' };
  const say = (reply, verdict) =>
    answers.validateAnswer(s.state, JSON.stringify({ ask: '', reply, verdict }), task);
  assert.equal(say('Haan, par abhi padhai chal rahi hai.', 'postpone'), null);
  assert.equal(say('Yes, I would love that.', 'decline'), null);
  assert.ok(say('Mujhe thoda waqt chahiye.', 'postpone'));
  assert.ok(say('Nahi yaar, abhi nahi.', 'decline'));
  for (const line of ['Tum mujhe pasand karte ho?', 'do you like me?', 'क्या तुम मुझे पसंद करते हो?'])
    assert.ok(records.asksFeelings(line), line);
  assert.ok(!records.asksFeelings('mujhe Meera ke paas le chalo'));
});

test('stacking speech bubbles ends, whatever the rounding', async () => {
  const { stack } = await app.load('dashboard/city/labels.ts');
  // Above the top of the view, where lifting by one bubble can measure a hair under one bubble.
  const heights = Array.from({ length: 4000 }, (_, i) => -100 + i * 0.0137);
  const rounded = heights.filter((y) => y - (y - 40) < 40);
  assert.ok(rounded.length > 0, 'the case the loop froze on');
  for (const y of rounded) {
    const shown = [{ x: 0, y, half: 50, text: 'one' }];
    assert.equal(stack(shown, 0, y, 50, 'two'), y - 40);
    assert.equal(stack(shown, 0, y, 50, 'one'), null);
  }
});

test('only questions about what happened are answered from the record', async () => {
  const records = await app.load('dashboard/ai/records.ts');
  for (const line of [
    'did you talk to Meera?',
    'have you ever met Dev?',
    'did you already meet Vikram last week?',
    'what did she say?',
    'Kal tumne Meera se kya baat ki thi?',
    'Aaj Meera se kya baat hui?',
  ])
    assert.ok(records.asksThePast(line), line);
  for (const line of [
    'How much money have you saved?',
    'did you sleep well?',
    'have you any plans?',
    'kal kya karoge?',
    'kal baat karenge',
  ])
    assert.ok(!records.asksThePast(line), line);
});
