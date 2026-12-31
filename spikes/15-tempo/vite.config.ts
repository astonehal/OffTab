import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const here = import.meta.dirname;

export default defineConfig({
  root: here,
  // 5175 keeps clear of the app's and the e2e tests' ports.
  server: { host: '127.0.0.1', port: 5175, strictPort: true },
  preview: { host: '127.0.0.1', port: 5175 },
  optimizeDeps: {
    entries: ['index.html', 'measure.html'],
    include: ['signalsmith-stretch', '@soundtouchjs/audio-worklet'],
  },
  build: {
    outDir: resolve(here, '../../test-results/spike-15/dist'),
    emptyOutDir: true,
    rolldownOptions: {
      input: ['index.html', 'measure.html']
        .map((page) => resolve(here, page))
        .filter((page) => existsSync(page)),
    },
  },
});
