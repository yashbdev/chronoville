/** Puts a gzipped copy of every model beside it in the build, for `loadModel` to ask for. */
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

export const packModels = (): Plugin => ({
  name: 'pack-models',
  apply: 'build',
  generateBundle(_, bundle) {
    for (const file of Object.values(bundle))
      if (file.type === 'asset' && file.fileName.endsWith('.glb'))
        this.emitFile({
          type: 'asset',
          fileName: `${file.fileName}.gz`,
          source: gzipSync(file.source, { level: 9 }),
        });
  },
});
