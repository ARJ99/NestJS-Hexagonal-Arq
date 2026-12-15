import { resolve } from 'node:path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
  },
  plugins: [
    // SWC (not esbuild) because Nest's DI needs decorator metadata,
    // which esbuild cannot emit.
    swc.vite({
      // Explicit module type: don't inherit from .swcrc
      module: { type: 'es6' },
    }),
  ],
  resolve: {
    alias: {
      src: resolve(import.meta.dirname, './src'),
    },
  },
});
