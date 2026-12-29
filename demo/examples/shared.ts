export type DemoTheme = 'light' | 'dark';

export interface DemoHandle {
  destroy(): void;
  setTheme(theme: DemoTheme): void;
}

export interface Demo {
  id: string;
  label: string;
  title: string;
  summary: string;
  mount(host: HTMLElement, toolbar: HTMLElement, theme: DemoTheme): DemoHandle;
}

export function button(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = primary ? 'btn btn-primary' : 'btn';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

export function searchBox(label: string, onInput: (value: string) => void): HTMLElement {
  const wrap = document.createElement('label');
  wrap.className = 'search';
  const text = document.createElement('span');
  text.className = 'visually-hidden';
  text.textContent = label;
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = label;
  input.addEventListener('input', () => onInput(input.value));
  wrap.append(text, input);
  return wrap;
}

export function note(text = ''): HTMLElement {
  const s = document.createElement('span');
  s.className = 'toolbar-note';
  s.setAttribute('aria-live', 'polite');
  s.textContent = text;
  return s;
}

/** Makes the grid of the current example available in the browser console as `grid`. */
export function expose(api: unknown): void {
  (window as any).grid = api;
}
