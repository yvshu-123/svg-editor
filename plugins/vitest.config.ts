import { defineConfig, mergeConfig } from 'vitest/config';
import base from '../vitest.config.js';

// Scoped to this assignment: leave the team's root test configuration untouched.
export default mergeConfig(base, defineConfig({
  test: {
    include: ['plugins/**/*.test.ts'],
    coverage: {
      include: [
        'plugins/command-stats/src/**/*.ts', 'plugins/command-dir/src/**/*.ts',
        'plugins/fs-dir/src/**/*.ts', 'plugins/tree-star/src/**/*.ts', 'plugins/tree-box/src/**/*.ts',
      ],
    },
  },
}));
