/** Models arrive packed or not, depending on the server. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { open } from './load.mjs';

const folder = new URL('../src/assets/models/', import.meta.url);
let app, gzip;
before(async () => {
  app = await open();
  gzip = await app.load('utils/gzip.ts');
});
after(() => app.close());

const buffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

test('every model comes out of its packed copy byte for byte', async () => {
  for (const name of readdirSync(folder).filter((f) => f.endsWith('.glb'))) {
    const plain = readFileSync(new URL(name, folder));
    const back = await gzip.unpacked(buffer(gzipSync(plain, { level: 9 })));
    assert.ok(plain.equals(Buffer.from(back)), name);
  }
});

test('a file the server has already unpacked is left alone', async () => {
  const data = buffer(Buffer.from('glTF and the rest'));
  assert.equal(await gzip.unpacked(data), data);
  assert.equal((await gzip.unpacked(new ArrayBuffer(0))).byteLength, 0);
});
