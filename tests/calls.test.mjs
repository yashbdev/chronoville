/** Telephone calls: residents ringing each other and the visitor, and the record of it. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, sim, calls, shown;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  calls = await app.load('dashboard/sim/calls.ts');
  shown = await app.load('dashboard/city/calling.ts');
});
after(() => app.close());

const DAY = 1440;
const at = (day, hour, minute = 0) => (day - 1) * DAY + hour * 60 + minute;
const town = (seed = 7) => new sim.Simulation(sim.createWorld('Chronoville', seed));
const PEOPLE = [
  'aarav',
  'anaya',
  'meera',
  'arjun',
  'kabir',
  'riya',
  'dev',
  'zoya',
  'vikram',
  'noor',
  'ishaan',
  'tara',
  'leo',
  'omar',
];
const last = (s) => s.state.calls.at(-1);
const on = (s, id) => s.state.agents.find((a) => a.id === id);
/** Runs the clock as the screen does, until something holds or the minute is reached. */
const play = (s, until, stop) => {
  s.playing = true;
  s.speed = 1;
  let now = 0;
  while (s.state.minute < until && s.playing && !stop?.()) (s.tick(0.25, (now += 250)), 0);
};
const awakeAt = (s, id) => !(on(s, id).kind === 'sleep' && !on(s, id).path);

test('every resident can be rung: answered by day, missed while asleep', () => {
  const s = town();
  s.seek(at(12, 2));
  const night = new Set();
  for (const id of PEOPLE.filter((p) => on(s, p))) {
    if (awakeAt(s, id)) continue;
    assert.ok(s.phone({ do: 'dial', to: id }));
    assert.equal(last(s).outcome, 'missed', id);
    night.add(id);
  }
  assert.ok(night.size > 5);
  const day = town();
  let answered = 0;
  const everyone = day.state.agents.map((a) => a.id);
  for (const [i, id] of everyone.entries()) {
    day.seek(at(2 + i, 19, 30));
    day.phone({ do: 'dial', to: id });
    const call = last(day);
    assert.equal(call.from, 'you');
    assert.equal(call.to, id);
    if (call.answered === undefined) continue;
    answered++;
    assert.equal(on(day, id).phone.with, 'you');
    assert.equal(shown.onThePhone(day, on(day, id), 1).use, 'ear');
    day.seek(day.state.minute + 5);
    day.phone({ do: 'end', id: call.id, about: 'see you soon' });
    assert.equal(last(day).outcome, 'answered');
    assert.equal(last(day).ended - last(day).answered, 5);
    assert.equal(on(day, id).phone, undefined);
    assert.ok(
      on(day, id).memories.some((m) => m.text.includes('see you soon')),
      id
    );
  }
  assert.ok(answered >= everyone.length - 2, `${answered} of ${everyone.length}`);
});

test('a call to the visitor stops the clock, and can be answered, declined or missed', () => {
  const s = town();
  s.say({ who: 'anaya', from: 'you', text: 'hello' });
  assert.deepEqual(s.state.knows, ['anaya']);
  for (const id of ['aarav', 'kabir', 'zoya', 'dev']) s.say({ who: id, from: 'you', text: 'hi' });
  const outcomes = [];
  for (const act of ['answer', 'decline', 'miss', 'leave']) {
    const ringing = () => calls.liveCall(s.state, 'you');
    play(s, s.state.minute + 20 * DAY);
    const call = ringing();
    assert.ok(call, `a call comes before ${act}`);
    assert.equal(call.to, 'you');
    assert.equal(s.playing, false, 'the clock waits');
    assert.equal(s.state.minute, call.minute);
    assert.equal(s.heldFor, call.id);
    if (act === 'leave') {
      s.setPlaying(true);
      play(s, call.minute + calls.RING_YOU + 1);
    } else s.phone({ do: act, id: call.id });
    const now = s.state.calls.find((c) => c.id === call.id);
    if (act === 'answer') {
      assert.equal(s.playing, true);
      assert.equal(on(s, call.from).phone.with, 'you');
      s.say({ who: call.from, from: 'them', text: 'hi there' });
      assert.equal(s.chatsWith(call.from).at(-1).call, call.id);
      assert.equal(shown.onThePhone(s, on(s, call.from), 1).line, 'hi there');
      s.phone({ do: 'end', id: call.id });
    }
    outcomes.push(s.state.calls.find((c) => c.id === call.id).outcome ?? now.outcome);
  }
  assert.deepEqual(outcomes, ['answered', 'declined', 'missed', 'missed']);
});

test('calls stay rare, keep to waking hours, and are about something', () => {
  const s = town();
  for (const id of PEOPLE.slice(0, 8)) s.say({ who: id, from: 'you', text: 'hi' });
  const seen = new Map();
  for (let day = 2; day <= 30; day++) {
    s.seek(day * DAY);
    for (const c of s.state.calls ?? []) seen.set(c.id, c);
  }
  const all = [...seen.values()];
  const yours = all.filter((c) => c.to === 'you');
  const theirs = all.filter((c) => c.to !== 'you' && c.from !== 'you');
  const perDay = (list) => {
    const n = {};
    for (const c of list) n[Math.floor(c.minute / DAY)] = (n[Math.floor(c.minute / DAY)] ?? 0) + 1;
    return Math.max(0, ...Object.values(n));
  };
  assert.ok(yours.length > 3 && perDay(yours) <= calls.YOU_A_DAY, `${yours.length} to you`);
  assert.ok(theirs.length > 10 && perDay(theirs) <= 4, `${theirs.length} in town`);
  for (const c of all) {
    const m = c.minute % DAY;
    assert.ok(m >= 9 * 60 && m <= 21 * 60 + 30, `${c.id} at ${m}`);
    assert.ok(c.gist && c.reason);
  }
  assert.ok((s.state.calls ?? []).length <= 61, 'the record is capped');
  // A meeting comes only of a call that was answered and agreed to.
  const invites = theirs.filter((c) => c.agreed !== undefined);
  assert.ok(invites.length > 0);
  assert.ok(invites.every((c) => c.reason === 'invite' && c.answered !== undefined));
  console.log(
    'calls',
    theirs.length,
    'to you',
    yours.length,
    'agreed meetings',
    invites.length,
    'outcomes',
    [...new Set(all.map((c) => c.outcome))]
  );
});

test('saving, rewinding, replaying and branching keep the same calls', () => {
  const s = town();
  s.say({ who: 'meera', from: 'you', text: 'hi' });
  s.seek(at(3, 19, 30));
  s.phone({ do: 'dial', to: 'meera' });
  const id = last(s).id;
  s.seek(s.state.minute + 4);
  s.phone({ do: 'end', id });
  s.seek(at(6, 12));
  const record = JSON.stringify(s.state.calls);
  const saved = JSON.parse(JSON.stringify(s.world));
  assert.equal(JSON.stringify(new sim.Simulation(saved).state.calls), record);
  s.seek(at(3, 19, 31));
  assert.equal(calls.liveCall(s.state, 'you')?.id, id, 'rewound to the middle of the call');
  assert.equal(s.phone({ do: 'end', id }), false, 'the past is only looked at');
  s.seek(at(6, 12));
  assert.equal(JSON.stringify(s.state.calls), record);
  const child = s.branch({ minute: at(3, 19, 31) });
  assert.ok(child);
  assert.equal(calls.liveCall(s.state, 'you')?.id, id);
  s.phone({ do: 'end', id });
  assert.equal(last(s).ended, at(3, 19, 31));
  s.switchTo('A');
  s.seek(at(6, 12));
  assert.equal(JSON.stringify(s.state.calls), record, 'the first timeline is untouched');
});

test('a city saved before telephones keeps its past without calls in it', () => {
  const s = town();
  s.world.timelines[0].since.phone = Number.MAX_SAFE_INTEGER;
  s.seek(at(6, 12));
  assert.equal(s.state.calls, undefined);
  const saved = JSON.parse(JSON.stringify(s.world));
  delete saved.timelines[0].since.phone;
  saved.minute = s.state.minute;
  const again = new sim.Simulation(saved);
  assert.equal(again.timeline.since.phone, again.timeline.head + 1);
  again.seek(at(4, 12));
  assert.equal(again.state.calls, undefined);
  again.seek(at(12, 12));
  assert.ok(again.state.calls.length > 0);
  assert.ok(again.state.calls.every((c) => c.minute > at(6, 12)));
});

test('a request by telephone is recorded with how it ended', () => {
  const s = town();
  const order = (id, who, to) =>
    s.order({
      start: { id, who, to, action: 'ask', words: 'kaise ho', subject: 'mood', via: 'phone' },
    });
  /** Waits for a time when the one is up and the other is, or is not. */
  const until = (caller, other, up) => {
    while (!awakeAt(s, caller) || awakeAt(s, other) !== up) s.seek(s.state.minute + 10);
  };
  const record = (id) => {
    for (
      let i = 0;
      i < 200 &&
      !s.state.calls?.some((c) => c.task === id && (c.ended ?? c.answered) !== undefined);
      i++
    )
      s.seek(s.state.minute + 1);
    return s.state.calls.find((c) => c.task === id);
  };
  s.seek(at(2, 5));
  until('aarav', 'anaya', false);
  order('t1', 'aarav', 'anaya');
  const missed = record('t1');
  assert.equal(missed.reason, 'order');
  assert.equal(missed.outcome, 'missed');
  s.seek(at(2, 19, 30));
  until('kabir', 'meera', true);
  order('t2', 'kabir', 'meera');
  const second = record('t2');
  assert.ok(second.answered !== undefined || second.outcome, 'picked up, or not');
  // Unanswered by anything on screen, the request is answered by the rules in time.
  s.seek(s.state.minute + 800);
  const done = s.state.calls.find((c) => c.task === 't2');
  assert.ok(done.ended !== undefined, 'it ends');
  assert.equal(on(s, 'meera').phone?.task === 't2', false);
});

/* --------------------------- Calls asked for by you ------------------------ */

const waiting = (s) => (s.state.callbacks ?? []).filter((p) => p.status === 'waiting');
const promised = (s) => (s.state.calls ?? []).filter((c) => c.reason === 'promised');

test('a call asked for later rings at that minute, once, and not before', () => {
  const s = town();
  s.seek(at(2, 15));
  s.phone({ do: 'later', who: 'aarav', at: s.state.minute + 5 });
  assert.equal(waiting(s).length, 1);
  assert.equal(promised(s).length, 0);
  play(s, at(2, 15, 4));
  assert.equal(promised(s).length, 0);
  play(s, at(2, 16), () => promised(s).length > 0);
  const call = promised(s)[0];
  assert.equal(call.from, 'aarav');
  assert.equal(call.to, 'you');
  assert.equal(call.minute, at(2, 15, 5));
  // The town waits while it rings, then goes on once answered.
  assert.equal(s.heldFor, call.id);
  s.phone({ do: 'answer', id: call.id });
  s.phone({ do: 'end', id: call.id });
  play(s, at(2, 18));
  assert.equal(promised(s).length, 1);
  assert.equal(waiting(s).length, 0);
});

test('asking again moves the call, a reminder carries its note, and it can be called off', () => {
  const s = town();
  s.seek(at(2, 15));
  s.phone({ do: 'later', who: 'meera', at: at(2, 16) });
  s.phone({ do: 'later', who: 'meera', at: at(2, 17) });
  assert.deepEqual(
    waiting(s).map((p) => p.at),
    [at(2, 17)]
  );
  s.phone({ do: 'later', who: 'meera', at: at(2, 18), note: 'take the medicine' });
  assert.equal(waiting(s).length, 2);
  s.phone({ do: 'drop', who: 'meera' });
  assert.equal(waiting(s).length, 0);
  s.phone({ do: 'later', who: 'riya', at: at(2, 15, 2), note: 'take the medicine' });
  play(s, at(2, 16), () => promised(s).length > 0);
  assert.match(promised(s)[0].gist, /take the medicine/);
});

test('a promised call waits for the caller to wake and for your line to be free', () => {
  const s = town();
  s.seek(at(12, 2));
  const sleeper = s.state.agents.find((a) => !awakeAt(s, a.id)).id;
  s.phone({ do: 'later', who: sleeper, at: s.state.minute });
  assert.equal(promised(s).length, 0);
  play(s, at(12, 14), () => promised(s).length > 0);
  assert.equal(promised(s).length, 1);
  assert.ok(promised(s)[0].minute > at(12, 2));
});

test('a promise is kept by a save, undone by rewinding, and stays in its own timeline', () => {
  const s = town();
  s.seek(at(2, 15));
  s.phone({ do: 'later', who: 'aarav', at: at(2, 17) });
  const saved = new sim.Simulation(structuredClone(s.world));
  assert.deepEqual(saved.state.callbacks, s.state.callbacks);
  play(saved, at(2, 18), () => promised(saved).length > 0);
  assert.equal(promised(saved)[0].minute, at(2, 17));

  const other = s.branch();
  s.phone({ do: 'drop' });
  assert.equal(waiting(s).length, 0);
  s.switchTo('A');
  assert.equal(waiting(s).length, 1);
  s.switchTo(other);
  assert.equal(waiting(s).length, 0);
  s.visit('A', at(2, 14));
  assert.equal((s.state.callbacks ?? []).length, 0);
});

test('every resident can be asked to ring, and each does', () => {
  const s = town();
  s.seek(at(2, 15));
  const ids = s.state.agents.map((a) => a.id);
  for (const id of ids) {
    s.phone({ do: 'later', who: id, at: s.state.minute + 1 });
    play(s, s.state.minute + 600, () => promised(s).some((c) => c.from === id));
    const call = promised(s).find((c) => c.from === id);
    assert.ok(call, id);
    s.phone({ do: 'answer', id: call.id });
    s.phone({ do: 'end', id: call.id });
  }
});

test('a walk turned back inside its own doorway can still be drawn', async () => {
  const walk = await app.load('dashboard/city/walk.ts');
  const s = town();
  s.seek(at(3, 13));
  // In at the grocery, out to the kerb and straight back: what calling an errand off can leave.
  Object.assign(on(s, 'kabir'), { path: [81, 80, 81], walked: 0, at: 81, inside: true });
  for (const f of [0, 0.5]) assert.ok(walk.survey(s.state, f, () => 0));
});
