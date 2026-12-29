import { VERSION } from 'huzkar-grid';
import type { Demo, DemoHandle, DemoTheme } from './examples/shared';
import { overview } from './examples/overview';
import { editing } from './examples/editing';
import { grouping, masterDetail, tree } from './examples/grouping';
import { reactDemo } from './examples/react';

const REPO_URL = 'https://github.com/alihuzaifa2112006/huzkar-grid-opensource';

const demos: Demo[] = [overview, editing, grouping, tree, masterDetail, reactDemo];

const nav = document.getElementById('examples')!;
const title = document.getElementById('ex-title')!;
const summary = document.getElementById('ex-summary')!;
const toolbar = document.getElementById('toolbar')!;
const host = document.getElementById('grid')!;
const themeBtn = document.getElementById('theme-toggle') as HTMLButtonElement;
(document.getElementById('repo-link') as HTMLAnchorElement).href = REPO_URL;
document.getElementById('version')!.textContent = `v${VERSION}`;

// The demo opens in the light theme, whatever the computer is set to.
// The button switches to dark, and that choice is remembered.
let theme: DemoTheme = localStorage.getItem('huzkar-demo-theme') === 'dark' ? 'dark' : 'light';
let current: DemoHandle | null = null;

function applyTheme(): void {
  document.documentElement.dataset.theme = theme;
  themeBtn.textContent = theme === 'dark' ? 'Light theme' : 'Dark theme';
  themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
}

themeBtn.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('huzkar-demo-theme', theme);
  applyTheme();
  current?.setTheme(theme);
});

for (const d of demos) {
  const a = document.createElement('a');
  a.href = `#${d.id}`;
  a.textContent = d.label;
  a.dataset.id = d.id;
  nav.appendChild(a);
}

function show(): void {
  const id = location.hash.replace('#', '');
  const demo = demos.find((d) => d.id === id) ?? demos[0];
  current?.destroy();
  toolbar.textContent = '';
  host.textContent = '';
  // the React example draws its own toolbar inside its component
  toolbar.hidden = demo.id === 'react';
  host.classList.toggle('grid-wrap', demo.id !== 'react');
  host.classList.toggle('react-host', demo.id === 'react');
  title.textContent = demo.title;
  summary.textContent = demo.summary;
  document.title = `${demo.label} · Huzkar Grid`;
  for (const a of Array.from(nav.children) as HTMLAnchorElement[]) {
    if (a.dataset.id === demo.id) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  current = demo.mount(host, toolbar, theme);
}

applyTheme();
window.addEventListener('hashchange', show);
show();
