/** The tour: nine steps, examples the town understands, and a card that keeps out of the way. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

let app, sim, command, steps, card, memory;
before(async () => {
  app = await open();
  sim = await app.load('dashboard/sim/simulation.ts');
  command = await app.load('dashboard/ai/command.ts');
  steps = await app.load('dashboard/tour/steps.ts');
  card = await app.load('dashboard/tour/place.ts');
  memory = await app.load('dashboard/tour/memory.ts');
});
after(() => app.close());

test('nine steps, each with words and something to point at', () => {
  assert.equal(steps.STEPS.length, 9);
  for (const s of steps.STEPS) {
    assert.ok(s.title && s.targets.length, s.title);
    for (const touch of [true, false])
      for (const hiring of [true, false]) assert.ok(s.text({ touch, hiring }).length > 20);
  }
  assert.match(steps.STEPS[2].text({}), /Voice Calling — Coming Soon/);
});

test('every example is understood, whoever it is said to', () => {
  const s = new sim.Simulation(sim.createWorld('Chronoville', 7));
  s.seek(1440 + 720);
  for (const { id } of s.state.agents)
    for (const text of steps.examples(id)) {
      const p = command.parseCommand(text, s.state, id);
      assert.equal(p?.kind, 'task', `${id}: ${text}`);
      assert.notEqual(p.to, id, `${id}: ${text}`);
    }
});

test('the card keeps off what it must, and says when it cannot', () => {
  const view = { w: 400, h: 800 };
  const size = { w: 300, h: 200 };
  const target = { x: 0, y: 500, w: 400, h: 300 };
  const spot = card.place(size, view, [target], [], { x: 200, y: 650 });
  assert.equal(spot.clear, true);
  assert.ok(spot.y + size.h <= target.y && spot.y >= 0 && spot.x >= 0 && spot.x + size.w <= view.w);
  const full = card.place(size, view, [{ x: 0, y: 70, w: 400, h: 730 }], [], { x: 0, y: 0 });
  assert.equal(full.clear, false);
  assert.equal(
    card.place({ w: 300, h: 52 }, view, [{ x: 0, y: 70, w: 400, h: 730 }], [], { x: 0, y: 0 })
      .clear,
    true
  );
});

test('the card stays where it is until something reaches it', () => {
  const view = { w: 1000, h: 800 };
  const size = { w: 300, h: 200 };
  const held = { x: 40, y: 40 };
  const near = { x: 900, y: 700 };
  const kept = card.place(size, view, [{ x: 600, y: 0, w: 400, h: 300 }], [], near, held);
  assert.deepEqual([kept.x, kept.y], [40, 40]);
  const moved = card.place(size, view, [{ x: 0, y: 0, w: 400, h: 300 }], [], near, held);
  assert.ok(moved.clear && (moved.x !== 40 || moved.y !== 40));
});

test('with no storage the tour is simply offered again', () => {
  assert.equal(memory.tourAnswered(), false);
  assert.doesNotThrow(() => memory.answerTour('done'));
});
