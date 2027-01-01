/** The optional Worker, with a made-up model and storage. Nothing here reaches the network. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { open } from './load.mjs';
import worker, { Quota } from '../worker/index.ts';

const SITE = 'https://name.github.io';
const QUESTION = {
  messages: [
    { role: 'system', content: 'You are Aarav, 27, in the small town of Chronoville.' },
    { role: 'user', content: 'How are you?' },
  ],
  format: { type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'] },
};

function make(settings = {}, run = async () => ({ response: { reply: 'Well.' } })) {
  const kept = new Map();
  const state = {
    storage: {
      get: async (k) => structuredClone(kept.get(k)),
      put: async (k, v) => void kept.set(k, structuredClone(v)),
    },
    blockConcurrencyWhile(work) {
      const next = (this.last ?? Promise.resolve()).then(work);
      this.last = next.catch(() => {});
      return next;
    },
  };
  const quota = new Quota(state);
  const asked = [];
  const env = {
    AI: { run: (...a) => (asked.push(a), run(...a)) },
    QUOTA: { idFromName: (n) => n, get: () => quota },
    ALLOWED_ORIGIN: SITE,
    ENABLED: 'on',
    MODEL: 'small-model',
    DAILY_TOTAL: '5',
    DAILY_EACH: '3',
    PER_MINUTE: '10',
    ...settings,
  };
  const send = async (path, { body, ip = '1.1.1.1', origin = SITE, method, type } = {}) => {
    const headers = { 'CF-Connecting-IP': ip };
    if (origin) headers.Origin = origin;
    if (body !== undefined) headers['Content-Type'] = type ?? 'application/json';
    const res = await worker.fetch(
      new Request(`https://ai.example.org${path}`, {
        method: method ?? (body === undefined ? 'GET' : 'POST'),
        headers,
        body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
      }),
      env
    );
    return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
  };
  return { send, asked, kept };
}

test('answers the site it belongs to, and nobody else', async () => {
  const { send, asked } = make();
  const ok = await send('/chat', { body: QUESTION });
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(ok.body.content).reply, 'Well.');
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), SITE);
  for (const origin of ['https://evil.example', `${SITE}.evil.example`, null])
    assert.equal((await send('/chat', { body: QUESTION, origin })).status, 403);
  assert.equal(asked.length, 1);
  assert.equal((await make({ ALLOWED_ORIGIN: '' }).send('/status')).status, 403);
});

test('the page cannot choose the model or the length of the answer', async () => {
  const { send, asked } = make();
  await send('/chat', {
    body: { ...QUESTION, model: 'huge-model', max_tokens: 99999, stream: true },
  });
  const [model, input] = asked[0];
  assert.equal(model, 'small-model');
  assert.equal(input.max_tokens, 320);
  assert.equal(input.stream, false);
  assert.deepEqual(input.response_format, { type: 'json_schema', json_schema: QUESTION.format });
});

test('malformed and oversized questions are refused before they cost anything', async () => {
  const { send, asked } = make();
  const { messages, format } = QUESTION;
  const [system, user] = messages;
  for (const body of [
    'not json',
    'null',
    {},
    { messages },
    { messages, format: [] },
    { messages, format: { type: 'string' } },
    { messages: [user], format },
    { messages: [user, user], format },
    { messages: [system, { ...user, role: 'tool' }], format },
    { messages: [system, system, user], format },
    { messages: [system, { role: 'user', content: 5 }], format },
    { messages: [system, { role: 'user', content: 'x'.repeat(6001) }], format },
    { messages: [system, ...Array(10).fill(user)], format },
    { messages, format: { type: 'object', note: 'x'.repeat(4000) } },
  ])
    assert.equal((await send('/chat', { body })).status, 400);
  assert.equal((await send('/chat', { body: 'x'.repeat(20000) })).status, 413);
  assert.equal((await send('/chat', { body: QUESTION, type: 'text/plain' })).status, 415);
  assert.equal(asked.length, 0);
  assert.equal((await send('/status')).body.available, true);
});

test('daily limits hold for one visitor and for all together, even at once', async () => {
  const { send, asked } = make();
  const mine = await Promise.all(
    Array.from({ length: 6 }, () => send('/chat', { body: QUESTION }))
  );
  assert.equal(mine.filter((r) => r.status === 200).length, 3);
  assert.deepEqual((await send('/status')).body, { available: false, reason: 'quota' });
  const theirs = await Promise.all(
    Array.from({ length: 6 }, (_, i) => send('/chat', { body: QUESTION, ip: `2.2.2.${i}` }))
  );
  assert.equal(theirs.filter((r) => r.status === 200).length, 2);
  assert.equal(asked.length, 5);
});

test('a burst is slowed down', async () => {
  const { send } = make({ PER_MINUTE: '2', DAILY_EACH: '9', DAILY_TOTAL: '9' });
  const all = [];
  for (let i = 0; i < 3; i++) all.push((await send('/chat', { body: QUESTION })).status);
  assert.deepEqual(all, [200, 200, 429]);
});

test('a missing or misspelt limit means no answers, not endless ones', async () => {
  const { send } = make({ DAILY_TOTAL: 'lots' });
  assert.equal((await send('/chat', { body: QUESTION })).status, 503);
});

test('when the free allowance is gone, it stops for the day', async () => {
  const { send, asked } = make({}, async () => {
    throw new Error('3036: You have used up your daily free allocation of 10,000 neurons.');
  });
  assert.equal((await send('/chat', { body: QUESTION })).status, 503);
  assert.equal((await send('/chat', { body: QUESTION, ip: '9.9.9.9' })).status, 503);
  assert.equal(asked.length, 1);
});

test('failures and useless answers say nothing about the inside', async () => {
  const broken = await make({}, async () => {
    throw new Error('secret internal detail');
  }).send('/chat', { body: QUESTION });
  assert.equal(broken.status, 504);
  assert.doesNotMatch(JSON.stringify(broken.body), /secret/);
  for (const response of ['plain words', '[1]', '', null, `{"a":"${'x'.repeat(5000)}"}`])
    assert.equal(
      (await make({}, async () => ({ response })).send('/chat', { body: QUESTION })).status,
      502
    );
});

test('it is off until it is switched on', async () => {
  const { send, asked } = make({ ENABLED: 'off' });
  assert.deepEqual((await send('/status')).body, { available: false, reason: 'off' });
  assert.equal((await send('/chat', { body: QUESTION })).status, 503);
  assert.equal(asked.length, 0);
});

test('neither addresses nor messages are stored', async () => {
  const { send, kept } = make();
  await send('/chat', { body: QUESTION, ip: '203.0.113.77' });
  const all = JSON.stringify([...kept]);
  assert.doesNotMatch(all, /203\.0\.113/);
  assert.doesNotMatch(all, /How are you|Aarav/);
});

const settings = JSON.parse(
  readFileSync(new URL('../worker/wrangler.jsonc', import.meta.url), 'utf8')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,(\s*[}\]])/g, '$1')
);

test('the settings stay off, for this site, and inside the free allowance', () => {
  const { ENABLED, ALLOWED_ORIGIN, MODEL, DAILY_TOTAL, DAILY_EACH } = settings.vars;
  assert.equal(ENABLED, 'off');
  assert.equal(ALLOWED_ORIGIN, 'https://yashbdev.github.io');
  assert.equal(MODEL, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  // 1,200 tokens in and 320 out, the page's largest question, at the model's neurons per million.
  const most = (1200 * 26668 + 320 * 204805) / 1e6;
  assert.ok(Number(DAILY_TOTAL) * most <= 8000, 'a fifth of the 10,000 neurons stays spare');
  assert.ok(Number(DAILY_EACH) < Number(DAILY_TOTAL));
});

test('an answer may arrive as text or as an object', async () => {
  for (const response of ['{"reply":"Well."}', { reply: 'Well.' }]) {
    const res = await make({}, async () => ({ response })).send('/chat', { body: QUESTION });
    assert.equal(JSON.parse(res.body.content).reply, 'Well.');
  }
});

test('size is counted in bytes, and the longest chat the page can send fits', async () => {
  const { send, asked } = make();
  const wide = { role: 'user', content: '\u0928'.repeat(2900) };
  const [system] = QUESTION.messages;
  assert.equal(
    (await send('/chat', { body: { ...QUESTION, messages: [system, wide] } })).status,
    413
  );
  assert.equal(asked.length, 0);

  // Six earlier turns and a new message, all in a script of three bytes a letter.
  const app = await open();
  const { Simulation, createWorld } = await app.load('dashboard/sim/simulation.ts');
  const { chatRequest } = await app.load('dashboard/ai/prompts.ts');
  const sim = new Simulation(createWorld('Size'));
  sim.seek(30 * 1440);
  const history = Array.from({ length: 6 }, (_, i) => ({
    from: i % 2 ? 'them' : 'you',
    text: i % 2 ? 'a'.repeat(240) : '\u0928'.repeat(240),
  }));
  const body = chatRequest(sim.state, 'aarav', history, '\u0928'.repeat(300));
  await app.close();
  assert.equal((await send('/chat', { body })).status, 200);
});

test('the page and the Worker together: rules take over when the Worker cannot answer', async () => {
  const app = await open({ VITE_AI_ENDPOINT: 'https://ai.example.org' });
  globalThis.location = { hostname: 'yashbdev.github.io' };
  const real = globalThis.fetch;
  const origin = settings.vars.ALLOWED_ORIGIN;
  const { Simulation, createWorld } = await app.load('dashboard/sim/simulation.ts');
  const { AiService } = await app.load('dashboard/ai/service.ts');
  (await app.load('dashboard/ai/age.ts')).setAge('adult');
  const broken = async () => {
    throw new Error("JSON Mode couldn't be met");
  };
  try {
    for (const [given, run, source] of [
      [{}, undefined, 'ai'],
      [{ ENABLED: 'off' }, undefined, 'rules'],
      [{}, broken, 'rules'],
      [{ DAILY_TOTAL: '0' }, undefined, 'rules'],
    ]) {
      const { send } = make({ ALLOWED_ORIGIN: origin, ...given }, run);
      globalThis.fetch = async (url, init) => {
        const { status, body } = await send(new URL(url).pathname, {
          origin,
          body: init?.body,
        });
        return new Response(JSON.stringify(body), { status });
      };
      const sim = new Simulation(createWorld('Fallback'));
      const ai = new AiService(sim);
      await ai.check();
      await ai.talk('aarav', 'How are you?');
      assert.equal(sim.chatsWith('aarav')[1].source, source);
    }
  } finally {
    globalThis.fetch = real;
    delete globalThis.location;
    await app.close();
  }
});

test('a hosted build says what is sent and names the model; other builds claim neither', async () => {
  const answer = async (env, hostname) => {
    globalThis.location = { hostname };
    const app = await open(env);
    const { FAQ } = await app.load('data/faq.ts');
    await app.close();
    delete globalThis.location;
    return FAQ.find(([question]) => question.includes('account'))[1];
  };
  const hosted = await answer({ VITE_AI_ENDPOINT: 'https://ai.example.org' }, 'yashbdev.github.io');
  for (const said of [/Cloudflare/, /job offer/, /newspaper/, /explanation/, /internet address/])
    assert.match(hosted, said);
  // Without a model, the published site still counts visits, and says so instead of “nothing”.
  const rules = await answer({}, 'yashbdev.github.io');
  assert.match(rules, /Cloudflare Web Analytics/);
  assert.doesNotMatch(rules, /nothing is sent|language model/);
  assert.match(hosted, /Cloudflare Web Analytics/);
  const here = await answer({}, 'localhost');
  assert.doesNotMatch(here, /Analytics/);
  const credits = readFileSync(new URL('../public/CREDITS.md', import.meta.url), 'utf8');
  assert.match(credits, /Built with Llama/);
  assert.ok(credits.includes('https://www.llama.com/llama3_3/license/'));
});

test('a request a resident is sent with fits the Worker’s limits', async () => {
  const app = await open();
  try {
    const { createState } = await app.load('dashboard/sim/engine.ts');
    const { taskRequest } = await app.load('dashboard/ai/task.ts');
    const words = 'क्या तुम मेरे साथ काम करोगी? '.repeat(10).slice(0, 200);
    const request = taskRequest(createState(7), {
      id: 'k',
      who: 'aarav',
      to: 'meera',
      action: 'invite',
      subject: 'lunch',
      words,
    });
    assert.equal((await make().send('/chat', { body: request })).status, 200);
  } finally {
    await app.close();
  }
});
