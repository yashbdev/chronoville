/** Loads the app's own TypeScript for the tests, with a Vite cache apart from the dev server's. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

export async function open(env = {}, { voiceCalling = true } = {}) {
  const cacheDir = mkdtempSync(path.join(tmpdir(), 'chronoville-tests-'));
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    configFile: false,
    cacheDir,
    // Only what a test asks for: the publish build has the site's own settings in its environment.
    define: Object.fromEntries(
      Object.entries({ VITE_AI_ENDPOINT: '', VITE_AI_MODE: '', ...env }).map(([k, v]) => [
        `import.meta.env.${k}`,
        JSON.stringify(v),
      ])
    ),
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
  });
  // The preserved calling code is tested as it will run; the released setting has its own test.
  (await server.ssrLoadModule('/src/dashboard/features.ts')).features.voiceCalling = voiceCalling;
  return {
    load: (file) => server.ssrLoadModule(`/src/${file}`),
    close: async () => {
      await server.close();
      rmSync(cacheDir, { recursive: true, force: true });
    },
  };
}
