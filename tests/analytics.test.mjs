/** Visits are counted on the published site, once, and nowhere else. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';
import { analytics, BEACON, loader } from '../server/analytics.ts';

/** The page as the loader sees it, and the scripts it adds. */
function run(address, { readyState = 'complete', already = false, times = 1 } = {}) {
  const added = [];
  const waiting = [];
  const script = () => {
    const attrs = {};
    return { attrs, setAttribute: (k, v) => (attrs[k] = v) };
  };
  const context = {
    location: new URL(address),
    addEventListener: (_, f) => waiting.push(f),
    document: {
      readyState,
      createElement: script,
      querySelector: () => (already || added.length ? {} : null),
      head: { appendChild: (s) => added.push(s) },
    },
  };
  for (let i = 0; i < times; i++) vm.runInNewContext(loader, context);
  const before = added.length;
  waiting.forEach((f) => f());
  return { added, before };
}

test('the published site asks for the beacon, with its token and without route tracking', () => {
  for (const address of ['', 'index.html', '#/simulation']) {
    const { added } = run(`https://yashbdev.github.io/chronoville/${address}`);
    assert.equal(added.length, 1, address);
    assert.equal(added[0].src, BEACON);
    assert.equal(added[0].type, 'module');
    const settings = JSON.parse(added[0].attrs['data-cf-beacon']);
    assert.deepEqual(settings, { token: '9b3b824f8a0f4f01a6d67509d9ccbf80', spa: false });
  }
});

test('nothing is asked for anywhere else', () => {
  for (const address of [
    'http://localhost:5173/',
    'http://127.0.0.1:4173/',
    'http://localhost/chronoville/',
    'https://someone.github.io/chronoville/',
    'https://yashbdev.github.io/',
    'https://yashbdev.github.io/another-site/',
    'file:///Users/x/chronoville/index.html',
  ])
    assert.equal(run(address).added.length, 0, address);
});

test('it is added once, and after the page has loaded', () => {
  const site = 'https://yashbdev.github.io/chronoville/';
  assert.equal(run(site, { times: 3 }).added.length, 1);
  assert.equal(run(site, { already: true }).added.length, 0);
  const early = run(site, { readyState: 'interactive' });
  assert.deepEqual([early.before, early.added.length], [0, 1]);
});

test('only a build carries it, and a blocked beacon is not a failed start', async () => {
  assert.equal(analytics().apply, 'build');
  assert.match(
    await readFile('index.html', 'utf8'),
    /!e\.target\.hasAttribute\('data-cf-beacon'\)/
  );
});
