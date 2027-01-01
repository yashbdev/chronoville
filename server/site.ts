/**
 * What a published site needs besides the app: addresses for search engines and link previews, the
 * credits, and a clean output folder. The address comes from VITE_SITE_URL. Until it is known,
 * everything that must name it (canonical link, sitemap, picture for link previews) is left out
 * rather than guessed.
 */
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { HtmlTagDescriptor, Plugin } from 'vite';

const NAME = 'CHRONOVILLE';
/** The plain pages in public/, listed in the sitemap beside the app. */
const PAGES = ['privacy.html', 'terms.html', 'contact.html'];
const DESCRIPTION =
  'Free AI life simulator for your browser. Follow ten residents of a floating 3D city, chat with them, rewind time and compare futures. No sign-up.';

/** The site's address with one slash at the end, or null if it is not a usable one. */
export function siteUrl(value = '') {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    return `${url.origin}${url.pathname.replace(/\/*$/, '/')}`;
  } catch {
    return null;
  }
}

const meta = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'meta', attrs });
/** After what the page says of itself, whose character set has to come first. */
const last = (tags: HtmlTagDescriptor[]) => tags.map((t) => ({ ...t, injectTo: 'head' as const }));

function head(site: string | null): HtmlTagDescriptor[] {
  const app = {
    // Both: a game to play, and an application that runs in the browser.
    '@type': ['VideoGame', 'WebApplication'],
    name: NAME,
    alternateName: 'CHRONOVILLE — AI Life Simulator',
    description: DESCRIPTION,
    inLanguage: 'en',
    applicationCategory: 'GameApplication',
    genre: ['Life simulation', 'City simulation'],
    gamePlatform: 'Web browser',
    playMode: 'https://schema.org/SinglePlayer',
    operatingSystem: 'Any, in a browser with WebGL 2',
    browserRequirements: 'Requires JavaScript and WebGL 2',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
    author: { '@type': 'Person', name: 'Yash' },
    ...(site && { url: site, image: `${site}social-preview.jpg` }),
  };
  // No ratings or reviews: there are none to report.
  const about = {
    '@context': 'https://schema.org',
    '@graph': [
      ...(site ? [{ '@type': 'WebSite', name: NAME, url: site, inLanguage: 'en' }] : []),
      app,
    ],
  };
  const tags: HtmlTagDescriptor[] = [
    meta({ name: 'description', content: DESCRIPTION }),
    meta({ property: 'og:description', content: DESCRIPTION }),
    meta({ name: 'twitter:description', content: DESCRIPTION }),
    { tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(about) },
  ];
  if (site)
    tags.push(
      { tag: 'link', attrs: { rel: 'canonical', href: site } },
      meta({ property: 'og:url', content: site }),
      meta({ property: 'og:image', content: `${site}social-preview.jpg` }),
      meta({ property: 'og:image:type', content: 'image/jpeg' }),
      meta({ property: 'og:image:width', content: '1200' }),
      meta({ property: 'og:image:height', content: '630' }),
      meta({ name: 'twitter:image', content: `${site}social-preview.jpg` }),
      meta({
        name: 'twitter:image:alt',
        content: 'CHRONOVILLE, a floating 3D city above pink clouds',
      })
    );
  return tags;
}

/** The licence texts of every package whose code is in the build. */
function licences(files: Iterable<string>, root: string) {
  const folders = new Set<string>();
  for (const file of files) {
    const found = /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file.replace(/^\0/, ''));
    if (found) folders.add(found[1]);
  }
  return [...folders].sort().map((folder) => {
    const about = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8')) as {
      name: string;
      version: string;
      license?: string;
    };
    const file = readdirSync(folder).find((f) => /^licen[cs]e/i.test(f));
    // A few packages ship no licence file: their notice is kept in server/licences/.
    const kept = path.join(root, 'server/licences', `${about.name.replace('/', '__')}.txt`);
    const source = file ? path.join(folder, file) : existsSync(kept) ? kept : null;
    const text = source && readFileSync(source, 'utf8').trim();
    const title = `${about.name} ${about.version} (${about.license ?? 'licence not stated'})`;
    return `${title}\n${'-'.repeat(title.length)}\n${text || `See ${path.relative(root, folder)}`}`;
  });
}

export function site(address?: string): Plugin {
  const url = siteUrl(address);
  let root = '';
  let out = '';
  const credits = (packages: string[]) =>
    [
      readFileSync(path.join(root, 'public/CREDITS.md'), 'utf8').trim(),
      `# Typeface: Manrope\n\n${readFileSync(path.join(root, 'public/fonts/manrope-OFL.txt'), 'utf8').trim()}`,
      packages.length && `# Software in this build\n\n${packages.join('\n\n')}`,
    ]
      .filter(Boolean)
      .join('\n\n\n');
  return {
    name: 'chronoville-site',
    configResolved(config) {
      root = config.root;
      out = path.resolve(root, config.build.outDir);
      if (address && !url) config.logger.warn(`VITE_SITE_URL is not an https address: ${address}`);
    },
    transformIndexHtml: () => last(head(url)),
    configureServer(server) {
      server.middlewares.use('/credits.txt', (_, res) => {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(credits([]));
      });
    },
    generateBundle(_, bundle) {
      const modules = Object.values(bundle).flatMap((c) => (c.type === 'chunk' ? c.moduleIds : []));
      const add = (fileName: string, source: string) =>
        this.emitFile({ type: 'asset', fileName, source });
      add('credits.txt', `${credits(licences(modules, root))}\n`);
      add('robots.txt', `User-agent: *\nAllow: /\n${url ? `Sitemap: ${url}sitemap.xml\n` : ''}`);
      if (url)
        add(
          'sitemap.xml',
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', ...PAGES].map((page) => `  <url><loc>${url}${page}</loc></url>\n`).join('')}</urlset>\n`
        );
    },
    closeBundle() {
      // Finder's notes about a folder are nobody else's business.
      const stray = path.join(out, '.DS_Store');
      if (existsSync(stray)) rmSync(stray);
    },
  };
}
