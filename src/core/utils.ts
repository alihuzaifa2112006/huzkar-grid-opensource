export const isBlank = (v: any): boolean => v === null || v === undefined || v === '';

/** Read `a.b.c` from an object. */
export function getPath(obj: any, path: string | undefined | null): any {
  if (obj == null || !path) return undefined;
  if (path.indexOf('.') < 0) return obj[path];
  let cur = obj;
  for (const part of path.split('.')) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** Write `a.b.c` on an object, creating the objects on the way. */
export function setPath(obj: any, path: string, value: any): void {
  if (obj == null) return;
  if (path.indexOf('.') < 0) {
    obj[path] = value;
    return;
  }
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string | null,
  text?: string | null
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

export function icon(markup: string, cls?: string): HTMLSpanElement {
  const s = h('span', 'hz-icon' + (cls ? ' ' + cls : ''));
  s.innerHTML = markup;
  s.setAttribute('aria-hidden', 'true');
  return s;
}

export const clamp = (v: number, min: number, max: number): number => (v < min ? min : v > max ? max : v);

export function debounce<T extends (...args: any[]) => void>(fn: T, ms: number): T & { cancel(): void; flush(): void } {
  let timer: any = null;
  let lastArgs: any[] | null = null;
  const wrapped: any = (...args: any[]) => {
    lastArgs = args;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const a = lastArgs!;
      lastArgs = null;
      fn(...a);
    }, ms);
  };
  wrapped.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    lastArgs = null;
  };
  wrapped.flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    const a = lastArgs!;
    lastArgs = null;
    fn(...a);
  };
  return wrapped;
}

export function escapeHtml(s: any): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function toArray<T>(v: T | T[] | null | undefined): T[] {
  return v == null ? [] : Array.isArray(v) ? v : [v];
}

export function sameArray(a: any[], b: any[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

const collator: Intl.Collator | null =
  typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;

/** Blanks first, numbers numerically, dates by time, text naturally ("item 2" before "item 10") and case-insensitively. */
export function defaultComparator(a: any, b: any): number {
  const aBlank = a === null || a === undefined || a === '';
  const bBlank = b === null || b === undefined || b === '';
  if (aBlank || bBlank) return aBlank === bBlank ? 0 : aBlank ? -1 : 1;
  const ta = typeof a;
  const tb = typeof b;
  if (ta === 'number' && tb === 'number') return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (ta === 'boolean' && tb === 'boolean') return a === b ? 0 : a ? 1 : -1;
  const sa = ta === 'string' ? a : String(a);
  const sb = tb === 'string' ? b : String(b);
  return collator ? collator.compare(sa, sb) : sa < sb ? -1 : sa > sb ? 1 : 0;
}

/**
 * Turn a cell value into a Date. Accepts Date objects, timestamps, `yyyy-mm-dd` (with or without time)
 * and `dd/mm/yyyy`. Dates without a time zone are read as local time, so the day never shifts.
 */
export function toDate(v: any): Date | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v === 'number') return new Date(v);
  if (typeof v !== 'string') return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(v);
  if (m) {
    if (/([zZ]|[+-]\d{2}:?\d{2})$/.test(v)) {
      const d = new Date(v);
      return isNaN(d.getTime()) ? null : d;
    }
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(v);
  if (m) {
    let day = +m[1];
    let month = +m[2];
    if (month > 12 && day <= 12) [day, month] = [month, day];
    return new Date(+m[3], month - 1, day);
  }
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

const pad2 = (n: number): string => (n < 10 ? '0' + n : String(n));

/** Local `yyyy-mm-dd`. */
export function dateToIso(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const INTERACTIVE = 'button,a[href],input,select,textarea,label,[contenteditable=""],[contenteditable="true"],[data-hz-interactive]';

/** True when the event target is a control inside `within` that should keep the click or key for itself. */
export function isInteractive(target: EventTarget | null, within?: Element | null): boolean {
  const el = target as Element | null;
  if (!el || typeof el.closest !== 'function') return false;
  const hit = el.closest(INTERACTIVE);
  return !!hit && (!within || (within.contains(hit) && hit !== within));
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Apply a style object, remembering the keys so they can be cleared on the next refresh. */
export function applyStyle(el: HTMLElement, style: Record<string, any> | null | undefined, prevKeys: string[] | undefined): string[] | undefined {
  if (prevKeys) for (const k of prevKeys) setStyleProp(el, k, '');
  if (!style) return undefined;
  const keys = Object.keys(style);
  for (const k of keys) setStyleProp(el, k, style[k]);
  return keys;
}

function setStyleProp(el: HTMLElement, key: string, value: any): void {
  const v = value == null ? '' : String(value);
  if (key.indexOf('-') >= 0) el.style.setProperty(key, v);
  else (el.style as any)[key] = v;
}

export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "firstName" -> "First Name" */
export function humanize(field: string): string {
  const last = field.split('.').pop() || field;
  return last
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}
