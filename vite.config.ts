import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
// @ts-ignore plain JS build helper
import { genCss } from './scripts/css.mjs';

const root = __dirname;

/** Keep src/core/cssText.ts in step with src/styles.css while developing. */
function huzkarCss(): Plugin {
  const css = resolve(root, 'src/styles.css');
  return {
    name: 'huzkar-css',
    buildStart() {
      genCss();
    },
    configureServer(server) {
      server.watcher.add(css);
      server.watcher.on('change', (file) => {
        if (resolve(file) === css) genCss();
      });
    },
  };
}

// The demo site (also used as the playground while developing the library).
export default defineConfig({
  root: 'demo',
  base: './',
  plugins: [react(), huzkarCss()],
  resolve: {
    alias: [
      { find: /^huzkar-grid\/react$/, replacement: resolve(root, 'src/react/index.ts') },
      { find: /^huzkar-grid$/, replacement: resolve(root, 'src/index.ts') },
    ],
  },
  build: {
    outDir: '../demo-dist',
    emptyOutDir: true,
  },
  server: { port: 5173 },
});
