import type {
  ApplyColumnStateParams,
  CellRange,
  ColDef,
  ColGroupDef,
  ColumnFilterModel,
  ColumnState,
  CsvExportParams,
  ExcelExportParams,
  FilterModel,
  FrameworkOverrides,
  GridApi,
  GridOptions,
  RowTransaction,
  RowTransactionResult,
  SortDirection,
} from './types';
import { Column, ColumnModel, normPinned } from './columns';
import { RowModel, RowNode, type RefreshStep } from './rowModel';
import { FilterManager } from './filters';
import { RangeService, SelectionService } from './selection';
import { ClipboardService, EditService, NavService } from './interaction';
import { PopupService } from './popups';
import { MenuService } from './menus';
import { HeaderRenderer } from './header';
import { RowRenderer, type CellComp, type RowComp } from './rowRenderer';
import { Chrome, DetailService, TooltipService } from './chrome';
import { canonicalName } from './components';
import { collectExport, toCsv, toXlsx, XLSX_MIME } from './exporter';
import { CSS_TEXT } from './cssText';
import { capitalize, clamp, downloadBlob, getPath, h, isInteractive, setPath, toDate } from './utils';

let gridSeq = 0;

/** Add the stylesheet once per document (or shadow root). It goes first, so your own CSS overrides it. */
function ensureStyles(host: HTMLElement): void {
  if (typeof document === 'undefined') return;
  const rootNode = host.getRootNode ? host.getRootNode() : document;
  const inShadow = !!(rootNode as ShadowRoot).host;
  const scope: ParentNode = inShadow ? (rootNode as ShadowRoot) : document;
  if (scope.querySelector('style[data-huzkar-grid],link[data-huzkar-grid]')) return;
  const style = document.createElement('style');
  style.setAttribute('data-huzkar-grid', '');
  style.textContent = CSS_TEXT;
  const target: Node = inShadow ? (rootNode as ShadowRoot) : document.head;
  target.insertBefore(style, target.firstChild);
}

const withExt = (name: string | undefined, ext: string): string => {
  const n = name && name.trim() ? name.trim() : 'export';
  return n.toLowerCase().endsWith(ext) ? n : n + ext;
};

/** Options that only change how rows look: re-render the rows, keep the data pipeline. */
const REDRAW_KEYS = [
  'rowClass',
  'getRowClass',
  'rowClassRules',
  'rowStyle',
  'getRowStyle',
  'context',
  'components',
  'isFullWidthRow',
  'fullWidthCellRenderer',
  'fullWidthCellRendererParams',
  'cellSelection',
  'enableRangeSelection',
  'suppressCellFocus',
];

const STATIC_CLASS_PREFIXES = ['hz-theme-', 'hz-compact', 'hz-col-borders', 'hz-layout-auto', 'hz-text-select', 'hz-range-enabled', 'hz-no-anim'];

export class Grid<TData = any> implements GridApi<TData> {
  options: GridOptions<TData>;
  destroyed = false;
  uid: string;
  fw: FrameworkOverrides | null;

  eHost: HTMLElement;
  eRoot!: HTMLElement;
  eMain!: HTMLElement;
  eViewport!: HTMLElement;
  eCanvas!: HTMLElement;
  eHeader!: HTMLElement;
  ePinnedTop!: HTMLElement;
  eRows!: HTMLElement;
  ePinnedBottom!: HTMLElement;
  eOverlay!: HTMLElement;
  eStatus!: HTMLElement;
  ePagination!: HTMLElement;

  popups: PopupService;
  selection: SelectionService;
  ranges: RangeService;
  filters: FilterManager;
  columns: ColumnModel;
  rowModel: RowModel;
  nav: NavService;
  edit: EditService;
  clipboard: ClipboardService;
  menus: MenuService;
  header: HeaderRenderer;
  rows: RowRenderer;
  chrome: Chrome;
  detail: DetailService;
  tooltip: TooltipService;

  pinnedTop: RowNode[] = [];
  pinnedBottom: RowNode[] = [];
  viewportWidth = 0;
  viewportHeight = 0;
  overlayForced: 'loading' | 'noRows' | 'none' | null = null;

  private listeners = new Map<string, Set<(e: any) => void>>();
  private resizeObs: ResizeObserver | null = null;
  private firstDataRendered = false;
  private animTimer: any = null;
  private lastTop = 0;
  private lastLeft = 0;
  private themeCls = 'hz-theme-light';
  private customThemeClass: string | null = null;
  private masterCol: Column | null | undefined = undefined;
  private explicitMaster: boolean | undefined = undefined;

  constructor(host: HTMLElement, options: GridOptions<TData>) {
    this.options = { ...options };
    this.fw = this.options.frameworkOverrides ?? null;
    this.uid = `hz${++gridSeq}`;
    this.eHost = host;
    if (this.options.injectStyles !== false) ensureStyles(host);
    this.buildDom();

    this.popups = new PopupService(this);
    this.selection = new SelectionService(this);
    this.ranges = new RangeService(this);
    this.filters = new FilterManager(this);
    this.columns = new ColumnModel(this);
    this.rowModel = new RowModel(this);
    this.nav = new NavService(this);
    this.edit = new EditService(this);
    this.clipboard = new ClipboardService(this);
    this.menus = new MenuService(this);
    this.header = new HeaderRenderer(this);
    this.rows = new RowRenderer(this);
    this.chrome = new Chrome(this);
    this.detail = new DetailService(this, (el, opts) => new Grid(el, opts));
    this.tooltip = new TooltipService(this);

    this.applyTheme();
    this.applySizes();
    this.columns.setColumnDefs(this.options.columnDefs);
    this.rowModel.setRowData(this.options.rowData);
    this.rowModel.refresh('filter');
    this.buildPinnedNodes();

    host.appendChild(this.eRoot);
    this.header.render();
    this.chrome.build();
    this.updateCanvasSize();
    this.measureViewport();
    this.columns.layout();
    this.header.layout();
    this.updateCanvasSize();
    this.rows.renderPinned();
    this.rows.refreshView();
    this.chrome.updateOverlay();
    this.updateAria();
    this.bindEvents();
    this.emit('gridReady', {});
    this.checkFirstData();
  }

  // ================================================================ setup

  private buildDom(): void {
    const root = (this.eRoot = h('div', 'hz-grid'));
    root.setAttribute('role', 'grid');
    root.tabIndex = 0;
    this.eMain = h('div', 'hz-main');
    const vp = (this.eViewport = h('div', 'hz-viewport'));
    vp.tabIndex = -1;
    this.eCanvas = h('div', 'hz-canvas');
    this.eHeader = h('div', 'hz-header');
    this.eHeader.setAttribute('role', 'rowgroup');
    this.ePinnedTop = h('div', 'hz-pinned-rows hz-pinned-top');
    this.ePinnedTop.setAttribute('role', 'rowgroup');
    this.eRows = h('div', 'hz-rows');
    this.eRows.setAttribute('role', 'rowgroup');
    this.ePinnedBottom = h('div', 'hz-pinned-rows hz-pinned-bottom');
    this.ePinnedBottom.setAttribute('role', 'rowgroup');
    this.eCanvas.append(this.eHeader, this.ePinnedTop, this.eRows, this.ePinnedBottom);
    vp.appendChild(this.eCanvas);
    this.eOverlay = h('div', 'hz-overlay');
    this.eOverlay.style.display = 'none';
    this.eMain.append(vp, this.eOverlay);
    this.eStatus = h('div', 'hz-status-bar');
    this.eStatus.style.display = 'none';
    this.ePagination = h('nav', 'hz-pagination');
    this.ePagination.style.display = 'none';
    root.append(this.eMain, this.eStatus, this.ePagination);
  }

  private bindEvents(): void {
    const vp = this.eViewport;
    vp.addEventListener('scroll', this.onScroll, { passive: true });
    vp.addEventListener('mousedown', this.onMouseDown);
    vp.addEventListener('click', this.onClick);
    vp.addEventListener('dblclick', this.onDblClick);
    vp.addEventListener('contextmenu', this.onContextMenu);
    this.eRoot.addEventListener('keydown', this.onKeyDown);
    this.eRoot.addEventListener('paste', this.onPaste);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => this.onViewportResize());
      this.resizeObs.observe(vp);
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.onWindowResize);
    }
    this.tooltip.attach();
  }

  private onKeyDown = (e: KeyboardEvent): void => this.nav.onKeyDown(e);
  private onPaste = (e: ClipboardEvent): void => this.clipboard.onPaste(e);
  private onWindowResize = (): void => this.onViewportResize();

  private measureViewport(): void {
    this.viewportWidth = this.eViewport.clientWidth;
    this.viewportHeight = this.eViewport.clientHeight;
    this.eRoot.style.setProperty('--hz-vw', `${this.viewportWidth}px`);
  }

  private onViewportResize(): void {
    if (this.destroyed) return;
    const w = this.eViewport.clientWidth;
    const hgt = this.eViewport.clientHeight;
    const wChanged = w !== this.viewportWidth;
    if (!wChanged && hgt === this.viewportHeight) return;
    this.viewportWidth = w;
    this.viewportHeight = hgt;
    this.eRoot.style.setProperty('--hz-vw', `${w}px`);
    if (wChanged) {
      this.columns.layout();
      this.header.layout();
      this.rows.updateColumnPositions();
      this.updateCanvasSize();
    }
    this.rows.onScroll();
    this.emit('gridSizeChanged', { clientWidth: w, clientHeight: hgt });
  }

  /** Classes that carry the theme; popups outside the grid element reuse them. */
  themeClasses(): string {
    return this.themeCls;
  }

  private applyTheme(): void {
    const o = this.options;
    const t = typeof o.theme === 'string' && o.theme ? o.theme : 'light';
    const builtIn = t === 'light' || t === 'dark' || t === 'auto';
    const cl = this.eRoot.classList;
    for (const c of Array.from(cl)) if (STATIC_CLASS_PREFIXES.some((p) => c.indexOf(p) === 0)) cl.remove(c);
    if (this.customThemeClass) cl.remove(...this.customThemeClass.split(/\s+/).filter(Boolean));
    this.customThemeClass = builtIn ? null : t;
    const themeClass = builtIn ? `hz-theme-${t}` : `hz-theme-light ${t}`;
    this.themeCls = themeClass + (o.density === 'compact' ? ' hz-compact' : '');
    cl.add(...this.themeCls.split(/\s+/).filter(Boolean));
    if (o.columnBorders) cl.add('hz-col-borders');
    if (o.domLayout === 'autoHeight') cl.add('hz-layout-auto');
    if (o.enableCellTextSelection) cl.add('hz-text-select');
    if (this.ranges && this.ranges.enabled()) cl.add('hz-range-enabled');
    if (o.animateRows === false) cl.add('hz-no-anim');
  }

  private applySizes(): void {
    this.eRoot.style.setProperty('--hz-row-h', `${this.rowHeight()}px`);
  }

  rowHeight(): number {
    return this.options.rowHeight ?? (this.options.density === 'compact' ? 28 : 36);
  }

  headerHeightPx(): number {
    return this.options.headerHeight ?? (this.options.density === 'compact' ? 32 : 40);
  }

  pageSize(): number {
    return Math.max(1, Math.floor(this.options.paginationPageSize ?? 100));
  }

  baseHeightOf(node: RowNode): number {
    const o = this.options;
    const custom = o.getRowHeight ? o.getRowHeight({ node, data: node.data, api: this, context: o.context }) : null;
    return custom != null && custom > 0 ? custom : this.rowHeight();
  }

  heightOf(node: RowNode): number {
    const o = this.options;
    if (node.detail) return o.detailRowAutoHeight ? node._autoH || 120 : o.detailRowHeight ?? 300;
    let hgt = this.baseHeightOf(node);
    if (node._autoH && this.columns.hasAutoHeight) hgt = Math.max(hgt, node._autoH);
    return hgt;
  }

  /** Height available to the scrolling rows. */
  bodyHeight(): number {
    let fixed = this.header.height;
    for (const n of this.pinnedTop) fixed += n.rowHeight;
    for (const n of this.pinnedBottom) fixed += n.rowHeight;
    return Math.max(0, this.eViewport.clientHeight - fixed);
  }

  visibleRowCount(): number {
    return Math.max(1, Math.floor(this.bodyHeight() / this.rowHeight()) - 1);
  }

  popupParent(): HTMLElement | ShadowRoot {
    const r = this.eRoot.getRootNode ? this.eRoot.getRootNode() : null;
    return r && (r as ShadowRoot).host ? (r as ShadowRoot) : document.body;
  }

  focusRoot(): void {
    if (this.destroyed) return;
    if (document.activeElement !== this.eRoot) this.eRoot.focus({ preventScroll: true });
  }

  /** Text of the grid itself; override any of them with `localeText`. */
  t(key: string, fallback: string): string {
    const lt = this.options.localeText;
    return lt && lt[key] != null ? lt[key] : fallback;
  }

  /** Keep the grid's name and its row and column counts current for assistive technology. */
  private updateAria(): void {
    const root = this.eRoot;
    root.setAttribute('aria-label', this.options.ariaLabel ?? this.t('gridLabel', 'Data grid'));
    root.setAttribute('aria-rowcount', String(this.rowModel.displayed.length + this.header.rowCount));
    root.setAttribute('aria-colcount', String(this.columns.displayed.length));
    if (this.selection.cfg.mode === 'multi') root.setAttribute('aria-multiselectable', 'true');
    else root.removeAttribute('aria-multiselectable');
  }

  private updateCanvasSize(): void {
    this.eCanvas.style.width = `${this.columns.totalWidth}px`;
    this.eRows.style.height = `${this.rowModel.totalHeight}px`;
  }

  private buildPinnedNodes(): void {
    const o = this.options;
    const make = (rows: any[] | undefined, side: 'top' | 'bottom'): RowNode[] =>
      (rows || []).map((data, i) => {
        const n = new RowNode(this);
        n.data = data;
        n.rowPinned = side;
        n.id = `${side === 'top' ? 't' : 'b'}-${i}`;
        n.rowIndex = i;
        n.selectable = false;
        n.rowHeight = this.baseHeightOf(n);
        return n;
      });
    this.pinnedTop = make(o.pinnedTopRowData, 'top');
    this.pinnedBottom = make(o.pinnedBottomRowData, 'bottom');
    const gt = this.rowModel.grandTotal;
    if (gt) {
      gt.rowHeight = this.rowHeight();
      (gt.rowPinned === 'top' ? this.pinnedTop : this.pinnedBottom).push(gt);
    }
  }

  // ================================================================ events

  emit(type: string, payload: any = {}): any {
    if (this.destroyed && type !== 'gridPreDestroyed') return null;
    const ev = { ...payload, type, api: this, context: this.options.context };
    const handler = (this.options as any)['on' + capitalize(type)];
    if (typeof handler === 'function') handler(ev);
    const set = this.listeners.get(type);
    if (set) for (const fn of Array.from(set)) fn(ev);
    return ev;
  }

  hasListener(type: string): boolean {
    return typeof (this.options as any)['on' + capitalize(type)] === 'function' || !!this.listeners.get(type)?.size;
  }

  emitCell(type: string, node: RowNode, col: Column, event: Event | null): any {
    const ev = this.emit(type, {
      node,
      data: node.data,
      column: col,
      colDef: col.colDef,
      value: this.getValue(col, node),
      rowIndex: node.rowIndex,
      rowPinned: node.rowPinned,
      event,
    });
    const perColumn = (col.colDef as any)['on' + capitalize(type)];
    if (ev && typeof perColumn === 'function') perColumn(ev);
    return ev;
  }

  addEventListener(type: string, listener: (event: any) => void): void {
    let set = this.listeners.get(type);
    if (!set) this.listeners.set(type, (set = new Set()));
    set.add(listener);
  }

  removeEventListener(type: string, listener: (event: any) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  private checkFirstData(): void {
    if (this.firstDataRendered || !this.rowModel.displayed.length) return;
    this.firstDataRendered = true;
    this.emit('firstDataRendered', { firstRow: 0, lastRow: this.rowModel.displayed.length - 1 });
  }

  // ================================================================ dom events

  private locate(e: Event): { rc: RowComp; cc: CellComp | null } | null {
    const t = e.target as HTMLElement;
    if (!t || !t.closest) return null;
    const rowEl = t.closest('.hz-row') as any;
    const rc: RowComp | undefined = rowEl && rowEl.__hzRow;
    if (!rc || rc.owner !== (this as unknown as Grid)) return null; // a row of a nested detail grid
    const cellEl = t.closest('.hz-cell') as any;
    const cc: CellComp | null = cellEl && cellEl.__hzCell && cellEl.__hzCell.rc === rc ? cellEl.__hzCell : null;
    return { rc, cc };
  }

  private onScroll = (): void => {
    const vp = this.eViewport;
    const top = vp.scrollTop;
    const left = vp.scrollLeft;
    const vertical = top !== this.lastTop;
    this.lastTop = top;
    this.lastLeft = left;
    this.rows.onScroll();
    this.eRoot.classList.toggle('hz-scrolled-x', left > 0);
    this.tooltip.hide();
    if (this.hasListener('bodyScroll')) this.emit('bodyScroll', { top, left, direction: vertical ? 'vertical' : 'horizontal' });
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0) return;
    const hit = this.locate(e);
    if (!hit) return;
    const { rc, cc } = hit;
    const node = rc.node;
    if (cc && this.edit.isInlineEditing(node, cc.col)) return;
    if (this.edit.active) this.edit.stop(false);
    if (rc.section !== 'body' || node.rowIndex === null) return;
    const interactive = isInteractive(e.target, cc ? cc.el : rc.el);
    if (!cc) {
      // full-width row (group row): focus the row, on whatever column was focused before
      if (!node.detail && !interactive) {
        const col = this.nav.focus?.col ?? this.columns.displayed[0];
        if (col) this.nav.setFocus(node.rowIndex, col);
        this.focusRoot();
      }
      return;
    }
    const from = this.nav.focus;
    this.nav.setFocus(node.rowIndex, cc.col);
    if (interactive) return;
    if (!this.options.enableCellTextSelection) e.preventDefault();
    this.focusRoot();
    if (this.ranges.enabled() && cc.col.auto !== 'selection') {
      if (e.shiftKey && from && from.rowIndex >= 0) {
        if (this.ranges.isEmpty()) this.ranges.start(from.rowIndex, from.col);
        this.ranges.extendTo(node.rowIndex, cc.col);
      } else this.ranges.start(node.rowIndex, cc.col, e.ctrlKey || e.metaKey);
      this.trackRangeDrag();
    }
  };

  /** While the mouse button is down, extend the cell range to the cell under the pointer. */
  private trackRangeDrag(): void {
    let lastX = 0;
    let lastY = 0;
    let timer: any = null;
    const extend = (): void => {
      const el = document.elementFromPoint(lastX, lastY) as any;
      const cellEl = el && el.closest ? el.closest('.hz-cell') : null;
      const cc: CellComp | undefined = cellEl && cellEl.__hzCell;
      if (!cc || cc.rc.owner !== (this as unknown as Grid) || cc.rc.section !== 'body' || cc.rc.node.rowIndex === null) return;
      if (cc.col.auto === 'selection') return;
      this.ranges.extendTo(cc.rc.node.rowIndex, cc.col);
    };
    const move = (ev: MouseEvent): void => {
      lastX = ev.clientX;
      lastY = ev.clientY;
      extend();
      // near an edge of the grid: scroll, and keep extending while the mouse stays there
      const r = this.eViewport.getBoundingClientRect();
      const dy = ev.clientY > r.bottom - 24 ? 24 : ev.clientY < r.top + this.header.height + 24 ? -24 : 0;
      const dx = ev.clientX > r.right - 24 ? 24 : ev.clientX < r.left + this.columns.leftWidth + 24 ? -24 : 0;
      clearInterval(timer);
      timer = null;
      if (dx || dy) {
        timer = setInterval(() => {
          this.eViewport.scrollTop += dy;
          this.eViewport.scrollLeft += dx;
          extend();
        }, 40);
      }
    };
    const up = (): void => {
      clearInterval(timer);
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  }

  private rowEvent(node: RowNode, event: Event | null): any {
    return { node, data: node.data, rowIndex: node.rowIndex, rowPinned: node.rowPinned, event };
  }

  private onClick = (e: MouseEvent): void => {
    const hit = this.locate(e);
    if (!hit) return;
    const { rc, cc } = hit;
    const node = rc.node;
    if (node.detail) return;
    if (cc) this.emitCell('cellClicked', node, cc.col, e);
    this.emit('rowClicked', this.rowEvent(node, e));
    if (isInteractive(e.target, cc ? cc.el : rc.el)) return;
    if (rc.section === 'body') this.selection.onRowClick(node, e);
    if (cc && (cc.col.colDef.singleClickEdit ?? this.options.singleClickEdit) && !this.edit.isInlineEditing(node, cc.col)) {
      if (!this.isBooleanColumn(cc.col)) this.edit.start(node, cc.col, null);
    }
  };

  private onDblClick = (e: MouseEvent): void => {
    const hit = this.locate(e);
    if (!hit) return;
    const { rc, cc } = hit;
    const node = rc.node;
    if (node.detail) return;
    if (cc) this.emitCell('cellDoubleClicked', node, cc.col, e);
    this.emit('rowDoubleClicked', this.rowEvent(node, e));
    if (isInteractive(e.target, cc ? cc.el : rc.el)) return;
    if (cc && this.edit.isInlineEditing(node, cc.col)) return;
    if (cc && !this.isBooleanColumn(cc.col) && this.edit.start(node, cc.col, null)) return;
    if (node.isExpandable() && (rc.full || (cc && cc.col.auto === 'group'))) node.setExpanded(!node.expanded);
  };

  private onContextMenu = (e: MouseEvent): void => {
    const t = e.target as HTMLElement;
    if (t.closest && (t.closest('.hz-header') || t.closest('.hz-grid') !== this.eRoot)) return;
    const hit = this.locate(e);
    if (hit && hit.rc.node.detail) return;
    const tag = t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return; // keep the browser menu in editors
    if (hit && hit.cc) {
      const { rc, cc } = hit;
      if (rc.section === 'body' && rc.node.rowIndex !== null) {
        this.nav.setFocus(rc.node.rowIndex, cc.col);
        if (this.ranges.enabled() && !this.ranges.classesFor(rc.node.rowIndex, cc.col)) this.ranges.start(rc.node.rowIndex, cc.col);
      }
      this.emitCell('cellContextMenu', rc.node, cc.col, e);
    }
    this.menus.showContextMenu(e, hit ? hit.rc.node : null, hit && hit.cc ? hit.cc.col : null);
  };

  // ================================================================ values

  valueGetterParams(col: Column, node: RowNode): any {
    return {
      node,
      data: node.data,
      colDef: col.colDef,
      column: col,
      api: this,
      context: this.options.context,
      getValue: (key: string) => {
        const c = this.columns.get(key);
        return c ? this.getValue(c, node) : getPath(node.data, key);
      },
    };
  }

  /** The value of a data row, straight from its data (valueGetter or field). */
  getLeafValue(col: Column, node: RowNode): any {
    if (node.data === undefined || node.data === null) return undefined;
    const d = col.colDef;
    if (d.valueGetter) return d.valueGetter(this.valueGetterParams(col, node));
    return d.field ? getPath(node.data, d.field) : undefined;
  }

  /** The value a cell shows and sorts by, for any kind of row. */
  getValue(col: Column, node: RowNode): any {
    if (node.footer) {
      if (col.auto === 'group') return node.key;
      return node.aggData ? node.aggData[col.colId] : undefined;
    }
    const hasData = node.data !== undefined && node.data !== null;
    if (col.auto === 'group') {
      if (this.options.treeData || (node.group && !hasData)) return node.key;
      return col.colDef.field || col.colDef.valueGetter ? this.getLeafValue(col, node) : undefined;
    }
    if (node.group) {
      if (node.aggData && node.aggData[col.colId] !== undefined) return node.aggData[col.colId];
      if (!hasData) return node.field === col.colId ? node.key : undefined;
    }
    return this.getLeafValue(col, node);
  }

  formatValue(col: Column, node: RowNode | null, value: any): string | null {
    const d = col.colDef;
    if (!d.valueFormatter) return value instanceof Date ? value.toLocaleDateString() : null;
    // group and totals rows have no value in most columns: do not hand formatters an undefined
    if (node && (node.group || node.footer) && (node.data === undefined || node.data === null) && (value === undefined || value === null)) return null;
    const out = d.valueFormatter({ value, node, data: node ? node.data : undefined, colDef: d, column: col, api: this, context: this.options.context });
    return out === undefined || out === null ? null : String(out);
  }

  /** Label of a group (or of the group a totals row belongs to). */
  groupKeyText(node: RowNode): string {
    const src = node.footer && node.sibling ? node.sibling : node;
    const key = src.key;
    if (key === null || key === undefined || key === '') return this.t('blanks', '(Blanks)');
    const col = src.field ? this.columns.get(src.field) : null;
    if (col && col.colDef.valueFormatter && !this.options.treeData) {
      const out = col.colDef.valueFormatter({ value: key, node: src, data: undefined, colDef: col.colDef, column: col, api: this, context: this.options.context });
      if (out !== undefined && out !== null) return String(out);
    }
    return key instanceof Date ? key.toLocaleDateString() : String(key);
  }

  /** Value used for the clipboard and for exports: numbers, dates and booleans raw, everything else as displayed. */
  exportValue(col: Column, node: RowNode): any {
    const hasData = node.data !== undefined && node.data !== null;
    if (col.auto === 'group' && node.group && !hasData && !node.footer) return this.groupKeyText(node);
    const v = this.getValue(col, node);
    if (typeof v === 'number' || typeof v === 'boolean' || v instanceof Date) return v;
    const f = this.formatValue(col, node, v);
    if (f !== null) return f;
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return Array.isArray(v) ? v.join(', ') : '';
    return v;
  }

  cellParams(col: Column, node: RowNode): any {
    return { value: this.getValue(col, node), node, data: node.data, colDef: col.colDef, column: col, api: this, context: this.options.context };
  }

  isCellEditable(col: Column, node: RowNode): boolean {
    const e = col.colDef.editable;
    if (!e || node.footer || node.detail || node.data === undefined || node.data === null) return false;
    if (typeof e !== 'function') return true;
    return !!e({ node, data: node.data, colDef: col.colDef, column: col, api: this, context: this.options.context });
  }

  isBooleanColumn(col: Column): boolean {
    const d = col.colDef;
    if (d.cellDataType === 'boolean') return true;
    return typeof d.cellRenderer === 'string' && canonicalName(d.cellRenderer) === 'checkboxCellRenderer';
  }

  isSortable(col: Column): boolean {
    return col.colDef.sortable !== false && col.auto !== 'selection';
  }

  wantsRowCheckbox(col: Column, node: RowNode, params: any): boolean {
    const cfg = this.selection.cfg;
    if (!cfg.mode || node.footer || node.detail || node.rowPinned) return false;
    const pureGroup = node.group && (node.data === undefined || node.data === null);
    if (col.auto === 'selection') return !pureGroup || cfg.mode === 'multi';
    const cs = col.colDef.checkboxSelection;
    if (!cs || pureGroup) return false;
    return typeof cs === 'function' ? !!cs(params) : true;
  }

  /** True when a column explicitly uses the group renderer for the master-detail chevron. */
  hasExplicitMasterColumn(): boolean {
    if (this.explicitMaster === undefined) {
      this.explicitMaster = this.columns.displayed.some(
        (c) => !c.auto && typeof c.colDef.cellRenderer === 'string' && canonicalName(c.colDef.cellRenderer) === 'groupCellRenderer'
      );
    }
    return this.explicitMaster;
  }

  /** With master-detail and no column configured for it, the first column gets the chevron. */
  masterColumn(): Column | null {
    if (this.masterCol === undefined) {
      let col: Column | null = null;
      if (this.options.masterDetail && !this.hasExplicitMasterColumn() && !this.columns.displayed.some((c) => c.auto === 'group')) {
        col = this.columns.displayed.find((c) => !c.auto) ?? null;
      }
      this.masterCol = col;
    }
    return this.masterCol;
  }

  /** Write a cell value. Returns true if the data changed. */
  setCellValue(node: RowNode, colKey: string | Column, newValue: any, source = 'api'): boolean {
    const col = this.columns.get(colKey);
    if (!col || node.data === undefined || node.data === null) return false;
    const d = col.colDef;
    const o = this.options;
    const oldValue = this.getLeafValue(col, node);
    let v = newValue;
    const base = { node, data: node.data, colDef: d, column: col, api: this, context: o.context, value: oldValue };
    if (source === 'edit' || source === 'paste') {
      if (d.valueParser) v = d.valueParser({ ...base, oldValue, newValue: v });
      else if (typeof v === 'string') {
        // text typed or pasted into a typed column becomes that type again
        if (d.cellDataType === 'number' || typeof oldValue === 'number') {
          const t = v.trim().replace(/,/g, '');
          v = t === '' ? null : isNaN(Number(t)) ? v : Number(t);
        } else if (d.cellDataType === 'boolean' || typeof oldValue === 'boolean') {
          v = /^(true|1|yes|y)$/i.test(v.trim());
        } else if (d.cellDataType === 'date' || oldValue instanceof Date) {
          v = v.trim() === '' ? null : toDate(v) ?? v;
        }
      }
    }
    const same = d.equals
      ? d.equals(oldValue, v)
      : oldValue === v ||
        ((oldValue === null || oldValue === undefined) && (v === null || v === undefined)) ||
        (oldValue instanceof Date && v instanceof Date && oldValue.getTime() === v.getTime());
    if (same) return false;
    if (d.valueSetter) {
      if (d.valueSetter({ ...base, oldValue, newValue: v }) === false) return false;
    } else if (d.field) setPath(node.data, d.field, v);
    else return false;
    node._qf = null;
    this.edit.record({ node, col, oldValue, newValue: v });
    const ev = this.emit('cellValueChanged', {
      node,
      data: node.data,
      column: col,
      colDef: d,
      rowIndex: node.rowIndex,
      rowPinned: node.rowPinned,
      value: v,
      oldValue,
      newValue: v,
      source,
    });
    if (ev && d.onCellValueChanged) d.onCellValueChanged(ev);
    if (this.destroyed) return true;
    if (!node.rowPinned && this.columns.getValueColumns().length) {
      this.rowModel.reaggregate();
      this.afterModelUpdated(false);
    } else {
      this.rows.refreshNode(node);
      this.chrome.updateStatus();
    }
    return true;
  }

  onNodeDataChanged(node: RowNode): void {
    if (node.rowPinned) {
      this.rows.refreshNode(node);
      return;
    }
    this.rowModel.prepLeaf(node);
    this.refreshModel('filter');
  }

  // ================================================================ model refresh

  refreshModel(step: RefreshStep = 'filter', animate = false): void {
    this.rowModel.refresh(step);
    this.afterModelUpdated(animate);
  }

  private afterModelUpdated(animate: boolean): void {
    this.detail.prune();
    this.ranges.revalidate();
    this.nav.validate();
    const o = this.options;
    if (this.rowModel.grandTotal || this.pinnedTop.some((n) => n.footer) || this.pinnedBottom.some((n) => n.footer)) {
      this.buildPinnedNodes();
      this.rows.renderPinned();
    }
    this.updateCanvasSize();
    if (animate && o.animateRows !== false) this.animate();
    this.rows.refreshView();
    this.chrome.updateOverlay();
    this.chrome.updatePagination();
    this.chrome.updateStatus();
    this.header.updateSelectAll();
    this.updateAria();
    this.emit('modelUpdated', {});
    this.checkFirstData();
  }

  /** Let rows slide to their new place for a moment (after a sort, filter or expand). */
  private animate(): void {
    this.eRoot.classList.add('hz-animating');
    clearTimeout(this.animTimer);
    this.animTimer = setTimeout(() => this.eRoot.classList.remove('hz-animating'), 350);
  }

  onRowHeightsChanged(): void {
    if (this.destroyed) return;
    this.rowModel.layout();
    this.updateCanvasSize();
    this.rows.repositionRows();
    this.rows.onScroll();
  }

  private modelSignature(): string {
    const cm = this.columns;
    const o = this.options;
    return [
      cm.getSortColumns().map((c) => `${c.colId}:${c.sort}`).join(','),
      cm.getRowGroupColumns().map((c) => c.colId).join(','),
      cm.getValueColumns().map((c) => `${c.colId}:${typeof c.aggFunc === 'string' ? c.aggFunc : 'fn'}`).join(','),
      o.treeData ? 'tree' : '',
      o.groupDisplayType ?? '',
    ].join('|');
  }

  /** The set or order of columns changed: rebuild header and cells, keep rows. */
  private onColumnsChanged(): void {
    this.masterCol = undefined;
    this.explicitMaster = undefined;
    this.columns.refresh();
    this.header.render();
    this.ranges.revalidate();
    this.nav.validate();
    this.updateCanvasSize();
    this.rows.refreshView();
    this.updateAria();
    this.emit('displayedColumnsChanged', {});
  }

  onColumnWidthsChanged(): void {
    this.columns.layout();
    this.header.layout();
    this.rows.updateColumnPositions();
    this.updateCanvasSize();
  }

  sortFromHeader(col: Column, multiKeyPressed: boolean): void {
    if (!this.isSortable(col)) return;
    const o = this.options;
    const order: SortDirection[] = col.colDef.sortingOrder ?? ['asc', 'desc', null];
    const next = order[(order.indexOf(col.sort) + 1) % order.length];
    const multi = !o.suppressMultiSort && (!!o.alwaysMultiSort || multiKeyPressed);
    this.columns.setSort(col, next, multi);
    this.onSortChanged('uiColumnSorted', [col]);
  }

  setColumnSort(col: Column, dir: SortDirection): void {
    this.columns.setSort(col, dir, false);
    this.onSortChanged('api', [col]);
  }

  private onSortChanged(source: string, cols: Column[]): void {
    this.header.updateSort();
    this.refreshModel('sort', true);
    this.emit('sortChanged', { source, columns: cols, column: cols[0] ?? null });
  }

  onFilterModelChanged(source: string, cols: Column[]): void {
    this.header.updateFilters();
    this.rowModel.page = 0;
    this.refreshModel('filter', true);
    this.emit('filterChanged', { source, columns: cols });
  }

  moveColumnByDrag(col: Column, target: Column, before: boolean): void {
    let pinnedChanged = false;
    if (col.pinned !== target.pinned && !col.colDef.lockPinned) {
      col.pinned = target.pinned;
      pinnedChanged = true;
    }
    this.columns.moveRelative(col, target, before);
    this.onColumnsChanged();
    this.emit('columnMoved', { column: col, columns: [col], finished: true, source: 'uiColumnMoved', toIndex: this.columns.all.indexOf(col) });
    if (pinnedChanged) this.emit('columnPinned', { column: col, columns: [col], pinned: col.pinned, source: 'uiColumnMoved' });
  }

  // ================================================================ options api

  getGridOption<K extends keyof GridOptions<TData>>(key: K): GridOptions<TData>[K] {
    return this.options[key];
  }

  setGridOption<K extends keyof GridOptions<TData>>(key: K, value: GridOptions<TData>[K]): void {
    this.updateGridOptions({ [key]: value } as Partial<GridOptions<TData>>);
  }

  updateGridOptions(changes: Partial<GridOptions<TData>>): void {
    if (this.destroyed) return;
    const o = this.options as any;
    const keys: string[] = [];
    for (const k in changes) {
      if (o[k] !== (changes as any)[k]) {
        o[k] = (changes as any)[k];
        keys.push(k);
      }
    }
    if (!keys.length) return;
    const has = (...names: string[]): boolean => names.some((n) => keys.indexOf(n) >= 0);

    let cols = false;
    let header = false;
    let model: RefreshStep | null = null;
    let redraw = false;
    let pinned = false;
    const need = (step: RefreshStep): void => {
      const rank: Record<string, number> = { group: 0, filter: 0, aggregate: 1, sort: 2, map: 3, page: 4 };
      if (model === null || rank[step] < rank[model]) model = step;
    };

    if (has('frameworkOverrides')) this.fw = o.frameworkOverrides ?? null;
    if (has('rowSelection', 'suppressRowClickSelection', 'rowMultiSelectWithClick', 'isRowSelectable')) {
      if (this.selection.configure()) cols = true;
      header = true;
      redraw = true;
    }
    if (has('columnDefs', 'defaultColDef', 'columnTypes', 'autoGroupColumnDef', 'treeData', 'groupDisplayType', 'suppressAggFuncInHeader')) cols = true;
    if (has('quickFilterText', 'isExternalFilterPresent', 'doesExternalFilterPass', 'getDataPath', 'groupDefaultExpanded', 'isGroupOpenByDefault', 'treeData')) need('filter');
    if (has('masterDetail', 'isRowMaster')) {
      for (const n of this.rowModel.leafNodes) this.rowModel.prepLeaf(n);
      this.masterCol = undefined;
      need('map');
      redraw = true;
    }
    if (has('groupTotalRow', 'grandTotalRow', 'groupIncludeFooter', 'groupIncludeTotalFooter')) {
      need('map');
      pinned = true;
    }
    if (has('pagination', 'paginationPageSize')) need('page');
    if (has('rowHeight', 'getRowHeight', 'detailRowHeight', 'detailRowAutoHeight', 'density')) {
      this.applySizes();
      need('page');
      redraw = true;
      pinned = true;
    }
    if (has('headerHeight', 'groupHeaderHeight', 'floatingFiltersHeight', 'localeText', 'density')) header = true;
    if (has('ariaLabel', 'localeText')) redraw = true;
    if (has('theme', 'density', 'columnBorders', 'domLayout', 'enableCellTextSelection', 'animateRows', 'cellSelection', 'enableRangeSelection')) {
      this.applyTheme();
      if (has('domLayout')) redraw = true;
    }
    if (has('pinnedTopRowData', 'pinnedBottomRowData')) pinned = true;
    if (has(...REDRAW_KEYS)) redraw = true;
    if (has('detailCellRenderer', 'detailCellRendererParams')) redraw = true;

    if (cols) {
      const before = this.modelSignature();
      this.masterCol = undefined;
      this.explicitMaster = undefined;
      this.columns.setColumnDefs(o.columnDefs);
      this.filters.invalidateQuickText();
      if (before !== this.modelSignature() || has('treeData', 'groupDisplayType')) need('filter');
      header = true;
      redraw = true;
      pinned = true;
    }
    if (has('rowData')) {
      this.edit.stop(true);
      this.rowModel.setRowData(o.rowData);
      if (o.getRowId) this.selection.prune();
      else this.selection.clear('rowDataChanged');
      this.edit.clearHistory();
      this.overlayForced = null;
      need('filter');
    }
    if (model !== null) this.rowModel.refresh(model);
    if (pinned) this.buildPinnedNodes();
    if (header) this.header.render();
    if (cols) {
      this.ranges.revalidate();
      this.nav.validate();
    }
    if (pinned) this.rows.renderPinned();
    if (model !== null || redraw) this.afterModelUpdated(false);
    if (has('loading', 'overlayNoRowsTemplate', 'overlayLoadingTemplate', 'suppressNoRowsOverlay')) this.chrome.updateOverlay();
    if (has('paginationPageSizeSelector', 'suppressPaginationPanel', 'pagination', 'localeText')) {
      if (has('localeText')) this.chrome.build();
      this.chrome.updatePagination();
    }
    if (has('statusBar')) this.chrome.updateStatus();
    if (has('rowData')) this.emit('rowDataUpdated', {});
    if (cols) this.emit('displayedColumnsChanged', {});
    if (has('paginationPageSize', 'pagination')) this.emit('paginationChanged', { newPage: false, newPageSize: true });
  }

  // ================================================================ rows api

  getRowNode(id: string | number): RowNode<TData> | undefined {
    return this.rowModel.getNode(String(id));
  }

  forEachNode(callback: (node: RowNode<TData>, index: number) => void): void {
    this.rowModel.forEachNode(callback);
  }

  forEachLeafNode(callback: (node: RowNode<TData>, index: number) => void): void {
    this.rowModel.leafNodes.forEach(callback);
  }

  forEachNodeAfterFilter(callback: (node: RowNode<TData>, index: number) => void): void {
    let i = 0;
    const visit = (nodes: RowNode[]): void => {
      for (const n of nodes) {
        callback(n, i++);
        if (n.childrenAfterGroup) visit(n.childrenAfterGroup);
      }
    };
    visit(this.rowModel.root.childrenAfterGroup ?? []);
  }

  forEachNodeAfterFilterAndSort(callback: (node: RowNode<TData>, index: number) => void): void {
    this.rowModel.forEachAfterFilterAndSort(callback);
  }

  getDisplayedRowCount(): number {
    return this.rowModel.displayed.length;
  }

  getDisplayedRowAtIndex(index: number): RowNode<TData> | undefined {
    return this.rowModel.displayed[index];
  }

  getPinnedTopRow(index: number): RowNode<TData> | undefined {
    return this.pinnedTop[index];
  }

  getPinnedBottomRow(index: number): RowNode<TData> | undefined {
    return this.pinnedBottom[index];
  }

  getPinnedTopRowCount(): number {
    return this.pinnedTop.length;
  }

  getPinnedBottomRowCount(): number {
    return this.pinnedBottom.length;
  }

  applyTransaction(transaction: RowTransaction<TData>): RowTransactionResult<TData> {
    const res = this.rowModel.applyTransaction(transaction);
    if (res.remove.length) this.selection.prune();
    this.overlayForced = null;
    this.refreshModel('filter');
    this.emit('rowDataUpdated', {});
    return res;
  }

  refreshCells(params: { rowNodes?: RowNode<TData>[]; columns?: (string | Column)[]; force?: boolean } = {}): void {
    const cols = params.columns ? (params.columns.map((c) => this.columns.get(c)).filter(Boolean) as Column[]) : undefined;
    this.rows.refreshCells(params.rowNodes, cols);
  }

  redrawRows(params: { rowNodes?: RowNode<TData>[] } = {}): void {
    if (params.rowNodes) this.rows.refreshCells(params.rowNodes);
    else this.rows.redraw();
  }

  refreshClientSideRowModel(step: 'group' | 'filter' | 'aggregate' | 'sort' | 'map' = 'filter'): void {
    this.refreshModel(step);
  }

  getCellValue(params: { rowNode: RowNode<TData>; colKey: string | Column; useFormatter?: boolean }): any {
    const col = this.columns.get(params.colKey);
    if (!col) return undefined;
    const v = this.getValue(col, params.rowNode);
    return params.useFormatter ? this.formatValue(col, params.rowNode, v) ?? v : v;
  }

  resetRowHeights(): void {
    for (const n of this.rowModel.leafNodes) n._autoH = 0;
    this.onRowHeightChanged();
  }

  onRowHeightChanged(): void {
    this.rowModel.layout();
    this.updateCanvasSize();
    this.rows.refreshView();
  }

  // ================================================================ selection api

  getSelectedRows(): TData[] {
    return this.selection.getSelectedNodes().map((n) => n.data) as TData[];
  }

  getSelectedNodes(): RowNode<TData>[] {
    return this.selection.getSelectedNodes();
  }

  selectAll(source?: 'all' | 'filtered' | 'currentPage'): void {
    this.selection.selectAll(source ?? 'all', 'api');
  }

  deselectAll(): void {
    this.selection.deselectAll('all', 'api');
  }

  setNodesSelected(params: { nodes: RowNode<TData>[]; newValue: boolean }): void {
    this.selection.setNodes(params.nodes, params.newValue, { source: 'api' });
  }

  getCellRanges(): CellRange[] {
    return this.ranges.getCellRanges();
  }

  addCellRange(params: {
    rowStartIndex: number;
    rowEndIndex: number;
    columnStart?: string | Column;
    columnEnd?: string | Column;
    columns?: (string | Column)[];
  }): void {
    const list = params.columns?.map((c) => this.columns.get(c)).filter(Boolean) as Column[] | undefined;
    const start = list && list.length ? list[0] : this.columns.get(params.columnStart ?? null);
    const end = list && list.length ? list[list.length - 1] : this.columns.get(params.columnEnd ?? params.columnStart ?? null);
    if (!start || !end) return;
    this.ranges.start(params.rowStartIndex, start, true);
    this.ranges.extendTo(params.rowEndIndex, end);
  }

  clearCellSelection(): void {
    this.ranges.clear();
  }

  clearRangeSelection(): void {
    this.ranges.clear();
  }

  // ================================================================ columns api

  getColumn(key: string | Column): Column | null {
    return this.columns.get(key);
  }

  getColumns(): Column[] {
    return this.columns.all.slice();
  }

  getColumnDefs(): (ColDef<TData> | ColGroupDef<TData>)[] {
    return this.columns.defs;
  }

  getAllDisplayedColumns(): Column[] {
    return this.columns.displayed.slice();
  }

  getAllGridColumns(): Column[] {
    return this.columns.allWithAuto();
  }

  getColumnState(): ColumnState[] {
    return this.columns.getColumnState();
  }

  applyColumnState(params: ApplyColumnStateParams): boolean {
    const before = this.modelSignature();
    const ok = this.columns.applyColumnState(params);
    if (before !== this.modelSignature()) this.rowModel.refresh('filter');
    this.onColumnsChanged();
    this.afterModelUpdated(false);
    return ok;
  }

  resetColumnState(): void {
    const before = this.modelSignature();
    this.columns.resetColumnState();
    if (before !== this.modelSignature()) this.rowModel.refresh('filter');
    this.onColumnsChanged();
    this.afterModelUpdated(false);
    this.emit('columnMoved', { column: null, columns: [], finished: true, source: 'api' });
  }

  private resolveCols(keys: (string | Column)[]): Column[] {
    return keys.map((k) => this.columns.get(k)).filter(Boolean) as Column[];
  }

  setColumnsVisible(keys: (string | Column)[], visible: boolean): void {
    const cols = this.resolveCols(keys).filter((c) => !c.auto && c.visible !== visible);
    if (!cols.length) return;
    for (const c of cols) c.visible = visible;
    this.onColumnsChanged();
    this.emit('columnVisible', { column: cols[0], columns: cols, visible, source: 'api' });
  }

  setColumnsPinned(keys: (string | Column)[], pinned: boolean | 'left' | 'right' | null): void {
    const side = normPinned(pinned);
    const cols = this.resolveCols(keys).filter((c) => !c.auto && c.pinned !== side);
    if (!cols.length) return;
    for (const c of cols) c.pinned = side;
    this.onColumnsChanged();
    this.emit('columnPinned', { column: cols[0], columns: cols, pinned: side, source: 'api' });
  }

  setColumnWidths(widths: { key: string | Column; newWidth: number }[], finished = true): void {
    const cols: Column[] = [];
    for (const w of widths) {
      const col = this.columns.get(w.key);
      if (!col) continue;
      this.columns.setWidth(col, w.newWidth);
      cols.push(col);
    }
    if (!cols.length) return;
    this.onColumnWidthsChanged();
    this.emit('columnResized', { column: cols[0], columns: cols, finished, source: 'api' });
  }

  moveColumns(keys: (string | Column)[], toIndex: number): void {
    const cols = this.resolveCols(keys);
    if (!cols.length) return;
    this.columns.moveToIndex(cols, toIndex);
    this.onColumnsChanged();
    this.emit('columnMoved', { column: cols[0], columns: cols, finished: true, toIndex, source: 'api' });
  }

  autoSizeColumns(keys: (string | Column)[], skipHeader = false): void {
    const cols = this.resolveCols(keys).filter((c) => !c.colDef.suppressAutoSize && c.visible);
    const changed: Column[] = [];
    for (const col of cols) {
      let w = skipHeader ? 0 : this.header.contentWidth(col);
      w = Math.max(w, this.rows.contentWidth(col));
      if (w > 0) {
        this.columns.setWidth(col, w + 2);
        changed.push(col);
      }
    }
    if (!changed.length) return;
    this.onColumnWidthsChanged();
    this.emit('columnResized', { column: changed[0], columns: changed, finished: true, source: 'autosizeColumns' });
  }

  autoSizeAllColumns(skipHeader = false): void {
    this.autoSizeColumns(this.columns.displayed, skipHeader);
  }

  sizeColumnsToFit(): void {
    const vw = this.viewportWidth || this.eViewport.clientWidth;
    if (vw <= 0) return;
    const all = this.columns.displayed;
    let pending = all.filter((c) => !c.colDef.suppressSizeToFit && c.auto !== 'selection');
    let space = vw - all.filter((c) => pending.indexOf(c) < 0).reduce((s, c) => s + c.width, 0);
    const weight = new Map(pending.map((c) => [c, c.width]));
    const result = new Map<Column, number>();
    for (let guard = 0; guard < 1000 && pending.length; guard++) {
      const total = pending.reduce((s, c) => s + weight.get(c)!, 0);
      const hit = pending.find((c) => {
        const w = (space * weight.get(c)!) / total;
        return w < c.minWidth || w > c.maxWidth;
      });
      if (!hit) break;
      const w = (space * weight.get(hit)!) / total;
      const fixed = w < hit.minWidth ? hit.minWidth : hit.maxWidth;
      result.set(hit, fixed);
      space -= fixed;
      pending = pending.filter((c) => c !== hit);
    }
    const total = pending.reduce((s, c) => s + weight.get(c)!, 0);
    let used = 0;
    pending.forEach((c, i) => {
      const w = i === pending.length - 1 ? Math.floor(space - used) : Math.floor((space * weight.get(c)!) / total);
      result.set(c, Math.max(c.minWidth, w));
      used += result.get(c)!;
    });
    for (const [c, w] of result) this.columns.setWidth(c, w);
    this.onColumnWidthsChanged();
    this.emit('columnResized', { column: null, columns: Array.from(result.keys()), finished: true, source: 'sizeColumnsToFit' });
  }

  setRowGroupColumns(keys: (string | Column)[]): void {
    const cols = this.resolveCols(keys).filter((c) => !c.auto);
    for (const c of this.columns.all) {
      const i = cols.indexOf(c);
      c.rowGroup = i >= 0;
      c.rowGroupIndex = i >= 0 ? i : null;
    }
    this.masterCol = undefined;
    this.columns.refresh();
    this.rowModel.refresh('filter');
    this.header.render();
    this.afterModelUpdated(false);
    this.emit('columnRowGroupChanged', { column: cols[0] ?? null, columns: cols, source: 'api' });
    this.emit('displayedColumnsChanged', {});
  }

  getRowGroupColumns(): Column[] {
    return this.columns.getRowGroupColumns();
  }

  showColumnChooser(): void {
    this.menus.showColumnChooser();
  }

  // ================================================================ filter api

  getFilterModel(): FilterModel {
    return this.filters.getModel();
  }

  setFilterModel(model: FilterModel | null): void {
    this.filters.setModel(model, 'api');
  }

  getColumnFilterModel(key: string | Column): ColumnFilterModel | null {
    const col = this.columns.get(key);
    return col ? this.filters.model[col.colId] ?? null : null;
  }

  setColumnFilterModel(key: string | Column, model: ColumnFilterModel | null): void {
    const col = this.columns.get(key);
    if (col) this.filters.setColumnModel(col, model, 'api');
  }

  isColumnFilterPresent(): boolean {
    return this.filters.isAnyColumnActive();
  }

  isAnyFilterPresent(): boolean {
    const o = this.options;
    return (
      this.filters.isAnyColumnActive() ||
      String(o.quickFilterText ?? '').trim() !== '' ||
      (!!o.doesExternalFilterPass && (!o.isExternalFilterPresent || !!o.isExternalFilterPresent()))
    );
  }

  /** Run the filters again, for example after the answer of your external filter changed. */
  onFilterChanged(): void {
    this.onFilterModelChanged('api', []);
  }

  showColumnFilter(key: string | Column): void {
    const col = this.columns.get(key);
    if (col) this.menus.showFilter(col, this.header.cellElement(col));
  }

  // ================================================================ editing api

  startEditingCell(params: { rowIndex: number; colKey: string | Column; key?: string }): void {
    const col = this.columns.get(params.colKey);
    const node = this.rowModel.displayed[params.rowIndex];
    if (!col || !node) return;
    this.nav.setFocus(params.rowIndex, col, { scroll: true });
    this.edit.start(node, col, params.key ?? null);
  }

  stopEditing(cancel = false): void {
    this.edit.stop(cancel);
  }

  getEditingCells(): { rowIndex: number; column: Column }[] {
    const a = this.edit.active;
    return a ? [{ rowIndex: a.node.rowIndex ?? -1, column: a.col }] : [];
  }

  undoCellEditing(): void {
    this.edit.undo();
  }

  redoCellEditing(): void {
    this.edit.redo();
  }

  getCurrentUndoSize(): number {
    return this.edit.undoSize();
  }

  getCurrentRedoSize(): number {
    return this.edit.redoSize();
  }

  // ================================================================ focus / scroll api

  getFocusedCell(): { rowIndex: number; column: Column } | null {
    const f = this.nav.focus;
    return f ? { rowIndex: f.rowIndex, column: f.col } : null;
  }

  setFocusedCell(rowIndex: number, colKey: string | Column): void {
    const col = this.columns.get(colKey);
    if (!col) return;
    this.nav.setFocus(rowIndex, col, { scroll: true });
    this.focusRoot();
  }

  clearFocusedCell(): void {
    this.nav.clear();
  }

  ensureIndexVisible(index: number, position?: 'top' | 'middle' | 'bottom' | null): void {
    const rm = this.rowModel;
    if (index < 0 || index >= rm.displayed.length) return;
    const vp = this.eViewport;
    const top = rm.tops[index];
    const hgt = rm.displayed[index].rowHeight;
    const view = this.bodyHeight();
    if (view <= 0) return;
    let st = vp.scrollTop;
    if (position === 'top') st = top;
    else if (position === 'bottom') st = top + hgt - view;
    else if (position === 'middle') st = top - (view - hgt) / 2;
    else if (top < st) st = top;
    else if (top + hgt > st + view) st = top + hgt - view;
    st = Math.max(0, st);
    if (st !== vp.scrollTop) {
      vp.scrollTop = st;
      this.rows.onScroll(); // render now, so the row can be used straight away
    }
  }

  ensureNodeVisible(node: RowNode<TData>, position?: 'top' | 'middle' | 'bottom' | null): void {
    if (node.rowIndex !== null) this.ensureIndexVisible(node.rowIndex, position);
  }

  ensureColumnVisible(key: string | Column): void {
    const col = this.columns.get(key);
    if (!col || col.pinned || !col.visible) return;
    const vp = this.eViewport;
    const view = vp.clientWidth - this.columns.leftWidth - this.columns.rightWidth;
    if (view <= 0) return;
    let sl = vp.scrollLeft;
    if (col.left < sl) sl = col.left;
    else if (col.left + col.width > sl + view) sl = col.left + col.width - view;
    if (sl !== vp.scrollLeft) {
      vp.scrollLeft = Math.max(0, sl);
      this.rows.onScroll();
    }
  }

  // ================================================================ groups / master-detail api

  setRowNodeExpanded(node: RowNode<TData>, expanded: boolean): void {
    if (!node.isExpandable() || node.expanded === expanded) return;
    node.expanded = expanded;
    if (node.group) this.rowModel.expandedState.set(node.id, expanded);
    this.refreshModel('map', true);
    this.emit('rowGroupOpened', { ...this.rowEvent(node, null), expanded });
  }

  expandAll(): void {
    this.setAllExpanded(true);
  }

  collapseAll(): void {
    this.setAllExpanded(false);
  }

  private setAllExpanded(expanded: boolean): void {
    this.rowModel.setAllExpanded(expanded);
    if (this.options.masterDetail) for (const n of this.rowModel.leafNodes) if (n.master) n.expanded = expanded;
    this.refreshModel('map');
  }

  getDetailGridInfo(id: string): { id: string; api: GridApi<any> } | undefined {
    return this.detail.info(id);
  }

  forEachDetailGridInfo(callback: (info: { id: string; api: GridApi<any> }, index: number) => void): void {
    this.detail.forEach(callback);
  }

  // ================================================================ pagination api

  paginationGetCurrentPage(): number {
    return this.rowModel.page;
  }

  paginationGetTotalPages(): number {
    return this.rowModel.pageCount;
  }

  paginationGetPageSize(): number {
    return this.pageSize();
  }

  paginationGetRowCount(): number {
    return this.rowModel.rowCount;
  }

  paginationGoToPage(page: number): void {
    const target = clamp(Math.floor(page), 0, this.rowModel.pageCount - 1);
    if (target === this.rowModel.page) return;
    this.edit.stop(false);
    this.rowModel.page = target;
    this.eViewport.scrollTop = 0;
    this.ranges.clear(true);
    this.refreshModel('page');
    this.emit('paginationChanged', { newPage: true, newPageSize: false });
  }

  paginationGoToNextPage(): void {
    this.paginationGoToPage(this.rowModel.page + 1);
  }

  paginationGoToPreviousPage(): void {
    this.paginationGoToPage(this.rowModel.page - 1);
  }

  paginationGoToFirstPage(): void {
    this.paginationGoToPage(0);
  }

  paginationGoToLastPage(): void {
    this.paginationGoToPage(this.rowModel.pageCount - 1);
  }

  // ================================================================ overlays

  showLoadingOverlay(): void {
    this.overlayForced = 'loading';
    this.chrome.updateOverlay();
  }

  showNoRowsOverlay(): void {
    this.overlayForced = 'noRows';
    this.chrome.updateOverlay();
  }

  hideOverlay(): void {
    this.overlayForced = 'none';
    this.chrome.updateOverlay();
  }

  // ================================================================ clipboard / export

  copyToClipboard(params: { includeHeaders?: boolean } = {}): void {
    this.clipboard.copy(params.includeHeaders);
  }

  copySelectedRowsToClipboard(params: { includeHeaders?: boolean } = {}): void {
    this.clipboard.copySelectedRows(params.includeHeaders);
  }

  getDataAsCsv(params: CsvExportParams<TData> = {}): string {
    const p = { ...(this.options.defaultCsvExportParams || {}), ...params };
    return toCsv(collectExport(this, p), p);
  }

  exportDataAsCsv(params: CsvExportParams<TData> = {}): void {
    const p = { ...(this.options.defaultCsvExportParams || {}), ...params };
    const csv = toCsv(collectExport(this, p), p);
    downloadBlob(new Blob([(p.suppressBom ? '' : '\uFEFF') + csv], { type: 'text/csv;charset=utf-8' }), withExt(p.fileName, '.csv'));
  }

  async getDataAsExcel(params: ExcelExportParams<TData> = {}): Promise<Blob> {
    const p = { ...(this.options.defaultExcelExportParams || {}), ...params };
    const bytes = await toXlsx(collectExport(this, p), p);
    return new Blob([bytes as unknown as BlobPart], { type: XLSX_MIME });
  }

  async exportDataAsExcel(params: ExcelExportParams<TData> = {}): Promise<void> {
    const p = { ...(this.options.defaultExcelExportParams || {}), ...params };
    const blob = await this.getDataAsExcel(p);
    downloadBlob(blob, withExt(p.fileName, '.xlsx'));
  }

  // ================================================================ lifecycle

  hidePopupMenu(): void {
    this.popups.closeAll();
  }

  isDestroyed(): boolean {
    return this.destroyed;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.emit('gridPreDestroyed', {});
    this.edit.stop(true);
    this.popups.closeAll();
    this.tooltip.detach();
    this.destroyed = true;
    clearTimeout(this.animTimer);
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    if (typeof window !== 'undefined') window.removeEventListener('resize', this.onWindowResize);
    this.detail.destroyAll();
    this.rows.destroy();
    this.chrome.destroy();
    this.listeners.clear();
    this.eRoot.remove();
  }
}

/** Create a grid inside `element`. Returns the grid's API. */
export function createGrid<TData = any>(element: HTMLElement, options: GridOptions<TData>): GridApi<TData> {
  if (!element) throw new Error('[huzkar-grid] createGrid: the container element is missing.');
  return new Grid<TData>(element, options || {});
}
