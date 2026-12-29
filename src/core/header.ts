import type { Grid } from './grid';
import type { Column } from './columns';
import type { FilterKind } from './filters';
import { ICONS } from './icons';
import { debounce, h, icon, isInteractive, toArray } from './utils';

interface HeaderCell {
  el: HTMLElement;
  col: Column;
  sortEl: HTMLElement;
  orderEl: HTMLElement;
  selectAll: HTMLInputElement | null;
}

interface FloatingCell {
  el: HTMLElement;
  col: Column;
  input: HTMLInputElement | null;
  kind: FilterKind | null;
}

type Section = ['left' | 'center' | 'right', Column[], number];

export class HeaderRenderer {
  /** Total height of the header in px, including its bottom border. */
  height = 0;
  /** Number of rows in the header (group rows, the header row, the filter row). */
  rowCount = 1;
  private cells = new Map<string, HeaderCell>();
  private floating = new Map<string, FloatingCell>();
  private groupRows: { el: HTMLElement; level: number; height: number }[] = [];
  private justDragged = false;

  constructor(private grid: Grid) {}

  private sections(): Section[] {
    const cm = this.grid.columns;
    const out: Section[] = [];
    if (cm.left.length) out.push(['left', cm.left, cm.leftWidth]);
    out.push(['center', cm.center, cm.centerWidth]);
    if (cm.right.length) out.push(['right', cm.right, cm.rightWidth]);
    return out;
  }

  cellElement(col: Column): HTMLElement | null {
    return this.cells.get(col.colId)?.el ?? null;
  }

  render(): void {
    const g = this.grid;
    const o = g.options;
    const cm = g.columns;
    const eh = g.eHeader;

    // a floating filter the user is typing in keeps its focus and caret across re-renders
    const active = document.activeElement as HTMLInputElement | null;
    let focusId: string | null = null;
    let caret: number | null = null;
    if (active && eh.contains(active) && active.classList.contains('hz-floating-input')) {
      focusId = active.closest('.hz-floating-cell')?.getAttribute('col-id') ?? null;
      try {
        caret = active.selectionStart;
      } catch {
        caret = null;
      }
    }

    eh.textContent = '';
    this.cells.clear();
    this.floating.clear();
    this.groupRows = [];
    const hh = g.headerHeightPx();
    const gh = o.groupHeaderHeight ?? hh;
    let total = 0;
    for (let level = 0; level < cm.headerDepth; level++) {
      const el = this.buildGroupRow(level, gh);
      eh.appendChild(el);
      this.groupRows.push({ el, level, height: gh });
      total += gh;
    }
    eh.appendChild(this.buildRow('hz-header-row-cols', hh, (col) => this.buildCell(col)));
    total += hh;
    if (cm.displayed.some((c) => c.colDef.floatingFilter && g.filters.kind(c))) {
      const fh = o.floatingFiltersHeight ?? hh;
      eh.appendChild(this.buildRow('hz-header-row-floating', fh, (col) => this.buildFloating(col)));
      total += fh;
    }
    this.height = total + 1;
    this.rowCount = eh.children.length;
    g.eRoot.style.setProperty('--hz-header-h', `${this.height}px`);
    this.updateSort();
    this.updateFilters();
    this.updateSelectAll();
    this.updateFocus();

    if (focusId) {
      const input = this.floating.get(focusId)?.input;
      if (input) {
        input.focus({ preventScroll: true });
        if (caret !== null) {
          try {
            input.setSelectionRange(caret, caret);
          } catch {
            /* date inputs have no caret */
          }
        }
      }
    }
  }

  private buildRow(cls: string, height: number, cellFn: (col: Column) => HTMLElement): HTMLElement {
    const row = h('div', 'hz-header-row ' + cls);
    row.style.height = `${height}px`;
    row.setAttribute('role', 'row');
    for (const [side, cols, width] of this.sections()) {
      const sec = h('div', side === 'center' ? 'hz-center' : `hz-pin hz-pin-${side}`);
      sec.style.width = `${width}px`;
      for (const col of cols) sec.appendChild(cellFn(col));
      row.appendChild(sec);
    }
    return row;
  }

  private buildGroupRow(level: number, height: number): HTMLElement {
    const row = h('div', 'hz-header-row hz-header-row-groups');
    row.style.height = `${height}px`;
    row.setAttribute('role', 'row');
    for (const [side, cols, width] of this.sections()) {
      const sec = h('div', side === 'center' ? 'hz-center' : `hz-pin hz-pin-${side}`);
      sec.style.width = `${width}px`;
      let i = 0;
      while (i < cols.length) {
        const grp = cols[i].parents[level] ?? null;
        let j = i;
        let w = cols[i].width;
        while (j + 1 < cols.length && (cols[j + 1].parents[level] ?? null) === grp) {
          j++;
          w += cols[j].width;
        }
        const cell = h('div', 'hz-header-group' + (grp ? '' : ' hz-header-group-empty'));
        cell.style.left = `${cols[i].left}px`;
        cell.style.width = `${w}px`;
        if (grp) {
          cell.setAttribute('role', 'columnheader');
          cell.setAttribute('aria-colspan', String(j - i + 1));
          cell.appendChild(h('span', 'hz-header-text', grp.def.headerName ?? ''));
          for (const c of toArray(grp.def.headerClass)) cell.classList.add(c);
          if (grp.def.headerTooltip) cell.dataset.hzTip = grp.def.headerTooltip;
        } else cell.setAttribute('role', 'presentation');
        sec.appendChild(cell);
        i = j + 1;
      }
      row.appendChild(sec);
    }
    return row;
  }

  private selectAllScope(col: Column): 'all' | 'filtered' | 'currentPage' {
    const d = col.colDef;
    if (d.headerCheckboxSelectionCurrentPageOnly) return 'currentPage';
    if (d.headerCheckboxSelectionFilteredOnly) return 'filtered';
    return this.grid.selection.cfg.selectAll;
  }

  private buildCell(col: Column): HTMLElement {
    const g = this.grid;
    const d = col.colDef;
    const name = g.columns.getHeaderName(col);
    const el = h('div', 'hz-header-cell');
    el.setAttribute('role', 'columnheader');
    el.setAttribute('col-id', col.colId);
    el.setAttribute('aria-colindex', String(col.displayIndex + 1));
    el.style.left = `${col.left}px`;
    el.style.width = `${col.width}px`;
    if (col.rightAligned) el.classList.add('hz-header-right');
    if (col.auto === 'selection') el.classList.add('hz-header-selection');
    for (const c of toArray(d.headerClass)) if (c) el.classList.add(...String(c).split(/\s+/).filter(Boolean));
    if (d.headerTooltip) el.dataset.hzTip = d.headerTooltip;

    let selectAll: HTMLInputElement | null = null;
    const sel = g.selection.cfg;
    if (sel.mode === 'multi' && ((col.auto === 'selection' && sel.headerCheckbox) || d.headerCheckboxSelection === true)) {
      const box = (selectAll = h('input', 'hz-checkbox hz-header-checkbox'));
      box.type = 'checkbox';
      box.setAttribute('aria-label', g.t('selectAllRows', 'Select all rows'));
      box.addEventListener('click', (e) => {
        e.stopPropagation();
        const scope = this.selectAllScope(col);
        if (box.checked) g.selection.selectAll(scope, 'uiSelectAll');
        else g.selection.deselectAll(scope, 'uiSelectAll');
      });
      el.appendChild(box);
    }

    const label = h('div', 'hz-header-label');
    const text = h('span', 'hz-header-text' + (d.wrapHeaderText ? ' hz-header-wrap' : ''), name);
    const sortEl = h('span', 'hz-sort-icon');
    const orderEl = h('span', 'hz-sort-order');
    label.append(text, sortEl, orderEl);
    el.appendChild(label);

    if (g.filters.kind(col) && !d.suppressHeaderFilterButton) {
      const btn = h('button', 'hz-header-btn hz-filter-btn');
      btn.type = 'button';
      btn.tabIndex = -1;
      btn.setAttribute('aria-label', `${g.t('filter', 'Filter')}: ${name}`);
      btn.appendChild(icon(ICONS.filter));
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        g.menus.showFilter(col, btn);
      });
      el.appendChild(btn);
    }
    if (!d.suppressHeaderMenuButton && col.auto !== 'selection') {
      const btn = h('button', 'hz-header-btn hz-menu-btn');
      btn.type = 'button';
      btn.tabIndex = -1;
      btn.setAttribute('aria-label', `${g.t('columnMenu', 'Column menu')}: ${name}`);
      btn.setAttribute('aria-haspopup', 'menu');
      btn.appendChild(icon(ICONS.menu));
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        g.menus.showColumnMenu(col, btn);
      });
      el.appendChild(btn);
    }
    if (d.resizable !== false && col.auto !== 'selection') {
      const handle = h('div', 'hz-resize-handle');
      handle.addEventListener('pointerdown', (e) => this.startResize(e, col));
      handle.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        g.autoSizeColumns([col]);
      });
      handle.addEventListener('click', (e) => e.stopPropagation());
      el.appendChild(handle);
    }

    el.addEventListener('click', (e) => {
      if (this.justDragged || isInteractive(e.target, el)) return;
      const multi = g.options.multiSortKey === 'ctrl' ? e.ctrlKey || e.metaKey : e.shiftKey;
      g.sortFromHeader(col, multi);
    });
    el.addEventListener('pointerdown', (e) => this.maybeStartMove(e, col, el, name));
    el.addEventListener('contextmenu', (e) => {
      if (g.options.suppressContextMenu || col.auto === 'selection') return;
      e.preventDefault();
      e.stopPropagation();
      g.menus.showColumnMenu(col, el);
    });

    this.cells.set(col.colId, { el, col, sortEl, orderEl, selectAll });
    return el;
  }

  private buildFloating(col: Column): HTMLElement {
    const g = this.grid;
    const el = h('div', 'hz-floating-cell');
    el.setAttribute('role', 'gridcell');
    el.setAttribute('col-id', col.colId);
    el.style.left = `${col.left}px`;
    el.style.width = `${col.width}px`;
    const kind = col.colDef.floatingFilter ? g.filters.kind(col) : null;
    if (!kind) {
      this.floating.set(col.colId, { el, col, input: null, kind: null });
      return el;
    }
    const name = g.columns.getHeaderName(col);
    const input = h('input', 'hz-input hz-floating-input');
    input.setAttribute('aria-label', `${name} ${g.t('filter', 'Filter').toLowerCase()}`);
    if (kind === 'set') {
      input.readOnly = true;
      input.placeholder = g.t('all', '(All)');
      const open = (): void => g.menus.showFilter(col, input);
      input.addEventListener('click', open);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    } else {
      input.type = kind === 'date' ? 'date' : 'text';
      if (kind === 'number') input.inputMode = 'decimal';
      const apply = debounce(() => {
        const v = input.value.trim();
        const cur = g.filters.model[col.colId];
        const curType: string | undefined = cur && !cur.conditions ? cur.type : undefined;
        let model: any = null;
        if (v !== '') {
          if (kind === 'text') model = { filterType: 'text', type: curType ?? 'contains', filter: v };
          else if (kind === 'number') {
            const n = Number(v);
            if (isNaN(n)) return;
            model = { filterType: 'number', type: curType && curType !== 'inRange' ? curType : 'equals', filter: n };
          } else model = { filterType: 'date', type: curType && curType !== 'inRange' ? curType : 'equals', dateFrom: v, dateTo: null };
        }
        g.filters.setColumnModel(col, model, 'floatingFilter');
      }, col.colDef.filterParams?.debounceMs ?? 300);
      input.addEventListener('input', apply);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') apply.flush();
      });
    }
    el.appendChild(input);
    this.floating.set(col.colId, { el, col, input, kind });
    return el;
  }

  // ------------------------------------------------------------ updates

  /** Reposition the cells after column widths changed (resize, flex). */
  layout(): void {
    const g = this.grid;
    const cm = g.columns;
    const eh = g.eHeader;
    for (const row of Array.from(eh.children) as HTMLElement[]) {
      for (const sec of Array.from(row.children) as HTMLElement[]) {
        const w = sec.classList.contains('hz-pin-left') ? cm.leftWidth : sec.classList.contains('hz-pin-right') ? cm.rightWidth : cm.centerWidth;
        sec.style.width = `${w}px`;
      }
    }
    for (const c of this.cells.values()) {
      c.el.style.left = `${c.col.left}px`;
      c.el.style.width = `${c.col.width}px`;
    }
    for (const c of this.floating.values()) {
      c.el.style.left = `${c.col.left}px`;
      c.el.style.width = `${c.col.width}px`;
    }
    this.groupRows = this.groupRows.map((r) => {
      const fresh = this.buildGroupRow(r.level, r.height);
      r.el.replaceWith(fresh);
      return { ...r, el: fresh };
    });
  }

  updateSort(): void {
    const g = this.grid;
    const multi = g.columns.getSortColumns().length > 1;
    for (const c of this.cells.values()) {
      const sort = c.col.sort;
      c.el.classList.toggle('hz-header-sorted', !!sort);
      c.el.classList.toggle('hz-header-sortable', g.isSortable(c.col));
      if (g.isSortable(c.col)) c.el.setAttribute('aria-sort', sort === 'asc' ? 'ascending' : sort === 'desc' ? 'descending' : 'none');
      else c.el.removeAttribute('aria-sort');
      c.sortEl.innerHTML = sort === 'asc' ? ICONS.asc : sort === 'desc' ? ICONS.desc : '';
      c.orderEl.textContent = sort && multi ? String((c.col.sortIndex ?? 0) + 1) : '';
    }
  }

  updateFilters(): void {
    const g = this.grid;
    for (const c of this.cells.values()) c.el.classList.toggle('hz-header-filtered', g.filters.isColumnActive(c.col.colId));
    for (const f of this.floating.values()) {
      if (!f.input || document.activeElement === f.input) continue;
      const m = g.filters.model[f.col.colId];
      const first = m?.conditions ? m.conditions[0] : m;
      let text = '';
      if (m) {
        if (f.kind === 'set') text = `(${(m.values || []).length}) ${g.t('selected', 'Selected').toLowerCase()}`;
        else if (f.kind === 'date') text = String(first?.dateFrom ?? '').slice(0, 10);
        else text = first?.filter === null || first?.filter === undefined ? '' : String(first.filter);
      }
      f.input.value = text;
    }
  }

  updateSelectAll(): void {
    const g = this.grid;
    for (const c of this.cells.values()) {
      if (!c.selectAll) continue;
      const state = g.selection.headerState(this.selectAllScope(c.col));
      c.selectAll.checked = state === true;
      c.selectAll.indeterminate = state === undefined;
    }
  }

  updateFocus(): void {
    const f = this.grid.nav.focus;
    for (const c of this.cells.values()) c.el.classList.toggle('hz-header-focus', !!f && f.rowIndex === -1 && f.col === c.col);
  }

  /** Width the header cell needs to show its whole label. */
  contentWidth(col: Column): number {
    const c = this.cells.get(col.colId);
    if (!c) return 0;
    const prev = c.el.style.width;
    c.el.style.width = 'auto';
    const w = c.el.offsetWidth;
    c.el.style.width = prev;
    return w;
  }

  // ------------------------------------------------------------ resize / move

  private startResize(e: PointerEvent, col: Column): void {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const g = this.grid;
    const startX = e.clientX;
    const startW = col.width;
    const dir = col.pinned === 'right' ? -1 : 1;
    g.eRoot.classList.add('hz-resizing');
    const move = (ev: PointerEvent): void => {
      g.columns.setWidth(col, startW + (ev.clientX - startX) * dir);
      g.onColumnWidthsChanged();
      g.emit('columnResized', { column: col, columns: [col], finished: false, source: 'uiColumnResized' });
    };
    const up = (): void => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      g.eRoot.classList.remove('hz-resizing');
      this.flagDragged();
      g.emit('columnResized', { column: col, columns: [col], finished: true, source: 'uiColumnResized' });
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  }

  private flagDragged(): void {
    this.justDragged = true;
    setTimeout(() => (this.justDragged = false), 0);
  }

  private maybeStartMove(e: PointerEvent, col: Column, el: HTMLElement, name: string): void {
    const g = this.grid;
    const d = col.colDef;
    if (e.button !== 0 || isInteractive(e.target, el) || (e.target as Element).closest('.hz-resize-handle')) return;
    if (col.auto || d.suppressMovable || d.lockPosition || g.options.suppressMovableColumns) return;
    const startX = e.clientX;
    const startY = e.clientY;
    let dragging = false;
    let ghost: HTMLElement | null = null;
    let indicator: HTMLElement | null = null;
    let target: { col: Column; before: boolean } | null = null;

    const move = (ev: PointerEvent): void => {
      if (!dragging) {
        if (Math.abs(ev.clientX - startX) < 6 && Math.abs(ev.clientY - startY) < 6) return;
        dragging = true;
        ghost = h('div', 'hz-drag-ghost', name);
        indicator = h('div', 'hz-drop-indicator');
        g.eRoot.append(ghost, indicator);
        g.eRoot.classList.add('hz-dragging');
        el.classList.add('hz-header-moving');
      }
      const rootRect = g.eRoot.getBoundingClientRect();
      ghost!.style.left = `${ev.clientX - rootRect.left + 12}px`;
      ghost!.style.top = `${ev.clientY - rootRect.top + 12}px`;
      target = this.dropTarget(ev.clientX, col);
      if (target) {
        const r = this.cells.get(target.col.colId)!.el.getBoundingClientRect();
        indicator!.style.display = '';
        indicator!.style.left = `${(target.before ? r.left : r.right) - rootRect.left - 1}px`;
        indicator!.style.top = `${r.top - rootRect.top}px`;
        indicator!.style.height = `${g.eMain.getBoundingClientRect().bottom - r.top}px`;
      } else indicator!.style.display = 'none';
      const vr = g.eViewport.getBoundingClientRect();
      if (ev.clientX > vr.right - g.columns.rightWidth - 36) g.eViewport.scrollLeft += 18;
      else if (ev.clientX < vr.left + g.columns.leftWidth + 36) g.eViewport.scrollLeft -= 18;
    };
    const up = (): void => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      document.removeEventListener('pointercancel', up);
      if (!dragging) return;
      ghost?.remove();
      indicator?.remove();
      g.eRoot.classList.remove('hz-dragging');
      el.classList.remove('hz-header-moving');
      this.flagDragged();
      if (target && target.col !== col) g.moveColumnByDrag(col, target.col, target.before);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', up);
  }

  private dropTarget(x: number, moving: Column): { col: Column; before: boolean } | null {
    let best: { col: Column; before: boolean } | null = null;
    let bestDist = Infinity;
    for (const c of this.cells.values()) {
      if (c.col.auto === 'selection' || c.col.colDef.lockPosition) continue;
      const r = c.el.getBoundingClientRect();
      if (r.width === 0) continue;
      const mid = r.left + r.width / 2;
      const dist = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      if (dist < bestDist) {
        bestDist = dist;
        best = { col: c.col, before: c.col.auto ? false : x < mid };
      }
    }
    return best && best.col !== moving ? best : null;
  }
}
