import { defineConfig } from 'tsup';

export default defineConfig([
  {
    entry: { index: 'src/index.ts', react: 'src/react/index.ts' },
    format: ['esm', 'cjs'],
    dts: true,
    splitting: true,
    sourcemap: false,
    clean: false,
    target: 'es2020',
    treeshake: true,
    external: ['react', 'react-dom'],
  },
  {
    // Script-tag build: <script src="huzkar-grid.global.js"> exposes window.HuzkarGrid
    entry: { 'huzkar-grid': 'src/index.ts' },
    format: ['iife'],
    globalName: 'HuzkarGrid',
    minify: true,
    clean: false,
    target: 'es2020',
    outExtension: () => ({ js: '.global.js' }),
  },
]);
