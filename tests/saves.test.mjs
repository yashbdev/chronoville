/** Saves that are whole, older or damaged. */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';

const DAY = 1440;
const text = JSON.stringify;
let app, S, storage;
before(async () => {
  app = await open();
  S = await app.load('dashboard/sim/simulation.ts');
  storage = await app.load('dashboard/sim/storage.ts');
});
after(() => app.close());

function lived() {
  const sim = new S.Simulation(storage.demoWorld());
  sim.seek(8 * DAY);
  sim.snapshot('Before the change');
  sim.branch({ name: 'Another way' });
  sim.seek(12 * DAY);
  return sim;
}

test('a whole save opens as it was, under its own id', () => {
  const sim = lived();
  const kept = structuredClone(sim.world);
  const { world, rebuilt } = storage.restore(kept);
  assert.equal(rebuilt, false);
  assert.equal(world.id, sim.world.id);
  assert.equal(text(new S.Simulation(world).state), text(sim.state));
});

for (const [what, harm] of [
  ['snapshots lost', (t) => delete t.snapshots],
  ['snapshots emptied', (t) => (t.snapshots = [])],
  ['a snapshot without its city', (t) => (t.snapshots[1].state = null)],
  ['residents missing from a snapshot', (t) => delete t.snapshots.at(-1).state.agents],
  ['the record of events lost', (t) => (t.log = null)],
])
  test(`${what}: rebuilt from its commands, exactly`, () => {
    const sim = lived();
    const kept = structuredClone(sim.world);
    harm(kept.timelines[1]);
    const { world, rebuilt } = storage.restore(kept);
    assert.equal(rebuilt, true);
    assert.notEqual(world.id, sim.world.id, 'the damaged original must not be written over');
    const again = new S.Simulation(world);
    assert.equal(text(again.state), text(sim.state));
    assert.equal(text(again.timeline.log), text(sim.timeline.log));
    assert.equal(again.timeline.name, 'Another way');
  });

test('a damaged clock or active timeline falls back to one that exists', () => {
  const kept = structuredClone(lived().world);
  kept.minute = NaN;
  kept.active = 'Q';
  const { world } = storage.restore(kept);
  assert.equal(world.active, 'A');
  assert.ok(Number.isFinite(world.minute));
});

test('what cannot be understood is refused, not guessed at', () => {
  const good = lived().world;
  for (const bad of [
    null,
    undefined,
    'text',
    {},
    { ...good, version: 2 },
    { ...good, seed: 'x' },
    { ...good, timelines: [] },
    { ...good, timelines: [null] },
    { ...good, timelines: [{ ...good.timelines[0], commands: 'none' }] },
    { ...good, timelines: [{ ...good.timelines[0], head: 1e15 }] },
  ])
    assert.equal(storage.restore(bad), null);
});

test('a full disk is told apart from a blocked one', () => {
  assert.match(storage.whyNotSaved(new DOMException('', 'QuotaExceededError')), /no room left/);
  assert.match(storage.whyNotSaved(new Error('x')), /blocking storage/);
  assert.match(storage.whyNotSaved(null), /blocking storage/);
});
