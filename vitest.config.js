import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    // Playwright browser tests (Phase 3) live in tests/e2e and run with `npm run test:e2e`.
    exclude: ['node_modules/**', 'tests/e2e/**'],
    environment: 'node',
    // better-sqlite3 is a native module; child processes are the safest pool for it.
    pool: 'forks',
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
