import { defineConfig } from 'vitest/config';
import path from 'path';
import 'dotenv/config';

export default defineConfig({
  test: {
    environment: 'node',
    // globalSetup builds one migrated template DB; setupFiles hands each test
    // file its own private copy. See vitest.setup.ts for why this exists.
    globalSetup: ['./vitest.globalSetup.ts'],
    setupFiles: ['./vitest.setup.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
