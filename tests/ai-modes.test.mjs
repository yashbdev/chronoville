/** Which model may be asked, and that a published site never looks for one on the visitor's computer. */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { open } from './load.mjs';

const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
  delete globalThis.location;
});

test('the mode follows from where the page is and how it was built', async () => {
  const app = await open();
  const { chooseMode, safeEndpoint } = await app.load('dashboard/ai/mode.ts');
  const worker = 'https://ai.example.org';
  assert.equal(chooseMode('', '', 'localhost'), 'local');
  assert.equal(chooseMode('', worker, 'localhost'), 'local', 'never to the cloud by itself');
  assert.equal(chooseMode('', '', 'name.github.io'), 'rules');
  assert.equal(chooseMode('local', '', 'name.github.io'), 'rules', 'never local elsewhere');
  assert.equal(chooseMode('', worker, 'name.github.io'), 'public');
  assert.equal(chooseMode('rules', worker, 'name.github.io'), 'rules');
  assert.equal(chooseMode('', 'http://ai.example.org', 'name.github.io'), 'rules', 'not encrypted');
  assert.equal(chooseMode('', 'javascript:alert(1)', 'name.github.io'), 'rules');
  assert.equal(chooseMode('', '', 'localhost.evil.example'), 'rules');
  assert.equal(safeEndpoint(`${worker}/`), worker);
  await app.close();
});

/** Lets a day pass at walking pace and writes down every request. */
async function live(env, hostname, answer) {
  const asked = [];
  globalThis.location = { hostname };
  globalThis.fetch = async (url, init) => {
    asked.push(String(url));
    return answer(String(url), init);
  };
  const app = await open(env);
  const { Simulation, createWorld } = await app.load('dashboard/sim/simulation.ts');
  const { AiService } = await app.load('dashboard/ai/service.ts');
  // The hosted model is asked only for someone who has said they are 18 or older: see age.test.mjs.
  (await app.load('dashboard/ai/age.ts')).setAge('adult');
  const sim = new Simulation(createWorld('Test'));
  sim.seek(1440);
  const ai = new AiService(sim);
  ai.start();
  await new Promise((r) => setTimeout(r, 20));
  sim.playing = true;
  for (let now = 0; sim.state.minute < 2 * 1440;) sim.tick(0.5, (now += 500));
  sim.playing = false;
  return { app, sim, ai, asked };
}

test('rules: a whole day and a chat without a single request', async () => {
  const { app, sim, ai, asked } = await live({}, 'name.github.io', () => {
    throw new Error('nothing should be asked');
  });
  await ai.talk('aarav', 'How is your work?');
  assert.deepEqual(asked, []);
  assert.equal(ai.mode, 'rules');
  const said = sim.chatsWith('aarav');
  assert.equal(said.length, 2);
  assert.equal(said[1].source, 'rules');
  assert.doesNotMatch(said[1].text, /unavailable/);
  const decisions = sim.state.agents.flatMap((a) => a.decisions ?? []);
  assert.ok(decisions.length >= 5, `${decisions.length} decisions`);
  assert.ok(decisions.every((d) => d.source === 'rules'));
  ai.stop();
  await app.close();
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('public: only what the visitor asks for goes to the Worker', async () => {
  const at = 'https://ai.example.org';
  const { app, sim, ai, asked } = await live({ VITE_AI_ENDPOINT: at }, 'name.github.io', (url) =>
    url.endsWith('/status')
      ? json({ available: true })
      : json({ content: '{"reply":"Good, thank you."}', ms: 5 })
  );
  assert.equal(ai.status, 'ready');
  assert.deepEqual([...new Set(asked)], [`${at}/status`], 'daily choices stay with the rules');
  await ai.talk('aarav', 'How are you?');
  assert.equal(asked.at(-1), `${at}/chat`);
  assert.deepEqual(
    sim.chatsWith('aarav').map((c) => [c.text, c.source]),
    [
      ['How are you?', undefined],
      ['Good, thank you.', 'ai'],
    ]
  );
  ai.stop();
  await app.close();
});

test('public: used up means rules at once, with an honest status', async () => {
  const { app, sim, ai, asked } = await live(
    { VITE_AI_ENDPOINT: 'https://ai.example.org' },
    'name.github.io',
    (url) =>
      url.endsWith('/status')
        ? json({ available: false, reason: 'quota' })
        : json({ error: 'quota' }, 503)
  );
  assert.equal(ai.status, 'spent');
  const before = asked.length;
  await ai.talk('meera', 'What do you remember?');
  assert.equal(asked.length, before, 'nothing more is asked');
  assert.equal(sim.chatsWith('meera')[1].source, 'rules');
  ai.stop();
  await app.close();
});
