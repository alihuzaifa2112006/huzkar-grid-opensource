// Small build helper. Usage: node scripts/css.mjs [clean] [gen] [dist]
//   clean  remove dist/
//   gen    turn src/styles.css into src/core/cssText.ts (the grid injects it at runtime)
//   dist   copy src/styles.css to dist/styles.css (for people who prefer a <link>)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cssPath = resolve(root, 'src/styles.css');
const outTs = resolve(root, 'src/core/cssText.ts');

export function genCss() {
  const css = readFileSync(cssPath, 'utf8');
  const min = css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n+/g, '\n')
    .trim();
  const ts = `// GENERATED from src/styles.css by scripts/css.mjs. Do not edit by hand.\nexport const CSS_TEXT: string = ${JSON.stringify(min)};\n`;
  let prev = '';
  try {
    prev = readFileSync(outTs, 'utf8');
  } catch {
    /* first run */
  }
  if (prev !== ts) writeFileSync(outTs, ts);
}

// only act on the command line arguments when this file is run directly (vite.config.ts imports genCss)
const direct = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
const args = direct ? process.argv.slice(2) : [];
if (args.includes('clean')) rmSync(resolve(root, 'dist'), { recursive: true, force: true });
if (args.includes('gen')) genCss();
if (args.includes('dist')) {
  mkdirSync(resolve(root, 'dist'), { recursive: true });
  writeFileSync(resolve(root, 'dist/styles.css'), readFileSync(cssPath, 'utf8'));
}
