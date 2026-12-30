import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { trackLibrary } from './server/trackPlugin.ts';

export default defineConfig({
  // OFFTAB_TRACKS_DIR keeps the browser tests away from the user's tracks/.
  plugins: [react(), trackLibrary({ dir: process.env.OFFTAB_TRACKS_DIR })],
  // Only the app's page is scanned: the pages under spikes/ have their own packages.
  optimizeDeps: { entries: ['index.html'] },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}', 'server/**/*.test.ts'],
    setupFiles: ['src/test-setup.ts'],
  },
});
