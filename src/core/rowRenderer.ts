import type { Grid } from './grid';
import type { Column } from './columns';
import type { RowNode } from './rowModel';
import { createExpander, mountComponent, resolveComponent, type ComponentHandle } from './components';
import { tooltipValue } from './chrome';
import { applyStyle, h, sameArray, toArray } from './utils';

export interface CellComp {
  el: HTMLElement;
  /** Where the content goes: the cell itself, or an inner wrapper for auto-height cells. */
  host: HTMLElement;
  col: Column;
  rc: RowComp;
  handle: ComponentHandle | null;
  comp: any;
  box: boolean;
  styleKeys?: string[];
}

export interface RowComp {
  owner: Grid;
  node: RowNode;
  el: HTMLElement;
  left: HTMLElement | null;
  center: HTMLElement | null;
  right: HTMLElement | null;
  cells: Map<string, CellComp>;
  full: boolean;
  fullEl: HTMLElement | null;
  fullHandle: ComponentHandle | null;
  section: 'body' | 'top' | 'bottom';
  styleKeys?: string[];
}

const RANGE_CLASSES = ['hz-cell-range', 'hz-range-top', 'hz-range-bottom', 'hz-range-left', 'hz-range-right'];

/** Creates, recycles and updates the row and cell elements. Only rows and columns in view exist in the DOM. */
export class RowRenderer {
  private comps = new Map<string, RowComp>();
  private pinnedTop: RowComp[] = [];
  private pinnedBottom: RowComp[] = [];
  private centerCols: Column[] = [];
  private first = 0;
  private last = -1;
  private ro: ResizeObserver | null = null;
  private activeCell: HTMLElement | null = null;

  constructor(private grid: Grid) {
    if (typeof ResizeObserver !== 'undefined') this.ro = new ResizeObserver((entries) => this.onContentResize(entries));
  }

  // ------------------------------------------------------------ ranges

  private rowRange(): [number, number] {
    const g = this.grid;
    const o = g.options;
    const rm = g.rowModel;
    const n = rm.displayed.length;
    if (!n) return [0, -1];
    if (o.domLayout === 'autoHeight' || o.suppressRowVirtualisation) return [0, n - 1];
    const buffer = o.rowBuffer ?? 10;
    const top = g.eViewport.scrollTop;
    const first = Math.max(0, rm.indexAt(top) - buffer);
    const last = Math.min(n - 1, rm.indexAt(top + g.bodyHeight()) + buffer);
    return [first, last];
  }

  /** Work out which centre columns are in view. Returns true if the set changed. */
  private calcCenter(): boolean {
    const g = this.grid;
    const cm = g.columns;
    let cols = cm.center;
    const vw = g.viewportWidth;
    if (!g.options.suppressColumnVirtualisation && !cm.hasColSpan && vw > 0 && cols.length > 0) {
      const left = g.eViewport.scrollLeft;
      const [a, b] = cm.centerRange(left - 200, left + (vw - cm.leftWidth - cm.rightWidth) + 200);
      cols = cols.slice(a, b + 1);
    }
    const changed = !sameArray(cols, this.centerCols);
    this.centerCols = cols;
    return changed;
  }

  private forEach(cb: (rc: RowComp) => void): void {
    for (const rc of this.comps.values()) cb(rc);
    for (const rc of this.pinnedTop) cb(rc);
    for (const rc of this.pinnedBottom) cb(rc);
  }

  private keepAlive(rc: RowComp): boolean {
    const a = this.grid.edit.active;
    return !!a && !a.popup && a.node === rc.node;
  }

  // ------------------------------------------------------------ view sync

  /** Bring the DOM in line with the displayed rows. Rows that stay are updated in place. */
  refreshView(): void {
    const g = this.grid;
    const rm = g.rowModel;
    const [first, last] = this.rowRange();
    this.calcCenter();
    const keep = new Set<string>();
    const frag = document.createDocumentFragment();
    for (let i = first; i <= last; i++) {
      const node = rm.displayed[i];
      keep.add(node.id);
      const rc = this.comps.get(node.id);
      if (rc) {
        rc.node = node;
        this.refreshRow(rc);
      } else {
        const fresh = this.createRow(node, 'body');
        this.comps.set(node.id, fresh);
        frag.appendChild(fresh.el);
      }
    }
    for (const [id, rc] of this.comps) {
      if (keep.has(id)) continue;
      if (rc.node.rowIndex !== null && this.keepAlive(rc)) {
        this.refreshRow(rc);
        continue;
      }
      this.destroyRow(rc);
      this.comps.delete(id);
    }
    g.eRows.appendChild(frag);
    this.first = first;
    this.last = last;
    for (const rc of this.pinnedTop) this.refreshRow(rc);
    for (const rc of this.pinnedBottom) this.refreshRow(rc);
    this.syncActiveDescendant();
  }

  /** Scrolling: add the rows and columns that came into view and drop those that left. */
  onScroll(): void {
    const g = this.grid;
    const rm = g.rowModel;
    const [first, last] = this.rowRange();
    const centerChanged = this.calcCenter();
    if (first === this.first && last === this.last && !centerChanged) return;
    for (const [id, rc] of this.comps) {
      const i = rc.node.rowIndex;
      if (i === null || i < first || i > last) {
        if (i !== null && this.keepAlive(rc)) continue;
        this.destroyRow(rc);
        this.comps.delete(id);
      } else if (centerChanged && !rc.full) this.syncCells(rc, false);
    }
    const frag = document.createDocumentFragment();
    for (let i = first; i <= last; i++) {
      const node = rm.displayed[i];
      if (this.comps.has(node.id)) continue;
      const rc = this.createRow(node, 'body');
      this.comps.set(node.id, rc);
      frag.appendChild(rc.el);
    }
    g.eRows.appendChild(frag);
    if (centerChanged) {
      for (const rc of this.pinnedTop) this.syncCells(rc, false);
      for (const rc of this.pinnedBottom) this.syncCells(rc, false);
    }
    this.first = first;
    this.last = last;
    this.syncActiveDescendant();
  }

  /** Throw every row away and build the view again. */
  redraw(): void {
    for (const rc of this.comps.values()) this.destroyRow(rc);
    this.comps.clear();
    this.first = 0;
    this.last = -1;
    this.renderPinned();
    this.refreshView();
  }

  renderPinned(): void {
    const g = this.grid;
    for (const rc of this.pinnedTop) this.destroyRow(rc);
    for (const rc of this.pinnedBottom) this.destroyRow(rc);
    this.calcCenter();
    this.pinnedTop = g.pinnedTop.map((node) => {
      const rc = this.createRow(node, 'top');
      g.ePinnedTop.appendChild(rc.el);
      return rc;
    });
    this.pinnedBottom = g.pinnedBottom.map((node) => {
      const rc = this.createRow(node, 'bottom');
      g.ePinnedBottom.appendChild(rc.el);
      return rc;
    });
    g.ePinnedTop.style.display = this.pinnedTop.length ? '' : 'none';
    g.ePinnedBottom.style.display = this.pinnedBottom.length ? '' : 'none';
  }

  /** Column widths or offsets changed: move the cells, keep their content. */
  updateColumnPositions(): void {
    this.calcCenter();
    this.forEach((rc) => {
      if (rc.full) return;
      this.sizeSections(rc);
      this.syncCells(rc, false);
    });
  }

  /** Row heights changed: move the rows. */
  repositionRows(): void {
    for (const rc of this.comps.values()) {
      rc.el.style.top = `${rc.node.rowTop}px`;
      rc.el.style.height = `${rc.node.rowHeight}px`;
    }
  }

  // ------------------------------------------------------------ rows

  private isFullWidth(node: RowNode): boolean {
    const o = this.grid.options;
    if (node.detail) return true;
    if (node.rowPinned) return false;
    if (o.isFullWidthRow && o.isFullWidthRow({ rowNode: node })) return true;
    return node.group && !node.footer && !o.treeData && o.groupDisplayType === 'groupRows' && (node.data === undefined || node.data === null);
  }

  private createRow(node: RowNode, section: RowComp['section']): RowComp {
    const el = h('div', 'hz-row');
    el.setAttribute('role', 'row');
    const rc: RowComp = {
      owner: this.grid,
      node,
      el,
      left: null,
      center: null,
      right: null,
      cells: new Map(),
      full: this.isFullWidth(node),
      fullEl: null,
      fullHandle: null,
      section,
    };
    (el as any).__hzRow = rc;
    this.buildContent(rc);
    this.styleRow(rc);
    return rc;
  }

  private buildContent(rc: RowComp): void {
    if (rc.full) {
      this.buildFullWidth(rc);
      return;
    }
    const cm = this.grid.columns;
    if (cm.left.length) rc.el.appendChild((rc.left = h('div', 'hz-pin hz-pin-left')));
    rc.el.appendChild((rc.center = h('div', 'hz-center')));
    if (cm.right.length) rc.el.appendChild((rc.right = h('div', 'hz-pin hz-pin-right')));
    this.sizeSections(rc);
    this.syncCells(rc, false);
  }

  private clearContent(rc: RowComp): void {
    for (const cc of rc.cells.values()) this.destroyCell(cc);
    rc.cells.clear();
    rc.fullHandle?.destroy();
    rc.fullHandle = null;
    if (rc.fullEl && this.ro) {
      const d = rc.fullEl.querySelector(':scope > .hz-detail');
      if (d) this.ro.unobserve(d);
    }
    rc.fullEl = null;
    rc.left = rc.center = rc.right = null;
    rc.el.textContent = '';
  }

  private sizeSections(rc: RowComp): void {
    const cm = this.grid.columns;
    if (rc.left) rc.left.style.width = `${cm.leftWidth}px`;
    if (rc.center) rc.center.style.width = `${cm.centerWidth}px`;
    if (rc.right) rc.right.style.width = `${cm.rightWidth}px`;
  }

  private refreshRow(rc: RowComp): void {
    const cm = this.grid.columns;
    const full = this.isFullWidth(rc.node);
    const sectionsChanged = !full && (!!rc.left !== cm.left.length > 0 || !!rc.right !== cm.right.length > 0);
    if (full !== rc.full || sectionsChanged) {
      this.clearContent(rc);
      rc.full = full;
      this.buildContent(rc);
    } else if (full) {
      this.refreshFullWidth(rc);
    } else {
      this.sizeSections(rc);
      this.syncCells(rc, true);
    }
    this.styleRow(rc);
  }

  private styleRow(rc: RowComp): void {
    const g = this.grid;
    const o = g.options;
    const node = rc.node;
    const el = rc.el;
    const idx = node.rowIndex ?? 0;
    let cls = 'hz-row';
    if (rc.section === 'body') cls += idx % 2 ? ' hz-row-odd' : ' hz-row-even';
    else cls += ' hz-row-pinned';
    if (rc.full) cls += ' hz-row-full';
    if (node.detail) cls += ' hz-row-detail';
    if (node.footer) cls += ' hz-row-footer';
    else if (node.group) cls += ' hz-row-group';
    if (node.level > 0) cls += ` hz-row-level-${node.level}`;
    const selected = !node.detail && g.selection.cfg.mode !== null && g.selection.stateOf(node) === true;
    if (selected) cls += ' hz-row-selected';
    const f = g.nav.focus;
    if (rc.full && rc.section === 'body' && f && f.rowIndex === node.rowIndex) cls += ' hz-row-focus';

    if (!node.detail) {
      const p = { node, data: node.data, rowIndex: idx, api: g, context: o.context };
      if (o.rowClass) cls += ' ' + toArray(o.rowClass).join(' ');
      if (o.getRowClass) {
        const v = o.getRowClass(p);
        if (v) cls += ' ' + toArray(v).join(' ');
      }
      if (o.rowClassRules) {
        for (const k in o.rowClassRules) if (o.rowClassRules[k](p)) cls += ' ' + k;
      }
      const dynamic = o.getRowStyle ? o.getRowStyle(p) : null;
      const style = o.rowStyle || dynamic ? { ...(o.rowStyle || {}), ...(dynamic || {}) } : null;
      if (style || rc.styleKeys) rc.styleKeys = applyStyle(el, style, rc.styleKeys);
    }
    el.className = cls;
    el.setAttribute('row-id', node.id);
    if (rc.section === 'body') {
      el.style.top = `${node.rowTop}px`;
      el.setAttribute('aria-rowindex', String(idx + 1 + g.header.rowCount));
    }
    el.style.height = `${node.rowHeight}px`;
    if (g.selection.cfg.mode) el.setAttribute('aria-selected', String(selected));
    else el.removeAttribute('aria-selected');
    // line height follows a custom row height, but not the extra height of auto-height content
    const base = node.detail ? 0 : g.baseHeightOf(node);
    if (base && base !== g.rowHeight()) el.style.setProperty('--hz-row-h', `${base}px`);
    else el.style.removeProperty('--hz-row-h');
  }

  private destroyRow(rc: RowComp): void {
    for (const cc of rc.cells.values()) this.destroyCell(cc);
    rc.cells.clear();
    rc.fullHandle?.destroy();
    rc.fullHandle = null;
    if (rc.fullEl && this.ro) {
      const d = rc.fullEl.querySelector(':scope > .hz-detail');
      if (d) this.ro.unobserve(d);
    }
    rc.el.remove();
  }

  // ------------------------------------------------------------ full width rows

  private buildFullWidth(rc: RowComp): void {
    const g = this.grid;
    const o = g.options;
    const node = rc.node;
    const inner = (rc.fullEl = h('div', 'hz-full-width'));
    inner.setAttribute('role', 'gridcell');
    inner.setAttribute('aria-colspan', String(Math.max(1, g.columns.displayed.length)));
    rc.el.appendChild(inner);
    if (node.detail) {
      const d = g.detail.elementFor(node);
      inner.appendChild(d);
      if (o.detailRowAutoHeight && this.ro) this.ro.observe(d);
      return;
    }
    if (node.group && !(o.isFullWidthRow && o.isFullWidthRow({ rowNode: node }))) {
      this.fillGroupRow(rc, inner);
      return;
    }
    const comp = resolveComponent(g, o.fullWidthCellRenderer, 'renderer');
    if (comp) {
      rc.fullHandle = mountComponent(g, comp, this.fullWidthParams(rc), inner);
    }
  }

  private fullWidthParams(rc: RowComp): any {
    const g = this.grid;
    const o = g.options;
    return {
      node: rc.node,
      data: rc.node.data,
      rowIndex: rc.node.rowIndex,
      api: g,
      context: o.context,
      eParentOfValue: rc.fullEl,
      ...(o.fullWidthCellRendererParams || {}),
    };
  }

  private fillGroupRow(rc: RowComp, inner: HTMLElement): void {
    const g = this.grid;
    const node = rc.node;
    inner.classList.add('hz-group-row');
    inner.textContent = '';
    inner.style.paddingLeft = `calc(var(--hz-cell-px) + ${node.level * 18}px)`;
    inner.appendChild(createExpander(g, node));
    if (g.selection.cfg.mode === 'multi') inner.appendChild(g.selection.createCheckbox(node));
    const col = node.field ? g.columns.get(node.field) : null;
    if (col) inner.appendChild(h('span', 'hz-group-field', `${g.columns.getHeaderName(col)}:`));
    inner.appendChild(h('span', 'hz-group-value', g.groupKeyText(node)));
    if (node.allLeafChildren) inner.appendChild(h('span', 'hz-group-count', `(${node.allLeafChildren.length})`));
  }

  private refreshFullWidth(rc: RowComp): void {
    const o = this.grid.options;
    const node = rc.node;
    if (node.detail || !rc.fullEl) return;
    if (node.group && !(o.isFullWidthRow && o.isFullWidthRow({ rowNode: node }))) {
      this.fillGroupRow(rc, rc.fullEl);
      return;
    }
    if (rc.fullHandle && rc.fullHandle.refresh(this.fullWidthParams(rc))) return;
    rc.fullHandle?.destroy();
    rc.fullHandle = null;
    rc.fullEl.textContent = '';
    const comp = resolveComponent(this.grid, o.fullWidthCellRenderer, 'renderer');
    if (comp) rc.fullHandle = mountComponent(this.grid, comp, this.fullWidthParams(rc), rc.fullEl);
  }

  // ------------------------------------------------------------ cells

  /** For columns with `colSpan`: width of each spanning cell, and 0 for the cells it covers. */
  private computeSpans(node: RowNode): Map<string, number> {
    const g = this.grid;
    const cm = g.columns;
    const out = new Map<string, number>();
    for (const cols of [cm.left, cm.center, cm.right]) {
      let i = 0;
      while (i < cols.length) {
        const col = cols[i];
        const fn = col.colDef.colSpan;
        let n = 1;
        if (fn) {
          n = fn({ node, data: node.data, colDef: col.colDef, column: col, api: g, context: g.options.context }) || 1;
          n = Math.max(1, Math.min(Math.floor(n), cols.length - i));
        }
        if (n > 1) {
          let w = 0;
          for (let k = 0; k < n; k++) w += cols[i + k].width;
          out.set(col.colId, w);
          for (let k = 1; k < n; k++) out.set(cols[i + k].colId, 0);
        }
        i += n;
      }
    }
    return out;
  }

  /** Make the row's cells match the columns in view. With `refill`, existing cells are re-rendered too. */
  private syncCells(rc: RowComp, refill: boolean): void {
    const cm = this.grid.columns;
    const spans = cm.hasColSpan ? this.computeSpans(rc.node) : null;
    const want = new Set<string>();
    const place = (cols: Column[], parent: HTMLElement | null): void => {
      if (!parent) return;
      for (const col of cols) {
        const span = spans ? spans.get(col.colId) : undefined;
        if (span === 0) continue;
        want.add(col.colId);
        let cc = rc.cells.get(col.colId);
        if (!cc) {
          cc = this.createCell(rc, col);
          rc.cells.set(col.colId, cc);
          parent.appendChild(cc.el);
        } else {
          if (cc.el.parentElement !== parent) parent.appendChild(cc.el);
          if (refill) this.fillCell(cc);
        }
        cc.el.style.left = `${col.left}px`;
        cc.el.style.width = `${span ?? col.width}px`;
      }
    };
    place(cm.left, rc.left);
    place(this.centerCols, rc.center);
    place(cm.right, rc.right);
    for (const [id, cc] of rc.cells) {
      if (want.has(id)) continue;
      this.destroyCell(cc);
      rc.cells.delete(id);
    }
  }

  private createCell(rc: RowComp, col: Column): CellComp {
    const el = h('div');
    el.setAttribute('role', 'gridcell');
    el.setAttribute('col-id', col.colId);
    let host: HTMLElement = el;
    if (col.colDef.autoHeight) {
      host = h('div', 'hz-cell-inner');
      el.appendChild(host);
    }
    const cc: CellComp = { el, host, col, rc, handle: null, comp: null, box: false };
    (el as any).__hzCell = cc;
    if (host !== el) {
      (host as any).__hzCell = cc;
      if (this.ro && rc.section === 'body') this.ro.observe(host);
    }
    this.fillCell(cc);
    return cc;
  }

  private destroyCell(cc: CellComp): void {
    cc.handle?.destroy();
    cc.handle = null;
    if (cc.host !== cc.el && this.ro) this.ro.unobserve(cc.host);
    cc.el.remove();
  }

  /** Remove the content of a cell (used before an editor takes its place). */
  emptyCell(cc: CellComp): void {
    cc.handle?.destroy();
    cc.handle = null;
    cc.comp = null;
    cc.box = false;
    cc.host.textContent = '';
  }

  /** Render (or re-render) one cell: classes, style and content. */
  fillCell(cc: CellComp): void {
    const g = this.grid;
    const o = g.options;
    const { col, el, rc, host } = cc;
    const node = rc.node;
    const def = col.colDef;
    if (g.edit.isInlineEditing(node, col)) return;

    const value = g.getValue(col, node);
    const formatted = g.formatValue(col, node, value);
    const rowIndex = node.rowIndex ?? -1;
    const cp = { value, node, data: node.data, colDef: def, column: col, api: g, context: o.context, rowIndex };
    const pureGroup = (node.group || node.footer) && (node.data === undefined || node.data === null);

    let cls = 'hz-cell';
    if (col.rightAligned) cls += ' hz-cell-right';
    if (col.auto === 'selection') cls += ' hz-cell-selection';
    else if (col.auto === 'group') cls += ' hz-cell-group';
    if (def.wrapText) cls += ' hz-cell-wrap';
    if (def.autoHeight) cls += ' hz-cell-auto-height';
    const userClass = def.cellClass;
    if (userClass) {
      const v = typeof userClass === 'function' ? userClass(cp) : userClass;
      if (v) cls += ' ' + (Array.isArray(v) ? v.join(' ') : v);
    }
    if (def.cellClassRules) {
      for (const k in def.cellClassRules) {
        const rule = def.cellClassRules[k];
        if (typeof rule === 'function' && rule(cp)) cls += ' ' + k;
      }
    }
    if (rc.section === 'body') {
      if (g.nav.isFocused(node, col)) cls += ' hz-cell-focus';
      cls += g.ranges.classesFor(rowIndex, col);
    }
    el.className = cls;
    el.setAttribute('aria-colindex', String(col.displayIndex + 1));
    const style = def.cellStyle ? (typeof def.cellStyle === 'function' ? def.cellStyle(cp) : def.cellStyle) : null;
    if (style || cc.styleKeys) cc.styleKeys = applyStyle(el, style, cc.styleKeys);

    const box = g.wantsRowCheckbox(col, node, cp);

    // which renderer
    let ref: any = def.cellRenderer;
    let extra: any = def.cellRendererParams;
    if (def.cellRendererSelector) {
      const picked = def.cellRendererSelector({
        ...cp,
        valueFormatted: formatted,
        eGridCell: el,
        setValue: () => undefined,
        refreshCell: () => undefined,
      });
      if (picked) {
        ref = picked.component ?? null;
        extra = picked.params;
      }
    }
    if (ref == null && node.master && !node.group && g.masterColumn() === col) ref = 'hzGroupCellRenderer';
    if (ref == null && g.isBooleanColumn(col) && !pureGroup && node.data != null) ref = 'hzCheckboxCellRenderer';
    let comp = ref != null ? resolveComponent(g, ref, 'renderer') : null;
    // group and totals rows only show what they have: the group label and aggregated values
    if (pureGroup && col.auto !== 'group') {
      const hasAgg = !!node.aggData && node.aggData[col.colId] !== undefined && node.aggData[col.colId] !== null;
      if (!hasAgg) {
        this.emptyCell(cc);
        if (box) {
          host.appendChild(g.selection.createCheckbox(node));
          cc.box = true;
        }
        return;
      }
      if (comp && !o.groupRowsUseCellRenderers) comp = null;
    }

    if (comp) {
      const params = {
        ...cp,
        valueFormatted: formatted,
        eGridCell: el,
        setValue: (v: any) => g.setCellValue(node, col, v, 'renderer'),
        refreshCell: () => this.fillCell(cc),
        ...(typeof extra === 'function' ? extra(cp) : extra || {}),
      };
      if (cc.handle && cc.comp === comp && cc.box === box && cc.handle.refresh(params)) return;
      this.emptyCell(cc);
      if (box) host.appendChild(g.selection.createCheckbox(node));
      cc.box = box;
      cc.comp = comp;
      cc.handle = mountComponent(g, comp, params, host);
      return;
    }

    this.emptyCell(cc);
    let text: string;
    if (formatted !== null) text = formatted;
    else if (value === null || value === undefined) text = '';
    else if (typeof value === 'object') text = Array.isArray(value) ? value.join(', ') : '';
    else text = String(value);
    if (box) {
      host.appendChild(g.selection.createCheckbox(node));
      cc.box = true;
      if (text) host.appendChild(h('span', 'hz-cell-text', text));
    } else host.textContent = text;
  }

  // ------------------------------------------------------------ targeted updates

  getCell(node: RowNode, col: Column): CellComp | null {
    let rc: RowComp | undefined;
    if (node.rowPinned === 'top') rc = this.pinnedTop.find((r) => r.node === node);
    else if (node.rowPinned === 'bottom') rc = this.pinnedBottom.find((r) => r.node === node);
    else rc = this.comps.get(node.id);
    return rc ? rc.cells.get(col.colId) ?? null : null;
  }

  private compFor(node: RowNode): RowComp | undefined {
    if (node.rowPinned === 'top') return this.pinnedTop.find((r) => r.node === node);
    if (node.rowPinned === 'bottom') return this.pinnedBottom.find((r) => r.node === node);
    const rc = this.comps.get(node.id);
    return rc && rc.node === node ? rc : rc;
  }

  refreshNode(node: RowNode): void {
    const rc = this.compFor(node);
    if (rc) this.refreshRow(rc);
  }

  refreshCells(nodes?: RowNode[], cols?: Column[]): void {
    const one = (rc: RowComp): void => {
      if (rc.full) {
        this.refreshFullWidth(rc);
        return;
      }
      if (!cols) {
        this.syncCells(rc, true);
        this.styleRow(rc);
        return;
      }
      for (const col of cols) {
        const cc = rc.cells.get(col.colId);
        if (cc) this.fillCell(cc);
      }
    };
    if (nodes) {
      for (const n of nodes) {
        const rc = this.compFor(n);
        if (rc) one(rc);
      }
    } else this.forEach(one);
  }

  updateSelection(): void {
    const g = this.grid;
    this.forEach((rc) => {
      if (rc.node.detail) return;
      const state = g.selection.stateOf(rc.node);
      rc.el.classList.toggle('hz-row-selected', state === true);
      rc.el.setAttribute('aria-selected', String(state === true));
      const boxes = rc.el.querySelectorAll<HTMLInputElement>('input.hz-row-checkbox');
      for (let i = 0; i < boxes.length; i++) g.selection.syncCheckbox(boxes[i], rc.node);
    });
  }

  updateFocus(): void {
    const g = this.grid;
    const f = g.nav.focus;
    for (const rc of this.comps.values()) {
      const rowFocused = !!f && f.rowIndex === rc.node.rowIndex;
      if (rc.full) {
        rc.el.classList.toggle('hz-row-focus', rowFocused);
        continue;
      }
      for (const cc of rc.cells.values()) cc.el.classList.toggle('hz-cell-focus', rowFocused && f!.col === cc.col);
    }
    this.syncActiveDescendant();
  }

  /** Tell assistive technology which cell is the active one (the grid element itself holds the DOM focus). */
  private syncActiveDescendant(): void {
    const g = this.grid;
    const f = g.nav.focus;
    const id = `${g.uid}-active`;
    let el: HTMLElement | null = null;
    if (f && f.rowIndex >= 0) {
      const node = g.rowModel.displayed[f.rowIndex];
      el = node ? this.getCell(node, f.col)?.el ?? null : null;
    }
    if (this.activeCell && this.activeCell !== el) this.activeCell.removeAttribute('id');
    this.activeCell = el;
    if (el) {
      el.id = id;
      g.eRoot.setAttribute('aria-activedescendant', id);
    } else g.eRoot.removeAttribute('aria-activedescendant');
  }

  updateRanges(): void {
    const g = this.grid;
    for (const rc of this.comps.values()) {
      if (rc.full) continue;
      const idx = rc.node.rowIndex ?? -1;
      for (const cc of rc.cells.values()) {
        const extra = g.ranges.classesFor(idx, cc.col);
        const cl = cc.el.classList;
        cl.remove(...RANGE_CLASSES);
        if (extra) cl.add(...extra.trim().split(' '));
      }
    }
  }

  tooltipFor(cellEl: HTMLElement): string | null {
    const cc = (cellEl as any).__hzCell as CellComp | undefined;
    if (!cc || cc.rc.owner !== this.grid) return null;
    return tooltipValue(this.grid, cc.rc.node, cc.col);
  }

  /** Widest content of a column among the rendered rows. */
  contentWidth(col: Column): number {
    const cells: CellComp[] = [];
    this.forEach((rc) => {
      const cc = rc.cells.get(col.colId);
      if (cc) cells.push(cc);
    });
    if (!cells.length) return 0;
    const prev = cells.map((c) => c.el.style.width);
    for (const c of cells) c.el.style.width = 'auto';
    let max = 0;
    for (const c of cells) max = Math.max(max, c.el.offsetWidth);
    cells.forEach((c, i) => (c.el.style.width = prev[i]));
    return max;
  }

  // ------------------------------------------------------------ measured heights

  private onContentResize(entries: ResizeObserverEntry[]): void {
    const g = this.grid;
    let changed = false;
    const rows = new Set<RowComp>();
    for (const e of entries) {
      const el = e.target as HTMLElement;
      if (!el.isConnected) continue;
      if (el.classList.contains('hz-detail')) {
        const rowEl = el.closest('.hz-row') as any;
        const rc: RowComp | undefined = rowEl && rowEl.__hzRow;
        if (!rc || rc.owner !== g || !rc.node.detail) continue;
        const hgt = Math.ceil(el.offsetHeight);
        if (hgt > 0 && rc.node._autoH !== hgt) {
          rc.node._autoH = hgt;
          changed = true;
        }
        continue;
      }
      const cc = (el as any).__hzCell as CellComp | undefined;
      if (cc) rows.add(cc.rc);
    }
    for (const rc of rows) {
      let max = 0;
      for (const cc of rc.cells.values()) if (cc.host !== cc.el) max = Math.max(max, cc.host.offsetHeight);
      const hgt = Math.ceil(max) + 1;
      if (max > 0 && rc.node._autoH !== hgt) {
        rc.node._autoH = hgt;
        changed = true;
      }
    }
    if (changed) g.onRowHeightsChanged();
  }

  destroy(): void {
    this.forEach((rc) => this.destroyRow(rc));
    this.comps.clear();
    this.pinnedTop = [];
    this.pinnedBottom = [];
    this.ro?.disconnect();
    this.ro = null;
  }
}
