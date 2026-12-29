import type { Grid } from './grid';
import type { RowNode } from './rowModel';
import type { GridApi, GridOptions } from './types';
import { mountComponent, resolveComponent, type ComponentHandle } from './components';
import { ICONS } from './icons';
import { getPath, h, icon } from './utils';

const fmt = (n: number): string => n.toLocaleString();

const fmtNum = (n: number): string =>
  n.toLocaleString(undefined, { maximumFractionDigits: 2 });

/** The parts around the rows: pagination bar, status bar and overlays. */
export class Chrome {
  private pageSize!: HTMLSelectElement;
  private pageSizeWrap!: HTMLElement;
  private summary!: HTMLElement;
  private pageText!: HTMLElement;
  private btnFirst!: HTMLButtonElement;
  private btnPrev!: HTMLButtonElement;
  private btnNext!: HTMLButtonElement;
  private btnLast!: HTMLButtonElement;
  private overlayKind: string | null = null;
  private overlayHandle: ComponentHandle | null = null;

  constructor(private grid: Grid) {}

  build(): void {
    const g = this.grid;
    const bar = g.ePagination;
    bar.textContent = '';
    bar.setAttribute('aria-label', g.t('pagination', 'Pagination'));

    this.pageSizeWrap = h('label', 'hz-page-size');
    this.pageSizeWrap.appendChild(h('span', null, g.t('pageSize', 'Page size')));
    this.pageSize = h('select', 'hz-input');
    this.pageSize.addEventListener('change', () => {
      g.setGridOption('paginationPageSize', Number(this.pageSize.value));
    });
    this.pageSizeWrap.appendChild(this.pageSize);

    this.summary = h('span', 'hz-page-summary');
    this.summary.setAttribute('aria-live', 'polite');

    const nav = h('div', 'hz-page-nav');
    const mk = (svg: string, label: string, fn: () => void): HTMLButtonElement => {
      const b = h('button', 'hz-icon-btn');
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.title = label;
      b.appendChild(icon(svg));
      b.addEventListener('click', fn);
      return b;
    };
    this.btnFirst = mk(ICONS.first, g.t('firstPage', 'First page'), () => g.paginationGoToFirstPage());
    this.btnPrev = mk(ICONS.chevronLeft, g.t('previousPage', 'Previous page'), () => g.paginationGoToPreviousPage());
    this.pageText = h('span', 'hz-page-text');
    this.btnNext = mk(ICONS.chevronRight, g.t('nextPage', 'Next page'), () => g.paginationGoToNextPage());
    this.btnLast = mk(ICONS.last, g.t('lastPage', 'Last page'), () => g.paginationGoToLastPage());
    nav.append(this.btnFirst, this.btnPrev, this.pageText, this.btnNext, this.btnLast);

    bar.append(this.pageSizeWrap, this.summary, nav);
    this.updatePagination();
    this.updateStatus();
  }

  updatePagination(): void {
    const g = this.grid;
    const o = g.options;
    const bar = g.ePagination;
    const show = !!o.pagination && !o.suppressPaginationPanel;
    bar.style.display = show ? '' : 'none';
    if (!show || !this.pageSize) return;
    const rm = g.rowModel;
    const size = g.pageSize();

    const selector = o.paginationPageSizeSelector;
    if (selector === false) this.pageSizeWrap.style.display = 'none';
    else {
      this.pageSizeWrap.style.display = '';
      const sizes = Array.isArray(selector) && selector.length ? selector.slice() : [20, 50, 100];
      if (sizes.indexOf(size) < 0) sizes.push(size);
      sizes.sort((a, b) => a - b);
      const key = sizes.join(',');
      if (this.pageSize.dataset.sizes !== key) {
        this.pageSize.textContent = '';
        for (const s of sizes) {
          const opt = h('option', null, String(s));
          opt.value = String(s);
          this.pageSize.appendChild(opt);
        }
        this.pageSize.dataset.sizes = key;
      }
      this.pageSize.value = String(size);
    }

    const total = rm.rowCount;
    const from = total ? rm.page * size + 1 : 0;
    const to = Math.min(total, (rm.page + 1) * size);
    this.summary.textContent = `${fmt(from)} ${g.t('to', 'to')} ${fmt(to)} ${g.t('of', 'of')} ${fmt(total)}`;
    this.pageText.textContent = `${g.t('page', 'Page')} ${fmt(rm.page + 1)} ${g.t('of', 'of')} ${fmt(rm.pageCount)}`;
    const atStart = rm.page <= 0;
    const atEnd = rm.page >= rm.pageCount - 1;
    this.btnFirst.disabled = atStart;
    this.btnPrev.disabled = atStart;
    this.btnNext.disabled = atEnd;
    this.btnLast.disabled = atEnd;
  }

  updateStatus(): void {
    const g = this.grid;
    const bar = g.eStatus;
    if (!g.options.statusBar) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = '';
    bar.textContent = '';
    const rm = g.rowModel;
    const total = rm.leafNodes.length;
    const filtered = rm.filteredLeaves.length;
    const left = h('div', 'hz-status-group');
    const add = (parent: HTMLElement, label: string, value: string): void => {
      const item = h('span', 'hz-status-item');
      item.append(h('span', 'hz-status-label', label), ' ', h('span', 'hz-status-value', value));
      parent.appendChild(item);
    };
    add(left, g.t('rows', 'Rows'), fmt(total));
    if (filtered !== total) add(left, g.t('filtered', 'Filtered'), fmt(filtered));
    const selected = g.selection.count();
    if (selected) add(left, g.t('selected', 'Selected'), fmt(selected));
    bar.appendChild(left);

    const agg = g.ranges.aggregate();
    if (agg && agg.count > 0) {
      const right = h('div', 'hz-status-group');
      if (agg.numbers > 0) {
        add(right, g.t('avg', 'Average'), fmtNum(agg.sum / agg.numbers));
        add(right, g.t('count', 'Count'), fmt(agg.count));
        add(right, g.t('min', 'Min'), fmtNum(agg.min));
        add(right, g.t('max', 'Max'), fmtNum(agg.max));
        add(right, g.t('sum', 'Sum'), fmtNum(agg.sum));
      } else add(right, g.t('count', 'Count'), fmt(agg.count));
      bar.appendChild(right);
    }
  }

  updateOverlay(): void {
    const g = this.grid;
    const o = g.options;
    const rm = g.rowModel;
    let kind: string | null = null;
    if (g.overlayForced === 'loading' || g.overlayForced === 'noRows') kind = g.overlayForced;
    else if (g.overlayForced !== 'none') {
      if (o.loading === true || (o.loading === undefined && !rm.hasData)) kind = 'loading';
      else if (rm.displayed.length === 0 && !o.suppressNoRowsOverlay) kind = rm.leafNodes.length ? 'noMatch' : 'noRows';
    }
    g.eRoot.classList.toggle('hz-empty', rm.displayed.length === 0);
    if (kind === this.overlayKind) return;
    this.overlayKind = kind;
    this.overlayHandle?.destroy();
    this.overlayHandle = null;
    const el = g.eOverlay;
    el.textContent = '';
    el.style.display = kind ? '' : 'none';
    if (!kind) return;
    const box = h('div', 'hz-overlay-box');
    box.setAttribute('role', 'status');
    el.appendChild(box);
    const compRef = kind === 'loading' ? o.loadingOverlayComponent : o.noRowsOverlayComponent;
    const template = kind === 'loading' ? o.overlayLoadingTemplate : o.overlayNoRowsTemplate;
    if (compRef) {
      const comp = resolveComponent(g, compRef, 'renderer');
      if (comp) this.overlayHandle = mountComponent(g, comp, { api: g, context: o.context }, box);
    } else if (template) {
      box.innerHTML = template;
    } else if (kind === 'loading') {
      box.append(h('span', 'hz-spinner'), h('span', null, g.t('loading', 'Loading...')));
    } else {
      box.textContent = kind === 'noMatch' ? g.t('noMatchingRows', 'No rows match the filter') : g.t('noRows', 'No rows to show');
    }
  }

  destroy(): void {
    this.overlayHandle?.destroy();
    this.overlayHandle = null;
  }
}

/** Small text tooltips for cells (`tooltipField`, `tooltipValueGetter`) and headers (`headerTooltip`). */
export class TooltipService {
  private el: HTMLElement | null = null;
  private timer: any = null;
  private current: Element | null = null;

  constructor(private grid: Grid) {}

  attach(): void {
    const root = this.grid.eRoot;
    root.addEventListener('mouseover', this.onOver);
    root.addEventListener('mouseleave', this.hide);
    root.addEventListener('mousedown', this.hide);
  }

  private onOver = (e: Event): void => {
    const g = this.grid;
    const t = e.target as Element;
    const host = t && t.closest ? t.closest('[data-hz-tip], .hz-cell') : null;
    if (host === this.current) return;
    this.hide();
    if (!host || host.closest('.hz-grid') !== g.eRoot) return;
    const text = (host as HTMLElement).dataset.hzTip ?? g.rows.tooltipFor(host as HTMLElement);
    if (text === null || text === undefined || text === '') return;
    this.current = host;
    this.timer = setTimeout(() => this.show(host, String(text)), g.options.tooltipShowDelay ?? 600);
  };

  private show(host: Element, text: string): void {
    if (!host.isConnected) return;
    const g = this.grid;
    const el = (this.el = h('div', 'hz-tooltip ' + g.themeClasses(), text));
    el.setAttribute('role', 'tooltip');
    g.popups.adopt(el);
    g.popupParent().appendChild(el);
    const r = host.getBoundingClientRect();
    const tr = el.getBoundingClientRect();
    let x = r.left + 8;
    let y = r.bottom + 6;
    if (y + tr.height > window.innerHeight - 4) y = r.top - tr.height - 6;
    x = Math.max(4, Math.min(x, window.innerWidth - tr.width - 4));
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(Math.max(4, y))}px`;
  }

  hide = (): void => {
    clearTimeout(this.timer);
    this.timer = null;
    this.current = null;
    if (this.el) {
      this.el.remove();
      this.el = null;
    }
  };

  detach(): void {
    this.hide();
    const root = this.grid.eRoot;
    root.removeEventListener('mouseover', this.onOver);
    root.removeEventListener('mouseleave', this.hide);
    root.removeEventListener('mousedown', this.hide);
  }
}

interface DetailEntry {
  el: HTMLElement;
  api: GridApi | null;
  destroy(): void;
}

/**
 * Master-detail: builds the content of a detail row (a nested grid, or a custom component)
 * and keeps it while its master row stays open, so scrolling away does not reset it.
 */
export class DetailService {
  private cache = new Map<string, DetailEntry>();

  constructor(private grid: Grid, private createChild: (host: HTMLElement, options: GridOptions) => GridApi) {}

  elementFor(detailNode: RowNode): HTMLElement {
    const g = this.grid;
    const o = g.options;
    const master = detailNode.parent!;
    const cached = this.cache.get(master.id);
    if (cached) return cached.el;

    const el = h('div', 'hz-detail' + (o.detailRowAutoHeight ? ' hz-detail-auto' : ''));
    let api: GridApi | null = null;
    let destroy = (): void => undefined;
    if (o.detailCellRenderer) {
      const comp = resolveComponent(g, o.detailCellRenderer, 'renderer');
      const extra = typeof o.detailCellRendererParams === 'function' ? o.detailCellRendererParams({ node: master, data: master.data, api: g, context: o.context }) : o.detailCellRendererParams;
      if (comp) {
        const handle = mountComponent(
          g,
          comp,
          { node: master, data: master.data, api: g, context: o.context, eParentOfValue: el, ...(extra || {}) },
          el
        );
        destroy = () => handle.destroy();
      }
    } else {
      const raw = o.detailCellRendererParams;
      const p = typeof raw === 'function' ? raw({ node: master, data: master.data, api: g, context: o.context }) : raw;
      const host = h('div', 'hz-detail-grid');
      el.appendChild(host);
      const childOptions: GridOptions = { ...(p?.detailGridOptions || {}) };
      if (o.detailRowAutoHeight) childOptions.domLayout = 'autoHeight';
      if (childOptions.theme === undefined) childOptions.theme = o.theme;
      if (childOptions.density === undefined) childOptions.density = o.density;
      if (childOptions.localeText === undefined) childOptions.localeText = o.localeText;
      if (childOptions.context === undefined) childOptions.context = o.context;
      if (childOptions.components === undefined) childOptions.components = o.components;
      childOptions.frameworkOverrides = g.fw ?? undefined;
      const hasOwnRows = Array.isArray(childOptions.rowData);
      const child = this.createChild(host, childOptions);
      api = child;
      if (p?.getDetailRowData) {
        p.getDetailRowData({
          node: master,
          data: master.data,
          successCallback: (rows: any[]) => {
            if (!child.isDestroyed()) child.setGridOption('rowData', rows || []);
          },
        });
      } else if (!hasOwnRows) {
        child.setGridOption('rowData', []);
      }
      destroy = () => child.destroy();
    }
    this.cache.set(master.id, { el, api, destroy });
    return el;
  }

  /** Drop the detail content of masters that are closed or gone. */
  prune(): void {
    if (!this.cache.size) return;
    const rm = this.grid.rowModel;
    for (const [id, entry] of this.cache) {
      const master = rm.byId.get(id);
      if (!master || !master.expanded || !master.master) {
        entry.destroy();
        entry.el.remove();
        this.cache.delete(id);
      }
    }
  }

  info(id: string): { id: string; api: GridApi } | undefined {
    const key = id.replace(/^detail[|_]/, '');
    const e = this.cache.get(key);
    return e && e.api ? { id: 'detail|' + key, api: e.api } : undefined;
  }

  forEach(cb: (info: { id: string; api: GridApi }, index: number) => void): void {
    let i = 0;
    for (const [id, e] of this.cache) if (e.api) cb({ id: 'detail|' + id, api: e.api }, i++);
  }

  destroyAll(): void {
    for (const e of this.cache.values()) e.destroy();
    this.cache.clear();
  }
}

export function tooltipValue(grid: Grid, node: RowNode, col: import('./columns').Column): string | null {
  const d = col.colDef;
  if (d.tooltipValueGetter) {
    const value = grid.getValue(col, node);
    const v = d.tooltipValueGetter({
      value,
      valueFormatted: grid.formatValue(col, node, value),
      node,
      data: node.data,
      colDef: d,
      column: col,
      api: grid,
      context: grid.options.context,
    });
    return v === null || v === undefined ? null : String(v);
  }
  if (d.tooltipField) {
    const v = getPath(node.data, d.tooltipField);
    return v === null || v === undefined ? null : String(v);
  }
  return null;
}
