import type { Grid } from './grid';
import type { Column } from './columns';
import type { RowNode } from './rowModel';
import type { MenuItemDef } from './types';
import { buildFilterPanel } from './filterUi';
import { ICONS } from './icons';
import { h } from './utils';

type Item = MenuItemDef | 'separator';

export class MenuService {
  constructor(private grid: Grid) {}

  /** Turn names of built-in items and custom definitions into menu items. */
  private resolve(items: (string | MenuItemDef)[], col: Column | null): Item[] {
    const out: Item[] = [];
    for (const it of items) {
      if (typeof it !== 'string') {
        const def = { ...it };
        if (def.subMenu) def.subMenu = this.resolve(def.subMenu, col) as any;
        out.push(def);
        continue;
      }
      const built = this.builtIn(it, col);
      if (built) out.push(built);
    }
    return out;
  }

  private builtIn(name: string, col: Column | null): Item | null {
    const g = this.grid;
    const t = (key: string, def: string): string => g.t(key, def);
    const nothingToCopy = !g.nav.focus && g.ranges.isEmpty() && g.selection.count() === 0;
    switch (name) {
      case 'separator':
        return 'separator';
      case 'copy':
        return {
          name: t('copy', 'Copy'),
          shortcut: t('copyShortcut', 'Ctrl+C'),
          icon: ICONS.copy,
          disabled: nothingToCopy,
          action: () => g.clipboard.copy(false),
        };
      case 'copyWithHeaders':
        return { name: t('copyWithHeaders', 'Copy with headers'), icon: ICONS.copy, disabled: nothingToCopy, action: () => g.clipboard.copy(true) };
      case 'export':
        return { name: t('export', 'Export'), icon: ICONS.download, subMenu: this.resolve(['csvExport', 'excelExport'], col) as any };
      case 'csvExport':
        return { name: t('csvExport', 'CSV (.csv)'), action: () => g.exportDataAsCsv() };
      case 'excelExport':
        return { name: t('excelExport', 'Excel (.xlsx)'), action: () => void g.exportDataAsExcel() };
      case 'expandAll':
        return { name: t('expandAll', 'Expand all'), icon: ICONS.expand, action: () => g.expandAll() };
      case 'contractAll':
      case 'collapseAll':
        return { name: t('collapseAll', 'Collapse all'), icon: ICONS.collapse, action: () => g.collapseAll() };
      case 'autoSizeAll':
        return { name: t('autoSizeAll', 'Autosize all columns'), action: () => g.autoSizeAllColumns() };
      case 'resetColumns':
        return { name: t('resetColumns', 'Reset columns'), icon: ICONS.reset, action: () => g.resetColumnState() };
      case 'columnChooser':
        return { name: t('chooseColumns', 'Choose columns'), icon: ICONS.columns, action: () => this.showColumnChooser() };
    }
    if (!col) return null;
    switch (name) {
      case 'sortAscending':
        return { name: t('sortAscending', 'Sort ascending'), icon: ICONS.asc, checked: col.sort === 'asc', action: () => g.setColumnSort(col, 'asc') };
      case 'sortDescending':
        return { name: t('sortDescending', 'Sort descending'), icon: ICONS.desc, checked: col.sort === 'desc', action: () => g.setColumnSort(col, 'desc') };
      case 'sortUnSort':
        return { name: t('sortUnSort', 'Clear sort'), disabled: !col.sort, action: () => g.setColumnSort(col, null) };
      case 'pinSubMenu':
        return {
          name: t('pinColumn', 'Pin column'),
          icon: ICONS.pin,
          disabled: !!col.colDef.lockPinned,
          subMenu: this.resolve(['pinLeft', 'pinRight', 'clearPinned'], col) as any,
        };
      case 'pinLeft':
        return { name: t('pinLeft', 'Pin left'), checked: col.pinned === 'left', action: () => g.setColumnsPinned([col], 'left') };
      case 'pinRight':
        return { name: t('pinRight', 'Pin right'), checked: col.pinned === 'right', action: () => g.setColumnsPinned([col], 'right') };
      case 'clearPinned':
        return { name: t('noPin', 'No pin'), checked: col.pinned === null, action: () => g.setColumnsPinned([col], null) };
      case 'autoSizeThis':
        return { name: t('autoSizeThis', 'Autosize this column'), icon: ICONS.autosize, action: () => g.autoSizeColumns([col]) };
      case 'rowGroup':
        return {
          name: `${t('groupBy', 'Group by')} ${g.columns.getHeaderName(col)}`,
          icon: ICONS.group,
          action: () => g.setRowGroupColumns([...g.columns.getRowGroupColumns(), col]),
        };
      case 'rowUnGroup':
        return {
          name: `${t('ungroupBy', 'Un-group by')} ${g.columns.getHeaderName(col)}`,
          icon: ICONS.group,
          action: () => g.setRowGroupColumns(g.columns.getRowGroupColumns().filter((c) => c !== col)),
        };
      case 'hideColumn':
        return { name: t('hideColumn', 'Hide column'), disabled: !!col.colDef.lockVisible, action: () => g.setColumnsVisible([col], false) };
      case 'columnFilter':
        return { name: t('filter', 'Filter'), icon: ICONS.filter, action: () => g.showColumnFilter(col) };
    }
    return null;
  }

  showContextMenu(e: MouseEvent, node: RowNode | null, col: Column | null): void {
    const g = this.grid;
    const o = g.options;
    if (o.suppressContextMenu) return;
    if (o.allowContextMenuWithControlKey && (e.ctrlKey || e.metaKey)) return;
    const defaults = ['copy', 'copyWithHeaders', 'separator', 'export'];
    if (o.treeData || g.columns.getRowGroupColumns().length || o.masterDetail) defaults.push('separator', 'expandAll', 'collapseAll');
    const items = o.getContextMenuItems
      ? o.getContextMenuItems({
          node,
          column: col,
          value: node && col ? g.getValue(col, node) : null,
          defaultItems: defaults,
          api: g,
          context: o.context,
        })
      : defaults;
    const defs = this.resolve(items || [], col);
    if (!defs.length) return;
    e.preventDefault();
    g.popups.showMenu(defs, { x: e.clientX, y: e.clientY });
  }

  showColumnMenu(col: Column, anchor: Element | null): void {
    const g = this.grid;
    const o = g.options;
    if (anchor && g.popups.wasJustClosed(anchor)) return;
    const d = col.colDef;
    const defaults: string[] = [];
    if (g.isSortable(col)) defaults.push('sortAscending', 'sortDescending', 'sortUnSort', 'separator');
    // the filter is also reachable from here, so it can be opened without a mouse
    if (g.filters.kind(col)) defaults.push('columnFilter', 'separator');
    if (!col.auto) {
      defaults.push('pinSubMenu', 'separator');
      defaults.push('autoSizeThis', 'autoSizeAll', 'separator');
      if (d.enableRowGroup) defaults.push(col.rowGroup ? 'rowUnGroup' : 'rowGroup', 'separator');
      defaults.push('hideColumn', 'columnChooser', 'resetColumns');
    } else {
      defaults.push('autoSizeThis', 'autoSizeAll', 'separator', 'columnChooser', 'resetColumns');
    }
    const items = o.getMainMenuItems ? o.getMainMenuItems({ column: col, defaultItems: defaults, api: g, context: o.context }) : defaults;
    const defs = this.resolve(items || [], col);
    if (!defs.length) return;
    g.popups.showMenu(defs, { anchor });
  }

  showFilter(col: Column, anchor: Element | null): void {
    const g = this.grid;
    if (!g.filters.kind(col)) return;
    if (anchor && g.popups.wasJustClosed(anchor)) return;
    let close = (): void => undefined;
    const panel = buildFilterPanel(g, col, () => close());
    const handle = g.popups.show(panel, {
      anchor: anchor ?? g.header.cellElement(col) ?? g.eRoot,
      label: `${g.t('filter', 'Filter')}: ${g.columns.getHeaderName(col)}`,
    });
    close = () => handle.close();
  }

  /** A panel to show and hide columns. */
  showColumnChooser(anchor?: Element | null): void {
    const g = this.grid;
    const panel = h('div', 'hz-chooser');
    panel.appendChild(h('div', 'hz-filter-title', g.t('chooseColumns', 'Choose columns')));
    const search = h('input', 'hz-input');
    search.type = 'search';
    search.placeholder = g.t('searchColumns', 'Search columns...');
    search.setAttribute('aria-label', g.t('searchColumns', 'Search columns...'));
    const list = h('div', 'hz-chooser-list');
    const render = (): void => {
      const q = search.value.trim().toLowerCase();
      list.textContent = '';
      for (const col of g.columns.all) {
        const name = g.columns.getHeaderName(col) || col.colId;
        if (q && name.toLowerCase().indexOf(q) < 0) continue;
        const label = h('label', 'hz-set-item hz-chooser-item');
        const box = h('input');
        box.type = 'checkbox';
        box.checked = col.visible;
        box.disabled = !!col.colDef.lockVisible;
        box.addEventListener('change', () => g.setColumnsVisible([col], box.checked));
        label.append(box, h('span', null, name));
        list.appendChild(label);
      }
    };
    search.addEventListener('input', render);
    render();
    const actions = h('div', 'hz-filter-actions');
    const reset = h('button', 'hz-btn', g.t('resetColumns', 'Reset columns'));
    reset.type = 'button';
    reset.addEventListener('click', () => {
      g.resetColumnState();
      render();
    });
    let close = (): void => undefined;
    const done = h('button', 'hz-btn hz-btn-primary', g.t('done', 'Done'));
    done.type = 'button';
    done.addEventListener('click', () => close());
    actions.append(reset, done);
    panel.append(search, list, actions);
    const r = g.eRoot.getBoundingClientRect();
    const handle = g.popups.show(panel, anchor ? { anchor } : { x: r.right - 280, y: r.top + 44, label: g.t('chooseColumns', 'Choose columns') });
    close = () => handle.close();
    setTimeout(() => search.focus(), 0);
  }
}
