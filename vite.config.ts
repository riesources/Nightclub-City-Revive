import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    chunkSizeWarningLimit: 1600,
    // The engine rarely changes, so returning players keep it cached between updates.
    rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
