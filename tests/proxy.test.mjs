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
