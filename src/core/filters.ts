import type { Grid } from './grid';
import type { Column } from './columns';
import type { RowNode } from './rowModel';
import type { FilterParams } from './types';
import { dateToIso, defaultComparator, isBlank, startOfDay, toDate } from './utils';

export type FilterKind = 'text' | 'number' | 'date' | 'set';

export const FILTER_OPTIONS: Record<Exclude<FilterKind, 'set'>, string[]> = {
  text: ['contains', 'notContains', 'equals', 'notEqual', 'startsWith', 'endsWith', 'blank', 'notBlank'],
  number: ['equals', 'notEqual', 'greaterThan', 'greaterThanOrEqual', 'lessThan', 'lessThanOrEqual', 'inRange', 'blank', 'notBlank'],
  date: ['equals', 'notEqual', 'lessThan', 'greaterThan', 'inRange', 'blank', 'notBlank'],
};

/** Which filter a column uses, from `colDef.filter` (names of other grids' filters are understood too). */
export function filterKind(col: Column): FilterKind | null {
  const d = col.colDef;
  const f = d.filter;
  if (!f) return null;
  if (typeof f === 'string') {
    const s = f.toLowerCase();
    if (s.indexOf('number') >= 0) return 'number';
    if (s.indexOf('date') >= 0) return 'date';
    if (s.indexOf('set') >= 0 || s.indexOf('multi') >= 0) return 'set';
    return 'text';
  }
  if (d.cellDataType === 'number') return 'number';
  if (d.cellDataType === 'date' || d.cellDataType === 'dateString') return 'date';
  if (d.cellDataType === 'boolean') return 'set';
  return 'text';
}

/** Key of a value in a set filter. Blank values share the key null. */
export function setKey(v: any): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return dateToIso(v);
  return String(v);
}

type Test = (cellValue: any) => boolean;

function compileCondition(kind: FilterKind, c: any, params: FilterParams): Test | null {
  const type: string = c.type || (kind === 'text' ? 'contains' : 'equals');
  if (type === 'blank' || type === 'empty') return (v) => isBlank(v);
  if (type === 'notBlank') return (v) => !isBlank(v);

  if (kind === 'number') {
    const f = isBlank(c.filter) ? NaN : Number(c.filter);
    const to = isBlank(c.filterTo) ? NaN : Number(c.filterTo);
    if (isNaN(f) || (type === 'inRange' && isNaN(to))) return null;
    const lo = Math.min(f, to);
    const hi = Math.max(f, to);
    return (v) => {
      const n = typeof v === 'number' ? v : isBlank(v) ? NaN : Number(v);
      if (isNaN(n)) return type === 'notEqual';
      switch (type) {
        case 'equals':
          return n === f;
        case 'notEqual':
          return n !== f;
        case 'greaterThan':
          return n > f;
        case 'greaterThanOrEqual':
          return n >= f;
        case 'lessThan':
          return n < f;
        case 'lessThanOrEqual':
          return n <= f;
        case 'inRange':
          return n >= lo && n <= hi;
        default:
          return true;
      }
    };
  }

  if (kind === 'date') {
    const from = toDate(c.dateFrom ?? c.filter);
    const to = toDate(c.dateTo ?? c.filterTo);
    if (!from || (type === 'inRange' && !to)) return null;
    const fromDay = new Date(startOfDay(from));
    const toDay = to ? new Date(startOfDay(to)) : null;
    // <0 when the cell is before the filter date, 0 when it is the same day, >0 when after
    const compare = (filterDate: Date, cell: any): number => {
      if (params.comparator) return params.comparator(filterDate, cell);
      const d = toDate(cell);
      return d ? startOfDay(d) - filterDate.getTime() : NaN;
    };
    return (v) => {
      if (isBlank(v)) return type === 'notEqual';
      const a = compare(fromDay, v);
      if (isNaN(a)) return type === 'notEqual';
      switch (type) {
        case 'equals':
          return a === 0;
        case 'notEqual':
          return a !== 0;
        case 'lessThan':
          return a < 0;
        case 'greaterThan':
          return a > 0;
        case 'inRange': {
          const b = compare(toDay!, v);
          return a >= 0 && b <= 0;
        }
        default:
          return true;
      }
    };
  }

  // text
  const fmt = params.textFormatter ?? (params.caseSensitive ? (s: string) => s : (s: string) => s.toLowerCase());
  if (isBlank(c.filter)) return null;
  const f = fmt(String(c.filter));
  return (v) => {
    if (isBlank(v)) return type === 'notContains' || type === 'notEqual';
    const s = fmt(String(v));
    switch (type) {
      case 'contains':
        return s.indexOf(f) >= 0;
      case 'notContains':
        return s.indexOf(f) < 0;
      case 'equals':
        return s === f;
      case 'notEqual':
        return s !== f;
      case 'startsWith':
        return s.startsWith(f);
      case 'endsWith':
        return s.endsWith(f);
      default:
        return true;
    }
  };
}

export function compileModel(col: Column, model: any): Test | null {
  if (!model) return null;
  const params: FilterParams = col.colDef.filterParams || {};
  if (model.filterType === 'set' || Array.isArray(model.values)) {
    const allowed = new Set<string | null>((model.values || []).map((v: any) => setKey(v)));
    return (v) => {
      if (Array.isArray(v)) {
        if (!v.length) return allowed.has(null);
        for (const x of v) if (allowed.has(setKey(x))) return true;
        return false;
      }
      return allowed.has(setKey(v));
    };
  }
  const kind: FilterKind = model.filterType || filterKind(col) || 'text';
  const conds: any[] = model.conditions ?? [model.condition1, model.condition2].filter(Boolean);
  if (conds.length) {
    const tests = conds.map((c) => compileCondition(kind, c, params)).filter(Boolean) as Test[];
    if (!tests.length) return null;
    if (tests.length === 1) return tests[0];
    return model.operator === 'OR' ? (v) => tests.some((t) => t(v)) : (v) => tests.every((t) => t(v));
  }
  return compileCondition(kind, model, params);
}

export class FilterManager {
  model: Record<string, any> = {};

  constructor(private grid: Grid) {}

  kind(col: Column): FilterKind | null {
    return filterKind(col);
  }

  isColumnActive(colId: string): boolean {
    return this.model[colId] != null;
  }

  isAnyColumnActive(): boolean {
    for (const k in this.model) if (this.model[k] != null) return true;
    return false;
  }

  getModel(): Record<string, any> {
    return { ...this.model };
  }

  setModel(model: Record<string, any> | null | undefined, source = 'api'): void {
    const next: Record<string, any> = {};
    const changed: Column[] = [];
    for (const key in model || {}) {
      const col = this.grid.columns.get(key);
      if (col && model![key] != null) next[col.colId] = model![key];
    }
    for (const id of new Set([...Object.keys(this.model), ...Object.keys(next)])) {
      if (this.model[id] !== next[id]) {
        const col = this.grid.columns.get(id);
        if (col) changed.push(col);
      }
    }
    this.model = next;
    this.grid.onFilterModelChanged(source, changed);
  }

  setColumnModel(col: Column, model: any, source = 'api'): void {
    if (model == null) {
      if (!(col.colId in this.model)) return;
      delete this.model[col.colId];
    } else {
      this.model[col.colId] = model;
    }
    this.grid.onFilterModelChanged(source, [col]);
  }

  cellValue(col: Column, node: RowNode): any {
    const d = col.colDef;
    if (d.filterValueGetter) return d.filterValueGetter(this.grid.valueGetterParams(col, node));
    return this.grid.getLeafValue(col, node);
  }

  /** The combined test of column filters, quick filter and external filter; null when nothing filters. */
  buildPredicate(): ((node: RowNode) => boolean) | null {
    const g = this.grid;
    const o = g.options;
    const tests: [Column, Test][] = [];
    for (const colId in this.model) {
      const col = g.columns.get(colId);
      if (!col) continue;
      const test = compileModel(col, this.model[colId]);
      if (test) tests.push([col, test]);
    }
    const quick = String(o.quickFilterText ?? '').trim().toLowerCase();
    const words = quick ? quick.split(/\s+/) : [];
    const external = o.doesExternalFilterPass && (!o.isExternalFilterPresent || o.isExternalFilterPresent()) ? o.doesExternalFilterPass : null;
    if (!tests.length && !words.length && !external) return null;
    return (node) => {
      for (let i = 0; i < tests.length; i++) if (!tests[i][1](this.cellValue(tests[i][0], node))) return false;
      if (words.length) {
        const text = this.quickText(node);
        for (const w of words) if (text.indexOf(w) < 0) return false;
      }
      return !external || !!external(node);
    };
  }

  private quickText(node: RowNode): string {
    if (node._qf === null) {
      const g = this.grid;
      const parts: string[] = [];
      for (const col of g.columns.all) {
        const d = col.colDef;
        const v = g.getLeafValue(col, node);
        if (d.getQuickFilterText) {
          parts.push(d.getQuickFilterText({ value: v, node, data: node.data, colDef: d, column: col, api: g, context: g.options.context }) ?? '');
          continue;
        }
        if (v === null || v === undefined || v === '') continue;
        if (typeof v !== 'object' || v instanceof Date) parts.push(String(v));
        if (d.valueFormatter) parts.push(g.formatValue(col, node, v) ?? '');
      }
      node._qf = parts.join('\u0001').toLowerCase();
    }
    return node._qf;
  }

  invalidateQuickText(): void {
    for (const n of this.grid.rowModel.leafNodes) n._qf = null;
  }

  /** Distinct values of a column, for the set filter. */
  uniqueValues(col: Column): { key: string | null; label: string }[] {
    const g = this.grid;
    const d = col.colDef;
    const fixed = d.filterParams?.values;
    const map = new Map<string | null, any>();
    const add = (v: any): void => {
      const k = setKey(v);
      if (!map.has(k)) map.set(k, v);
    };
    if (Array.isArray(fixed)) fixed.forEach(add);
    else {
      for (const n of g.rowModel.leafNodes) {
        const v = this.cellValue(col, n);
        if (Array.isArray(v)) v.length ? v.forEach(add) : add(null);
        else add(v);
      }
    }
    const entries = Array.from(map.entries()).sort((a, b) =>
      a[0] === null ? -1 : b[0] === null ? 1 : defaultComparator(a[1], b[1])
    );
    return entries.map(([key, raw]) => ({
      key,
      label: key === null ? g.t('blanks', '(Blanks)') : (d.valueFormatter ? g.formatValue(col, null, raw) : null) ?? key,
    }));
  }
}
