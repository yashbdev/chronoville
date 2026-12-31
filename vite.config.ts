import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analytics } from './server/analytics.ts';
import { ollamaProxy } from './server/ollamaProxy.ts';
import { packModels } from './server/packModels.ts';
import { speechProxy } from './server/speechProxy.ts';
import { site } from './server/site.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => ({
  // Relative, so that the build runs from any folder of any address.
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    ollamaProxy(),
    speechProxy(),
    packModels(),
    site(loadEnv(mode, __dirname, 'VITE_').VITE_SITE_URL),
    analytics(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    host: 'localhost',
    port: 5173,
    open: false,
    // The backups in v420 are copies of this project, and none of its business.
    watch: { ignored: ['**/v420/**'] },
  },
  optimizeDeps: { entries: ['index.html'] },
  preview: {
    host: 'localhost',
    port: 4173,
  },
}));
