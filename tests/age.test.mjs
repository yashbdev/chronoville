/** Nothing goes to the hosted model from someone who has not said they are 18 or older. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { open } from './load.mjs';

const json = (body) => new Response(JSON.stringify(body));
const pause = () => new Promise((r) => setTimeout(r, 20));

/** A published, hosted page, and every request it makes. */
async function page() {
  const asked = [];
  globalThis.location = { hostname: 'name.github.io' };
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    return String(url).endsWith('/status')
      ? json({ available: true })
      : json({ content: '{"reply":"Good, thank you."}', ms: 5 });
  };
  const app = await open({ VITE_AI_ENDPOINT: 'https://ai.example.org' });
  const { Simulation, createWorld } = await app.load('dashboard/sim/simulation.ts');
  const { AiService } = await app.load('dashboard/ai/service.ts');
  const age = await app.load('dashboard/ai/age.ts');
  const client = await app.load('dashboard/ai/client.ts');
  const { JOBS } = await app.load('dashboard/sim/jobs.ts');
  // A city where a company has opened, so that there is a job to offer.
  const sim = new Simulation(
    createWorld('Test', undefined, { decision: 'company', day: 1, hour: 8 })
  );
  sim.seek(2 * 1440 + 600);
  const ai = new AiService(sim);
  return { app, sim, ai, age, client, asked, JOBS };
}

/** Everything in the dashboard that can reach a model. */
async function useEverything({ sim, ai, JOBS }) {
  await ai.check();
  await ai.talk('aarav', 'How are you?');
  await ai.talk('aarav', 'Do you think Meera is the sort who would maybe want that thing?');
  await ai.talk('kabir', 'ask Meera how they are');
  sim.playing = true;
  const until = sim.state.minute + 240;
  // Bounded: a call to the visitor stops the clock.
  for (let i = 0; i < 2000 && sim.state.minute < until; i++) sim.tick(0.5, i * 500);
  sim.playing = false;
  await pause();
  const job = JOBS.find((j) => sim.offerOpen(j.id));
  assert.ok(job, 'there is an offer to put');
  await ai.offer(job.id);
  await ai.word(1);
  await ai.explain('k', [{ text: 'Aarav earned more.', sources: [] }], ['Aarav']);
  await pause();
}

for (const [who, answer, enabled] of [
  ['no answer yet', null, true],
  ['under 18', 'under', true],
  ['an adult who chose rules only', 'adult', false],
]) {
  test(`${who}: not one request, and rules answer everything`, async () => {
    const p = await page();
    if (answer) p.age.setAge(answer);
    p.ai.setEnabled(enabled);
    p.ai.start();
    await useEverything(p);
    // The client's own door, should anything ever go round the service.
    if (answer !== 'adult') {
      await assert.rejects(p.client.complete([{ role: 'user', content: 'hi' }], {}), /no model/);
      assert.equal(await p.client.fetchStatus(), 'offline');
    }
    assert.deepEqual(p.asked, []);
    const said = p.sim.chatsWith('aarav').filter((c) => c.from === 'them');
    assert.ok(said.length && said.every((c) => c.source !== 'ai'));
    p.ai.stop();
    await p.app.close();
  });
}

test('an adult is answered by the model; taking it back stops every request', async () => {
  const p = await page();
  p.ai.start();
  await pause();
  assert.deepEqual(p.asked, []);
  p.age.setAge('adult');
  await pause();
  assert.deepEqual(p.asked, ['https://ai.example.org/status']);
  await useEverything(p);
  assert.ok(p.asked.some((u) => u.endsWith('/chat')));
  p.age.setAge('under');
  const before = p.asked.length;
  await p.ai.check();
  await p.ai.talk('aarav', 'How are you?');
  await p.ai.talk('kabir', 'ask Vikram how they are');
  await p.ai.word(2);
  await pause();
  assert.equal(p.asked.length, before);
  assert.equal(p.ai.online, false);
  p.ai.stop();
  await p.app.close();
});
