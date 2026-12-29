import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    alias: [
      { find: /^huzkar-grid\/react$/, replacement: resolve(__dirname, 'src/react/index.ts') },
      { find: /^huzkar-grid$/, replacement: resolve(__dirname, 'src/index.ts') },
    ],
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
  },
});
