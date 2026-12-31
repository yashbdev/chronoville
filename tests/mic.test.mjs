/** Voice input: where a sentence begins and ends, how it is packed, spelt and guarded. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { after, before, test } from 'node:test';
import { open } from './load.mjs';
import { speechProxy, windowFor, wordsHeard } from '../server/speechProxy.ts';

let app, mic, roman;
before(async () => {
  app = await open();
  mic = await app.load('dashboard/ui/mic.ts');
  roman = await app.load('dashboard/ui/romanize.ts');
});
after(() => app.close());

/** A frame of tone at a given loudness. */
const frame = (level) => Float32Array.from({ length: 1024 }, (_, i) => (i % 2 ? level : -level));
const run = (cut, level, n) =>
  Array.from({ length: n }, () => cut.push(frame(level))).filter(Boolean);

test('a sentence is cut at a natural pause, and not before', () => {
  const cut = mic.segmenter();
  assert.deepEqual(run(cut, 0.002, 20), []);
  assert.equal(run(cut, 0.1, 15)[0].type, 'start');
  // A breath in the middle does not end it.
  assert.ok(run(cut, 0.002, 10).every((e) => e.type === 'partial'));
  assert.ok(run(cut, 0.1, 10).every((e) => e.type === 'partial'));
  const end = run(cut, 0.002, 30);
  assert.equal(end.length, 1);
  assert.equal(end[0].type, 'end');
  assert.ok(end[0].audio.length > 35 * 1024);
});

test('quiet, a steady hum and a single knock are not speech', () => {
  assert.deepEqual(run(mic.segmenter(), 0.0001, 100), []);
  assert.deepEqual(run(mic.segmenter(), 0.02, 300), []);
  const cut = mic.segmenter();
  run(cut, 0.002, 10);
  assert.deepEqual(
    [...run(cut, 0.3, 2), ...run(cut, 0.002, 30)].map((e) => e.type),
    ['start', 'noise']
  );
});

test('speaking the moment it opens is still heard', () => {
  const cut = mic.segmenter();
  assert.equal(run(cut, 0.15, 12)[0].type, 'start');
});

test('speech that never pauses is still sent, and shown as it goes', () => {
  const cut = mic.segmenter();
  run(cut, 0.002, 10);
  const events = run(cut, 0.1, 420);
  assert.ok(events.some((e) => e.type === 'partial'));
  assert.ok(events.some((e) => e.type === 'end'));
});

test('the sound is packed as 16 kHz mono WAV', () => {
  const view = new DataView(mic.toWav(new Float32Array([0, 1, -1, 2])));
  assert.equal(view.byteLength, 52);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint16(22, true), 1);
  assert.deepEqual([view.getInt16(46, true), view.getInt16(50, true)], [32767, 32767]);
});

test('Hindi writing is spelt the way Hinglish is typed', () => {
  for (const [hi, latin] of [
    ['तुम क्या काम करते हो?', 'tum kya kaam karte ho?'],
    ['मुझे समझ नहीं आ रहा', 'mujhe samajh nahi aa raha'],
    ['आज मेरा दिन बहुत खराब था।', 'aaj mera din bahut kharab tha.'],
    ['कल मिलना', 'kal milna'],
    ['5 minute बाद call करना', '5 minute baad call karna'],
  ])
    assert.equal(roman.romanize(hi), latin);
});

test('every way the microphone can fail has something to say', () => {
  assert.match(mic.micError('NotAllowedError'), /Privacy & Security/);
  assert.match(mic.micError('NotFoundError'), /No microphone/);
  assert.match(mic.micError('NotReadableError'), /could not be started/);
  assert.match(mic.micError('Odd'), /Odd/);
});

test('what the model only imagined in silence is dropped', () => {
  const heard = (text, p) => wordsHeard({ text, segments: [{ words: [{ probability: p }] }] });
  assert.equal(heard(' you\n', 0.4), '');
  assert.equal(heard(' [BLANK_AUDIO]', 0.9), '');
  assert.equal(heard(' Thank you.', 0.95), 'Thank you.');
  assert.equal(heard(' What is your job?', 0.5), 'What is your job?');
});

test('the resident’s own line coming back is told from the visitor’s words', () => {
  const line = 'I am a Software Engineer. It keeps me busy. And what do you do?';
  assert.equal(mic.echoes('it keeps me busy and what do you do', line), true);
  assert.equal(mic.echoes('what is your job?', line), false);
  assert.equal(mic.echoes('me too', line), false);
  assert.equal(mic.sameWords('What is your job?', 'what is your job'), true);
});

test('live text is asked for only while words are still coming', () => {
  const cut = mic.segmenter();
  run(cut, 0.002, 10);
  run(cut, 0.1, 40);
  assert.deepEqual(run(cut, 0.002, 18), []);
});

test('if the better model fails, the other one answers', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'whisper-'));
  // A stand-in for whisper-server: it cannot start with the “small” file.
  const fake = path.join(dir, 'fake.mjs');
  writeFileSync(
    fake,
    `#!${process.execPath}
import { createServer } from 'node:http';
const arg = (n) => process.argv[process.argv.indexOf(n) + 1];
if (arg('-m').includes('small')) process.exit(1);
createServer((q, r) => { q.resume(); q.on('end', () => r.end(JSON.stringify({ text: ' heard' }))); })
  .listen(Number(arg('--port')), '127.0.0.1');
`,
    { mode: 0o755 }
  );
  const files = ['ggml-small.bin', 'ggml-base.bin'].map((f) => path.join(dir, f));
  files.forEach((f) => writeFileSync(f, 'x'));
  const before = { ...process.env };
  Object.assign(process.env, { WHISPER_SERVER: fake, WHISPER_MODEL: files.join(path.delimiter) });
  let handle;
  let close;
  speechProxy().configureServer({
    middlewares: { use: (_, fn) => (handle = fn) },
    httpServer: { once: (_, fn) => (close = fn) },
  });
  try {
    const req = Object.assign(Readable.from([Buffer.from('RIFF....')]), {
      method: 'POST',
      url: '/?lang=en',
      headers: { host: 'localhost:1', 'content-type': 'audio/wav' },
      socket: { remoteAddress: '127.0.0.1' },
    });
    let body;
    const res = { setHeader() {}, end: (b) => (body = JSON.parse(b)) };
    await handle(req, res);
    assert.deepEqual(body, { text: 'heard', model: 'base' });
  } finally {
    close();
    process.env = before;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the model’s window covers the whole sentence, and no less than ten seconds', () => {
  const seconds = (n) => Buffer.alloc(44 + n * 32000);
  assert.equal(windowFor(seconds(2)), 512);
  assert.ok(windowFor(seconds(20)) >= 20 * 50 + 100);
  assert.equal(windowFor(seconds(40)), 1500);
});

test('speech is taken from this computer alone, and only as sound', async () => {
  let handle;
  speechProxy().configureServer({
    middlewares: { use: (_, fn) => (handle = fn) },
    httpServer: null,
  });
  const ask = async (headers, from = '127.0.0.1') => {
    const res = { setHeader() {}, end() {} };
    await handle(
      { method: 'POST', url: '/?lang=en', headers, socket: { remoteAddress: from } },
      res
    );
    return res.statusCode;
  };
  const wav = { host: 'localhost:5173', 'content-type': 'audio/wav' };
  assert.equal(await ask(wav, '192.168.1.9'), 403);
  assert.equal(await ask({ ...wav, origin: 'http://evil.example' }), 403);
  assert.equal(await ask({ ...wav, host: 'evil.example' }), 403);
  assert.equal(await ask({ ...wav, 'content-type': 'text/plain' }), 405);
});
