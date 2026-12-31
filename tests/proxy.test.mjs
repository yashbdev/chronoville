/** The door to Ollama on this computer opens for this computer's own page only. Ollama is not asked. */
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { ollamaProxy } from '../server/ollamaProxy.ts';

let server, port;
before(async () => {
  let handle;
  ollamaProxy().configureServer({ middlewares: { use: (_, h) => (handle = h) } });
  server = http.createServer((req, res) => handle(req, res)).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  port = server.address().port;
});
after(() => server.close());

const ask = (path, { method = 'GET', headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end(body);
  });
const post = (body, headers = {}) =>
  ask('/chat', {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

test('other hosts and other sites are refused', async () => {
  assert.equal(await ask('/status', { headers: { Host: 'evil.example' } }), 403);
  assert.equal(await ask('/status', { headers: { Host: 'localhost.evil.example' } }), 403);
  assert.equal(await post('{}', { Origin: 'https://evil.example' }), 403);
});

test('malformed and oversized questions never reach the model', async () => {
  assert.equal(await post('not json'), 400);
  assert.equal(await post(JSON.stringify({ messages: 'x'.repeat(200_000) })), 400);
  assert.equal(
    await post(JSON.stringify({ messages: [{ role: 'root', content: 'x' }], format: {} })),
    400
  );
  assert.equal(await post(JSON.stringify({ messages: [], format: null })), 400);
  assert.equal(await post('{}', { 'Content-Type': 'text/plain' }), 415);
  assert.equal(await ask('/api/tags'), 404);
});

/**
 * The same door with a pretended Ollama behind it: `behave` says what each model does. Every
 * address it was asked to call is kept.
 */
async function pretend(behave, times) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, { body, signal } = {}) => {
    const { model, keep_alive } = body ? JSON.parse(body) : {};
    calls.push({ url: String(url), model, unload: keep_alive === 0 });
    if (keep_alive === 0) return Response.json({});
    if (String(url).endsWith('/api/tags'))
      return Response.json({ models: behave.installed.map((name) => ({ name })) });
    const how = behave[model.startsWith('qwen') ? 'qwen' : 'gemma'];
    if (how === 'down') throw new TypeError('fetch failed');
    if (how === 'error') return new Response('no', { status: 500 });
    if (how === 'slow')
      return new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason))
      );
    const content = how === 'garbled' ? 'not json' : JSON.stringify({ reply: how });
    return Response.json({ message: { content }, total_duration: 5e6 });
  };
  let handle;
  ollamaProxy(times).configureServer({ middlewares: { use: (_, h) => (handle = h) } });
  const own = http.createServer((req, res) => handle(req, res)).listen(0, '127.0.0.1');
  await new Promise((r) => own.once('listening', r));
  const send = (path, body) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: '127.0.0.1',
          port: own.address().port,
          path,
          method: body ? 'POST' : 'GET',
          headers: { 'Content-Type': 'application/json' },
        },
        (res) => {
          let text = '';
          res.on('data', (c) => (text += c));
          res.on('end', () => resolve({ status: res.statusCode, ...JSON.parse(text) }));
        }
      );
      req.on('error', reject);
      req.end(body);
    });
  return {
    calls,
    asked: () => calls.filter((c) => c.model && !c.unload).map((c) => c.model.slice(0, 4)),
    say: () =>
      send('/chat', JSON.stringify({ messages: [{ role: 'user', content: 'hi' }], format: {} })),
    status: () => send('/status'),
    done: () => {
      globalThis.fetch = real;
      own.close();
    },
  };
}

test('the first model answers, and the backup is not touched', async () => {
  const o = await pretend({ qwen: 'first', gemma: 'second' });
  const a = await o.say();
  o.done();
  assert.equal(a.status, 200);
  assert.equal(a.backup, undefined);
  assert.deepEqual(o.asked(), ['qwen']);
});

for (const fault of ['error', 'garbled', 'slow'])
  test(`the backup answers when the first model is ${fault}, and only one is kept loaded`, async () => {
    const o = await pretend({ qwen: fault, gemma: 'second' }, { first: 80, total: 1000 });
    const a = await o.say();
    o.done();
    assert.equal(a.status, 200);
    assert.equal(a.backup, true);
    assert.match(a.content, /second/);
    assert.deepEqual(o.asked(), ['qwen', 'gemm']);
    assert.ok(o.calls[1].unload && o.calls[1].model.startsWith('qwen'), 'qwen was let go first');
  });

test('after two failures running the backup is asked first', async () => {
  const o = await pretend({ qwen: 'error', gemma: 'second' });
  for (let i = 0; i < 3; i++) await o.say();
  o.done();
  assert.deepEqual(o.asked(), ['qwen', 'gemm', 'qwen', 'gemm', 'gemm']);
});

test('when both fail nothing outside this computer is ever called', async () => {
  const o = await pretend({ qwen: 'error', gemma: 'garbled' });
  const a = await o.say();
  o.done();
  assert.equal(a.status, 504);
  assert.ok(
    o.calls.every((c) => c.url.startsWith('http://127.0.0.1:11434/')),
    'only Ollama here'
  );
});

test('with no Ollama there is one attempt and no more', async () => {
  const o = await pretend({ qwen: 'down', gemma: 'down' });
  const a = await o.say();
  o.done();
  assert.equal(a.status, 504);
  assert.deepEqual(o.asked(), ['qwen']);
});

test('either model being installed is enough to be ready', async () => {
  for (const installed of [['gemma3:4b'], ['qwen3:4b-instruct-2507-q4_K_M'], []]) {
    const o = await pretend({ installed });
    const a = await o.status();
    o.done();
    assert.equal(a.available, installed.length > 0, installed.join());
  }
});
