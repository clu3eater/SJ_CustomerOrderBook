import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The database tests share one test database (jcoms_test) and wipe it first, so files run one at a time.
    fileParallelism: false,
  },
});
