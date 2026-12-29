import type { Grid } from './grid';
import type { Column } from './columns';
import type { RowNode } from './rowModel';
import type { CellRange } from './types';
import { h } from './utils';

export interface SelectionConfig {
  mode: 'single' | 'multi' | null;
  /** Show the grid's own checkbox column. */
  autoColumn: boolean;
  headerCheckbox: boolean;
  /** Clicking a row selects it. */
  click: boolean;
  /** A plain click toggles the row (no Ctrl needed). */
  toggleOnClick: boolean;
  selectAll: 'all' | 'filtered' | 'currentPage';
  isRowSelectable: ((node: RowNode) => boolean) | null;
}

export class SelectionService {
  cfg: SelectionConfig;
  private selected = new Map<string, RowNode>();
  private anchor: RowNode | null = null;

  constructor(private grid: Grid) {
    this.cfg = this.read();
  }

  private read(): SelectionConfig {
    const o = this.grid.options;
    const rs = o.rowSelection;
    const none: SelectionConfig = {
      mode: null,
      autoColumn: false,
      headerCheckbox: false,
      click: false,
      toggleOnClick: false,
      selectAll: 'all',
      isRowSelectable: null,
    };
    if (!rs) return none;
    if (typeof rs === 'string') {
      return {
        mode: rs === 'multiple' ? 'multi' : 'single',
        autoColumn: false,
        headerCheckbox: false,
        click: !o.suppressRowClickSelection,
        toggleOnClick: !!o.rowMultiSelectWithClick,
        selectAll: 'all',
        isRowSelectable: o.isRowSelectable ?? null,
      };
    }
    const multi = rs.mode === 'multiRow';
    return {
      mode: multi ? 'multi' : 'single',
      autoColumn: rs.checkboxes !== false,
      headerCheckbox: multi && rs.headerCheckbox !== false,
      click: !!rs.enableClickSelection,
      toggleOnClick: !!rs.enableSelectionWithoutKeys,
      selectAll: rs.selectAll ?? 'all',
      isRowSelectable: rs.isRowSelectable ?? o.isRowSelectable ?? null,
    };
  }

  /** Re-read the options. Returns true if the checkbox column appeared or disappeared. */
  configure(): boolean {
    const before = this.cfg.autoColumn;
    this.cfg = this.read();
    if (!this.cfg.mode) this.clear('api');
    for (const n of this.grid.rowModel.leafNodes) n.selectable = this.isSelectable(n);
    return before !== this.cfg.autoColumn;
  }

  isSelectable(node: RowNode): boolean {
    if (node.footer || node.detail || node.rowPinned || node._filler) return false;
    return this.cfg.isRowSelectable ? !!this.cfg.isRowSelectable(node) : true;
  }

  private isPureGroup(node: RowNode): boolean {
    return node.group && (node.data === undefined || node.data === null);
  }

  /** true / false, or undefined when a group is partly selected. */
  stateOf(node: RowNode): boolean | undefined {
    if (!this.isPureGroup(node)) return node.selected;
    const leaves = node.allLeafChildren ?? [];
    let total = 0;
    let on = 0;
    for (const l of leaves) {
      if (!l.selectable) continue;
      total++;
      if (l.selected) on++;
    }
    return total === 0 || on === 0 ? false : on === total ? true : undefined;
  }

  setNodes(nodes: RowNode[], value: boolean, opts: { clearOthers?: boolean; source: string }): void {
    if (!this.cfg.mode) return;
    let targets: RowNode[] = [];
    for (const n of nodes) {
      if (this.isPureGroup(n)) {
        for (const l of n.allLeafChildren ?? []) targets.push(l);
      } else targets.push(n);
    }
    targets = targets.filter((n) => n.selectable);
    let clearOthers = !!opts.clearOthers;
    if (this.cfg.mode === 'single' && value) {
      targets = targets.slice(0, 1);
      clearOthers = true;
    }
    const changed: RowNode[] = [];
    if (clearOthers) {
      const keep = new Set(value ? targets : []);
      for (const n of Array.from(this.selected.values())) {
        if (keep.has(n)) continue;
        n.selected = false;
        this.selected.delete(n.id);
        changed.push(n);
      }
    }
    for (const n of targets) {
      if (n.selected === value) continue;
      n.selected = value;
      if (value) this.selected.set(n.id, n);
      else this.selected.delete(n.id);
      changed.push(n);
    }
    if (changed.length) this.fire(changed, opts.source);
  }

  private fire(changed: RowNode[], source: string): void {
    const g = this.grid;
    g.rows.updateSelection();
    g.header.updateSelectAll();
    g.chrome.updateStatus();
    if (g.hasListener('rowSelected')) {
      for (const n of changed) {
        g.emit('rowSelected', { node: n, data: n.data, rowIndex: n.rowIndex, rowPinned: n.rowPinned, source });
      }
    }
    g.emit('selectionChanged', { source });
  }

  clear(source: string): void {
    if (!this.selected.size) return;
    const changed = Array.from(this.selected.values());
    for (const n of changed) n.selected = false;
    this.selected.clear();
    this.fire(changed, source);
  }

  /** Forget rows that no longer exist (after new rowData or a transaction). */
  prune(): void {
    const rm = this.grid.rowModel;
    const gone: RowNode[] = [];
    for (const [id, n] of this.selected) {
      if (rm.byId.get(id) !== n) {
        n.selected = false;
        this.selected.delete(id);
        gone.push(n);
      }
    }
    if (this.anchor && rm.byId.get(this.anchor.id) !== this.anchor) this.anchor = null;
    if (gone.length) this.fire(gone, 'rowDataChanged');
  }

  getSelectedNodes(): RowNode[] {
    return Array.from(this.selected.values()).sort((a, b) => a.sourceRowIndex - b.sourceRowIndex);
  }

  count(): number {
    return this.selected.size;
  }

  private scopeNodes(scope: 'all' | 'filtered' | 'currentPage'): RowNode[] {
    const rm = this.grid.rowModel;
    if (scope === 'currentPage') return rm.displayed.filter((n) => !n.detail && !n.footer && !this.isPureGroup(n));
    if (scope === 'filtered') return rm.filteredLeaves;
    return rm.leafNodes;
  }

  selectAll(scope: 'all' | 'filtered' | 'currentPage' = this.cfg.selectAll, source = 'api'): void {
    if (this.cfg.mode !== 'multi') return;
    this.setNodes(this.scopeNodes(scope), true, { source });
  }

  deselectAll(scope: 'all' | 'filtered' | 'currentPage' = 'all', source = 'api'): void {
    if (scope === 'all') this.clear(source);
    else this.setNodes(this.scopeNodes(scope), false, { source });
  }

  /** State of the header checkbox. */
  headerState(scope: 'all' | 'filtered' | 'currentPage' = this.cfg.selectAll): boolean | undefined {
    const nodes = this.scopeNodes(scope);
    let total = 0;
    let on = 0;
    for (const n of nodes) {
      if (!n.selectable) continue;
      total++;
      if (n.selected) on++;
    }
    return total === 0 || on === 0 ? false : on === total ? true : undefined;
  }

  onRowClick(node: RowNode, e: MouseEvent): void {
    const c = this.cfg;
    if (!c.mode || !c.click || node.footer || node.detail || node.rowPinned) return;
    const multiKey = e.ctrlKey || e.metaKey;
    if (c.mode === 'multi' && e.shiftKey && this.anchor) {
      this.selectRange(this.anchor, node, !multiKey);
      return;
    }
    const current = this.stateOf(node);
    if (c.mode === 'multi' && (multiKey || c.toggleOnClick)) {
      this.setNodes([node], !current, { source: 'rowClicked' });
    } else if (multiKey && current) {
      this.setNodes([node], false, { source: 'rowClicked' });
    } else {
      this.setNodes([node], true, { clearOthers: true, source: 'rowClicked' });
    }
    this.anchor = node;
  }

  private selectRange(from: RowNode, to: RowNode, clearOthers: boolean): void {
    const rows = this.grid.rowModel.displayed;
    if (from.rowIndex === null || to.rowIndex === null) {
      this.setNodes([to], true, { source: 'rowClicked' });
      return;
    }
    const lo = Math.min(from.rowIndex, to.rowIndex);
    const hi = Math.max(from.rowIndex, to.rowIndex);
    const nodes = rows.slice(lo, hi + 1).filter((n) => !n.detail && !n.footer && !this.isPureGroup(n));
    this.setNodes(nodes, true, { clearOthers, source: 'rowClicked' });
  }

  /** A checkbox bound to the row's selection. */
  createCheckbox(node: RowNode): HTMLInputElement {
    const g = this.grid;
    const box = h('input', 'hz-checkbox hz-row-checkbox');
    box.type = 'checkbox';
    box.setAttribute('aria-label', g.t('selectRow', 'Select row'));
    this.syncCheckbox(box, node);
    box.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.cfg.mode === 'multi' && e.shiftKey && this.anchor && box.checked) this.selectRange(this.anchor, node, false);
      else this.setNodes([node], box.checked, { source: 'checkboxSelected' });
      this.anchor = node;
      this.syncCheckbox(box, node);
    });
    box.addEventListener('dblclick', (e) => e.stopPropagation());
    return box;
  }

  syncCheckbox(box: HTMLInputElement, node: RowNode): void {
    const state = this.stateOf(node);
    box.checked = state === true;
    box.indeterminate = state === undefined;
    const usable = this.isPureGroup(node) ? this.cfg.mode === 'multi' && !node.footer : node.selectable;
    box.disabled = !usable;
  }
}

interface RangeDef {
  startRow: number;
  endRow: number;
  startCol: Column;
  endCol: Column;
}

interface NormRange {
  top: number;
  bottom: number;
  cols: Column[];
  ids: Set<string>;
}

/** Rectangular cell selections (ranges). */
export class RangeService {
  private defs: RangeDef[] = [];
  private norm: NormRange[] = [];
  /** A range of one cell is just the focused cell: it gets no fill. */
  private single = false;

  constructor(private grid: Grid) {}

  enabled(): boolean {
    const o = this.grid.options;
    return !!(o.cellSelection || o.enableRangeSelection);
  }

  isEmpty(): boolean {
    return this.defs.length === 0;
  }

  start(rowIndex: number, col: Column, add = false): void {
    if (!add) this.defs = [];
    this.defs.push({ startRow: rowIndex, endRow: rowIndex, startCol: col, endCol: col });
    this.changed();
  }

  extendTo(rowIndex: number, col: Column): void {
    const r = this.defs[this.defs.length - 1];
    if (!r) {
      this.start(rowIndex, col);
      return;
    }
    if (r.endRow === rowIndex && r.endCol === col) return;
    r.endRow = rowIndex;
    r.endCol = col;
    this.changed();
  }

  set(defs: RangeDef[]): void {
    this.defs = defs;
    this.changed();
  }

  clear(silent = false): void {
    if (!this.defs.length) return;
    this.defs = [];
    if (silent) this.normalize();
    else this.changed();
  }

  private normalize(): void {
    const cols = this.grid.columns.displayed;
    const max = this.grid.rowModel.displayed.length - 1;
    this.norm = [];
    for (const d of this.defs) {
      const a = cols.indexOf(d.startCol);
      const b = cols.indexOf(d.endCol);
      if (a < 0 || b < 0 || max < 0) continue;
      const list = cols.slice(Math.min(a, b), Math.max(a, b) + 1);
      this.norm.push({
        top: Math.max(0, Math.min(d.startRow, d.endRow)),
        bottom: Math.min(max, Math.max(d.startRow, d.endRow)),
        cols: list,
        ids: new Set(list.map((c) => c.colId)),
      });
    }
    const only = this.norm.length === 1 ? this.norm[0] : null;
    this.single = !!only && only.top === only.bottom && only.cols.length === 1;
  }

  /** Call after the displayed rows or columns changed. */
  revalidate(): void {
    this.normalize();
  }

  private changed(): void {
    const g = this.grid;
    this.normalize();
    g.rows.updateRanges();
    g.chrome.updateStatus();
    g.emit('cellSelectionChanged', {});
    g.emit('rangeSelectionChanged', {});
  }

  normalized(): NormRange[] {
    return this.norm;
  }

  getCellRanges(): CellRange[] {
    return this.norm.map((r) => ({ startRow: r.top, endRow: r.bottom, columns: r.cols.slice() }));
  }

  /** Number of cells in all ranges. */
  cellCount(): number {
    return this.norm.reduce((n, r) => n + (r.bottom - r.top + 1) * r.cols.length, 0);
  }

  /** CSS classes for a cell: range fill plus the border on the outer edges. */
  classesFor(rowIndex: number, col: Column): string {
    if (this.single) return '';
    for (const r of this.norm) {
      if (rowIndex < r.top || rowIndex > r.bottom || !r.ids.has(col.colId)) continue;
      let cls = ' hz-cell-range';
      if (rowIndex === r.top) cls += ' hz-range-top';
      if (rowIndex === r.bottom) cls += ' hz-range-bottom';
      if (col === r.cols[0]) cls += ' hz-range-left';
      if (col === r.cols[r.cols.length - 1]) cls += ' hz-range-right';
      return cls;
    }
    return '';
  }

  /** Count / sum / average of the numbers in the ranges, for the status bar. */
  aggregate(): { count: number; numbers: number; sum: number; min: number; max: number } | null {
    const g = this.grid;
    const cells = this.cellCount();
    if (cells < 2 || cells > 500000) return null;
    let count = 0;
    let numbers = 0;
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    for (const r of this.norm) {
      for (let i = r.top; i <= r.bottom; i++) {
        const node = g.rowModel.displayed[i];
        if (!node || node.detail) continue;
        for (const col of r.cols) {
          const v = g.getValue(col, node);
          if (v === null || v === undefined || v === '') continue;
          count++;
          if (typeof v === 'number' && !isNaN(v)) {
            numbers++;
            sum += v;
            if (v < min) min = v;
            if (v > max) max = v;
          }
        }
      }
    }
    return { count, numbers, sum, min, max };
  }
}
