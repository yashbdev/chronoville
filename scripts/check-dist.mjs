/** Looks through the finished build before anybody else does. `npm run check:dist` */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const dist = path.resolve(process.argv[2] ?? fileURLToPath(new URL('../dist', import.meta.url)));
const problems = [];
const expect = (fine, problem) => fine || problems.push(problem);

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => path.relative(dist, path.join(f.parentPath, f.name)));
const size = (f) => statSync(path.join(dist, f)).size;
const total = files.reduce((n, f) => n + size(f), 0);

for (const f of ['index.html', 'credits.txt', 'robots.txt', 'site.webmanifest', 'favicon.svg'])
  expect(files.includes(f), `${f} is missing`);

// Only what a website is made of: no sources, models of AI, archives, keys or notes.
const KNOWN = /\.(html|js|css|avif|webp|png|jpg|svg|glb|glb\.gz|woff2|txt|md|xml|webmanifest)$/;
for (const f of files) {
  expect(KNOWN.test(f), `unexpected file: ${f}`);
  expect(
    !/(^|\/)(\.|node_modules|v420|Figma|artwork|tests?\/|screenshots?)/i.test(f),
    `does not belong: ${f}`
  );
  expect(size(f) < 5e6, `over 5 MB: ${f}`);
}
expect(total < 60e6, `the whole is ${(total / 1e6).toFixed(1)} MB`);

const SECRETS =
  /sk-[A-Za-z0-9_-]{20}|gh[pousr]_[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|xox[baprs]-/;
for (const f of files.filter((f) => /\.(html|js|css|txt|md|xml|webmanifest)$/.test(f))) {
  const text = readFileSync(path.join(dist, f), 'utf8');
  expect(!SECRETS.test(text), `looks like a key: ${f}`);
  expect(!text.includes(homedir()), `names this computer's home folder: ${f}`);
  expect(!text.includes(`/${userInfo().username}/`), `names this computer's user: ${f}`);
  expect(!text.includes('11434'), `names Ollama's own address: ${f}`);
  expect(!/sourceMappingURL=(?!data:)/.test(text), `points at a source map: ${f}`);
}

// Each package's notice is written out, not merely pointed at.
if (files.includes('credits.txt'))
  expect(
    !/^See node_modules\//m.test(readFileSync(path.join(dist, 'credits.txt'), 'utf8')),
    'credits.txt leaves a licence text out'
  );

// Every file the page asks for exists, by an address that works below any folder.
const html = readFileSync(path.join(dist, 'index.html'), 'utf8');
for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
  if (/^https:/.test(url)) continue;
  expect(url.startsWith('./'), `not relative: ${url}`);
  expect(existsSync(path.join(dist, url)), `linked but missing: ${url}`);
}
for (const f of files.filter((f) => f.endsWith('.js')))
  for (const [, name] of readFileSync(path.join(dist, f), 'utf8').matchAll(
    /["'`]\.?\/?((?:assets\/)?[\w-]+-[\w-]{8}\.(?:js|css|glb|webp|avif))["'`]/g
  ))
    expect(files.includes(name) || files.includes(`assets/${name}`), `${f} asks for ${name}`);

// The visit counter is asked for in one place, and only by the page itself.
expect(
  html.split('static.cloudflareinsights.com/beacon.min.js').length === 2,
  'the analytics snippet is not in index.html exactly once'
);

// Each model's packed copy unpacks to the model itself.
for (const f of files.filter((f) => f.endsWith('.glb')))
  expect(
    files.includes(`${f}.gz`) &&
      gunzipSync(readFileSync(path.join(dist, `${f}.gz`))).equals(readFileSync(path.join(dist, f))),
    `no packed copy that matches: ${f}`
  );

const manifest = JSON.parse(readFileSync(path.join(dist, 'site.webmanifest'), 'utf8'));
for (const { src } of manifest.icons) expect(files.includes(src), `icon missing: ${src}`);

console.log(`${files.length} files, ${(total / 1e6).toFixed(1)} MB in ${dist}`);
if (problems.length) {
  console.error(problems.map((p) => `  ${p}`).join('\n'));
  process.exit(1);
}
console.log('Nothing missing, nothing that does not belong.');
