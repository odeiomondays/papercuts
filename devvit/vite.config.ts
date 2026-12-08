import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { devvit } from '@devvit/start/vite';

// The game itself lives in ../src (shared with the web build); its art, dictionary, fonts and 3D
// models are in ../public.
const repo = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  publicDir: `${repo}public`,
  plugins: [devvit({ client: { build: { target: 'es2022', chunkSizeWarningLimit: 4000 } } })],
});
