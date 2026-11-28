import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'server/src/**/*.test.ts'],
    // Server test files share one test database; run files one after another.
    fileParallelism: false,
  },
});
