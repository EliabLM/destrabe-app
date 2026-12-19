import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'app/__tests__/**/*.test.ts',
      'backend/__tests__/**/*.test.ts',
      'shared/__tests__/**/*.test.ts',
      'scripts/__tests__/**/*.test.ts',
    ],
    exclude: ['**/__tests__/db/**', '**/node_modules/**', '**/dist/**'],
    coverage: {
      provider: 'v8',
      include: ['backend/src/**/*.ts', 'shared/src/**/*.ts'],
      exclude: [
        '**/dist/**',
        '**/node_modules/**',
        '**/index.ts',
        'backend/src/server.ts',
        'backend/src/lib/prisma.ts',
        'backend/src/scripts/seedDev.ts',
      ],
      thresholds: {
        lines: 80,
        branches: 80,
        functions: 80,
        statements: 80,
      },
    },
  },
});
