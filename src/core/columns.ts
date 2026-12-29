import type { AggFunc, ApplyColumnStateParams, ColDef, ColGroupDef, ColumnState, PinnedSide, SortDirection } from './types';
import type { Grid } from './grid';
import { clamp, humanize, sameArray, toArray } from './utils';

export interface ColumnGroup {
  groupId: string;
  def: ColGroupDef;
}

export const SELECTION_COL_ID = 'hz-selection';
export const GROUP_COL_ID = 'hz-auto-group';

export function normPinned(v: any): PinnedSide {
  return v === true || v === 'left' ? 'left' : v === 'right' ? 'right' : null;
}

const isGroupDef = (d: any): d is ColGroupDef => Array.isArray(d?.children);

/** A column of the grid, with its current state (width, pinned, sort...). */
export class Column {
  colId: string;
  colDef: ColDef;
  userDef: ColDef;
  width = 200;
  minWidth = 40;
  maxWidth = Number.MAX_SAFE_INTEGER;
  flex: number | null = null;
  pinned: PinnedSide = null;
  visible = true;
  sort: SortDirection = null;
  sortIndex: number | null = null;
  rowGroup = false;
  rowGroupIndex: number | null = null;
  aggFunc: AggFunc | null = null;
  /** Offset inside its section (left pinned, centre or right pinned). */
  left = 0;
  /** Position among the displayed columns. */
  displayIndex = 0;
  /** Set for the columns the grid adds itself. */
  auto: 'group' | 'selection' | null = null;
  parents: ColumnGroup[] = [];
  rightAligned = false;

  constructor(colId: string, colDef: ColDef, userDef: ColDef) {
    this.colId = colId;
    this.colDef = colDef;
    this.userDef = userDef;
  }

  getColId(): string {
    return this.colId;
  }
  getId(): string {
    return this.colId;
  }
  getColDef(): ColDef {
    return this.colDef;
  }
  getUserProvidedColDef(): ColDef {
    return this.userDef;
  }
  getActualWidth(): number {
    return this.width;
  }
  getMinWidth(): number {
    return this.minWidth;
  }
  getMaxWidth(): number {
    return this.maxWidth;
  }
  getFlex(): number | null {
    return this.flex;
  }
  getLeft(): number {
    return this.left;
  }
  isVisible(): boolean {
    return this.visible;
  }
  getPinned(): PinnedSide {
    return this.pinned;
  }
  isPinned(): boolean {
    return this.pinned !== null;
  }
  isPinnedLeft(): boolean {
    return this.pinned === 'left';
  }
  isPinnedRight(): boolean {
    return this.pinned === 'right';
  }
  getSort(): SortDirection {
    return this.sort;
  }
  getSortIndex(): number | null {
    return this.sortIndex;
  }
  isRowGroupActive(): boolean {
    return this.rowGroup;
  }
  getAggFunc(): AggFunc | null {
    return this.aggFunc;
  }
}

export class ColumnModel {
  /** The user's columns, in their current order. */
  all: Column[] = [];
  left: Column[] = [];
  center: Column[] = [];
  right: Column[] = [];
  displayed: Column[] = [];
  leftWidth = 0;
  centerWidth = 0;
  rightWidth = 0;
  totalWidth = 0;
  headerDepth = 0;
  hasAutoHeight = false;
  hasColSpan = false;
  defs: (ColDef | ColGroupDef)[] = [];
  private defOrder: string[] = [];
  private byId = new Map<string, Column>();
  private selectionCol: Column | null = null;
  private groupCol: Column | null = null;

  constructor(private grid: Grid) {}

  // ------------------------------------------------------------ definitions

  setColumnDefs(defs: (ColDef | ColGroupDef)[] | null | undefined): void {
    const o = this.grid.options;
    this.defs = defs ?? [];
    const prevById = this.byId;
    const next: Column[] = [];
    const used = new Set<string>();
    let anon = 0;
    let groupSeq = 0;
    let depth = 0;

    const walk = (list: (ColDef | ColGroupDef)[], parents: ColumnGroup[]): void => {
      for (const d of list) {
        if (!d) continue;
        if (isGroupDef(d)) {
          walk(d.children, [...parents, { groupId: d.groupId ?? `group_${groupSeq++}`, def: d }]);
          continue;
        }
        const merged = this.mergeDef(d);
        let colId = merged.colId ?? merged.field ?? `col_${anon++}`;
        while (used.has(colId)) colId += '_1';
        used.add(colId);
        let col = prevById.get(colId);
        if (col) this.updateFromDef(col, merged, d);
        else {
          col = new Column(colId, merged, d);
          this.initState(col);
        }
        col.parents = parents;
        col.rightAligned = isRightAligned(merged);
        depth = Math.max(depth, parents.length);
        next.push(col);
      }
    };
    walk(this.defs, []);

    const defOrder = next.map((c) => c.colId);
    let ordered = next;
    if (this.all.length && (o.maintainColumnOrder || sameArray(defOrder, this.defOrder))) {
      const nextSet = new Set(next);
      ordered = this.all.filter((c) => nextSet.has(c));
      next.forEach((c, i) => {
        if (ordered.indexOf(c) >= 0) return;
        let at = 0;
        for (let j = i - 1; j >= 0; j--) {
          const k = ordered.indexOf(next[j]);
          if (k >= 0) {
            at = k + 1;
            break;
          }
        }
        ordered.splice(at, 0, c);
      });
    }
    this.all = ordered;
    this.defOrder = defOrder;
    this.byId = new Map(next.map((c) => [c.colId, c]));
    this.headerDepth = depth;
    this.groupCol = null; // rebuilt from autoGroupColumnDef on demand
    this.refresh();
  }

  private mergeDef(d: ColDef): ColDef {
    const o = this.grid.options;
    let merged: ColDef = { ...(o.defaultColDef || {}) };
    for (const t of toArray(d.type ?? o.defaultColDef?.type)) {
      const typeDef = o.columnTypes?.[t];
      if (typeDef) merged = { ...merged, ...typeDef };
    }
    return { ...merged, ...d };
  }

  private initState(col: Column): void {
    const d = col.colDef;
    col.minWidth = d.minWidth ?? 40;
    col.maxWidth = d.maxWidth ?? Number.MAX_SAFE_INTEGER;
    col.width = clamp(d.width ?? d.initialWidth ?? 200, col.minWidth, col.maxWidth);
    col.flex = d.flex ?? d.initialFlex ?? null;
    col.pinned = normPinned(d.pinned ?? d.initialPinned);
    col.visible = !(d.hide ?? d.initialHide ?? false);
    col.sort = d.sort ?? d.initialSort ?? null;
    col.sortIndex = d.sortIndex ?? d.initialSortIndex ?? null;
    col.rowGroup = !!(d.rowGroup ?? d.initialRowGroup) || d.rowGroupIndex != null;
    col.rowGroupIndex = d.rowGroupIndex ?? null;
    col.aggFunc = d.aggFunc ?? d.initialAggFunc ?? null;
  }

  /**
   * A column that already exists keeps what the user did to it (width, order, sort...).
   * A stateful attribute is applied again only when its value in the definition really changed.
   */
  private updateFromDef(col: Column, merged: ColDef, userDef: ColDef): void {
    const old = col.colDef;
    col.minWidth = merged.minWidth ?? 40;
    col.maxWidth = merged.maxWidth ?? Number.MAX_SAFE_INTEGER;
    // An attribute that is no longer in the definition goes back to its default (except the width, which stays).
    if (merged.width !== old.width && merged.width !== undefined) col.width = merged.width;
    if (merged.flex !== old.flex) col.flex = merged.flex ?? null;
    if (merged.hide !== old.hide) col.visible = !merged.hide;
    if (merged.pinned !== old.pinned) col.pinned = normPinned(merged.pinned);
    if (merged.sort !== old.sort) col.sort = merged.sort ?? null;
    if (merged.sortIndex !== old.sortIndex) col.sortIndex = merged.sortIndex ?? null;
    if (merged.rowGroup !== old.rowGroup || merged.rowGroupIndex !== old.rowGroupIndex) {
      col.rowGroup = !!merged.rowGroup || merged.rowGroupIndex != null;
      col.rowGroupIndex = merged.rowGroupIndex ?? null;
    }
    if (merged.aggFunc !== old.aggFunc) col.aggFunc = merged.aggFunc ?? null;
    col.width = clamp(col.width, col.minWidth, col.maxWidth);
    col.colDef = merged;
    col.userDef = userDef;
  }

  // ------------------------------------------------------------ lookup

  get(key: string | Column | null | undefined): Column | null {
    if (key == null) return null;
    if (typeof key !== 'string') return key;
    const col = this.byId.get(key);
    if (col) return col;
    if (key === SELECTION_COL_ID) return this.selectionCol;
    if (key === GROUP_COL_ID || key === 'ag-Grid-AutoColumn') return this.groupCol;
    return this.all.find((c) => c.colDef.field === key) ?? null;
  }

  private ensureSelectionCol(): Column {
    if (!this.selectionCol) {
      const def: ColDef = {
        colId: SELECTION_COL_ID,
        headerName: '',
        width: 44,
        minWidth: 44,
        maxWidth: 44,
        resizable: false,
        sortable: false,
        suppressMovable: true,
        suppressHeaderMenuButton: true,
        suppressSizeToFit: true,
        suppressAutoSize: true,
        filter: false,
        editable: false,
      };
      const col = new Column(SELECTION_COL_ID, def, def);
      col.auto = 'selection';
      this.initState(col);
      this.selectionCol = col;
    }
    return this.selectionCol;
  }

  private ensureGroupCol(): Column {
    const o = this.grid.options;
    const def: ColDef = {
      headerName: this.grid.t('group', 'Group'),
      width: 240,
      minWidth: 120,
      sortable: true,
      resizable: true,
      cellRenderer: 'hzGroupCellRenderer',
      ...(o.autoGroupColumnDef || {}),
      colId: GROUP_COL_ID,
    };
    if (!this.groupCol) {
      const col = new Column(GROUP_COL_ID, def, def);
      col.auto = 'group';
      this.initState(col);
      this.groupCol = col;
    } else {
      this.groupCol.colDef = def;
    }
    return this.groupCol;
  }

  /** Auto columns that are currently shown, followed by all user columns. */
  allWithAuto(): Column[] {
    const autos = this.displayed.filter((c) => c.auto);
    return [...autos, ...this.all];
  }

  getRowGroupColumns(): Column[] {
    return this.all
      .filter((c) => c.rowGroup)
      .map((c, i) => ({ c, i }))
      .sort((a, b) => (a.c.rowGroupIndex ?? 1e9) - (b.c.rowGroupIndex ?? 1e9) || a.i - b.i)
      .map((x) => x.c);
  }

  getValueColumns(): Column[] {
    return this.all.filter((c) => c.aggFunc != null);
  }

  getSortColumns(): Column[] {
    return this.allWithAuto()
      .filter((c) => c.sort)
      .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0));
  }

  getHeaderName(col: Column): string {
    const g = this.grid;
    const d = col.colDef;
    let name =
      (d.headerValueGetter ? d.headerValueGetter({ colDef: d, column: col, api: g, context: g.options.context }) : undefined) ??
      d.headerName ??
      (d.field ? humanize(d.field) : '');
    if (typeof col.aggFunc === 'string' && !g.options.suppressAggFuncInHeader && this.all.some((c) => c.rowGroup)) {
      name = `${col.aggFunc}(${name})`;
    }
    return name;
  }

  // ------------------------------------------------------------ layout

  /** Recompute which columns are displayed and where. */
  refresh(): void {
    const g = this.grid;
    const o = g.options;
    const autos: Column[] = [];
    if (g.selection.cfg.autoColumn) autos.push(this.ensureSelectionCol());
    const grouping = !!o.treeData || this.all.some((c) => c.rowGroup);
    if (grouping && o.groupDisplayType !== 'groupRows') autos.push(this.ensureGroupCol());

    const visible = this.all.filter((c) => c.visible);
    const anyLeft = visible.some((c) => c.pinned === 'left');
    for (const a of autos) {
      const explicit = a.auto === 'group' ? normPinned(o.autoGroupColumnDef?.pinned) : null;
      a.pinned = explicit ?? (anyLeft ? 'left' : null);
    }
    const lockLeft = visible.filter((c) => c.colDef.lockPosition === true || c.colDef.lockPosition === 'left');
    const lockRight = visible.filter((c) => c.colDef.lockPosition === 'right');
    const free = visible.filter((c) => !c.colDef.lockPosition);
    const list = [...autos, ...lockLeft, ...free, ...lockRight];

    this.left = list.filter((c) => c.pinned === 'left');
    this.center = list.filter((c) => c.pinned === null);
    this.right = list.filter((c) => c.pinned === 'right');
    this.displayed = [...this.left, ...this.center, ...this.right];
    this.displayed.forEach((c, i) => (c.displayIndex = i));
    this.hasAutoHeight = this.displayed.some((c) => c.colDef.autoHeight);
    this.hasColSpan = this.displayed.some((c) => typeof c.colDef.colSpan === 'function');
    this.layout();
  }

  /** Recompute widths (flex) and offsets. */
  layout(): void {
    this.applyFlex();
    let x = 0;
    for (const c of this.left) {
      c.left = x;
      x += c.width;
    }
    this.leftWidth = x;
    x = 0;
    for (const c of this.center) {
      c.left = x;
      x += c.width;
    }
    this.centerWidth = x;
    x = 0;
    for (const c of this.right) {
      c.left = x;
      x += c.width;
    }
    this.rightWidth = x;
    this.totalWidth = this.leftWidth + this.centerWidth + this.rightWidth;
  }

  private applyFlex(): void {
    const vw = this.grid.viewportWidth;
    let pending = this.displayed.filter((c) => c.flex != null && c.flex > 0);
    if (!pending.length || vw <= 0) return;
    let space = vw;
    for (const c of this.displayed) if (!(c.flex != null && c.flex > 0)) space -= c.width;

    // Columns that hit their min/max take that width; the rest share what is left.
    for (let guard = 0; guard < 1000 && pending.length; guard++) {
      const total = pending.reduce((s, c) => s + c.flex!, 0);
      const hit = pending.find((c) => {
        const w = (space * c.flex!) / total;
        return w < c.minWidth || w > c.maxWidth;
      });
      if (!hit) break;
      const w = (space * hit.flex!) / total;
      hit.width = w < hit.minWidth ? hit.minWidth : hit.maxWidth;
      space -= hit.width;
      pending = pending.filter((c) => c !== hit);
    }
    if (!pending.length) return;
    const total = pending.reduce((s, c) => s + c.flex!, 0);
    let used = 0;
    pending.forEach((c, i) => {
      const w = i === pending.length - 1 ? Math.floor(space - used) : Math.floor((space * c.flex!) / total);
      c.width = Math.max(c.minWidth, w);
      used += c.width;
    });
  }

  // ------------------------------------------------------------ state changes

  setSort(col: Column, dir: SortDirection, multi: boolean): void {
    const cols = this.allWithAuto();
    if (!multi) {
      for (const c of cols) {
        if (c !== col) {
          c.sort = null;
          c.sortIndex = null;
        }
      }
    }
    col.sort = dir;
    if (!dir) col.sortIndex = null;
    else if (col.sortIndex == null) col.sortIndex = Math.max(-1, ...cols.map((c) => c.sortIndex ?? -1)) + 1;
    cols
      .filter((c) => c.sort)
      .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
      .forEach((c, i) => (c.sortIndex = i));
  }

  setWidth(col: Column, width: number): void {
    col.width = clamp(Math.round(width), col.minWidth, col.maxWidth);
    col.flex = null;
  }

  /** Move `col` so it sits before (or after) `target` in the column order. */
  moveRelative(col: Column, target: Column, before: boolean): void {
    if (col === target || col.auto) return;
    const list = this.all.filter((c) => c !== col);
    let idx = target.auto ? 0 : list.indexOf(target);
    if (idx < 0) return;
    if (!before && !target.auto) idx += 1;
    list.splice(idx, 0, col);
    this.all = list;
  }

  moveToIndex(cols: Column[], toIndex: number): void {
    const moving = cols.filter((c) => !c.auto);
    const rest = this.all.filter((c) => moving.indexOf(c) < 0);
    rest.splice(clamp(toIndex, 0, rest.length), 0, ...moving);
    this.all = rest;
  }

  getColumnState(): ColumnState[] {
    return this.allWithAuto()
      .filter((c) => c.auto !== 'selection')
      .map((c) => ({
        colId: c.colId,
        width: c.width,
        hide: !c.visible,
        pinned: c.pinned,
        sort: c.sort,
        sortIndex: c.sortIndex,
        flex: c.flex,
        rowGroup: c.rowGroup,
        rowGroupIndex: c.rowGroup ? c.rowGroupIndex : null,
        aggFunc: c.aggFunc,
      }));
  }

  applyColumnState(params: ApplyColumnStateParams): boolean {
    const state = params.state ?? [];
    const byId = new Map(state.map((s) => [s.colId, s]));
    let ok = true;
    for (const s of state) if (!this.get(s.colId)) ok = false;

    const apply = (c: Column, s: Partial<ColumnState> | undefined): void => {
      if (!s) return;
      if (s.width !== undefined && s.width !== null) c.width = clamp(s.width, c.minWidth, c.maxWidth);
      if (s.flex !== undefined) c.flex = s.flex;
      if (s.hide !== undefined && !c.auto) c.visible = !s.hide;
      if (s.pinned !== undefined && !c.auto) c.pinned = normPinned(s.pinned);
      if (s.sort !== undefined) c.sort = s.sort ?? null;
      if (s.sortIndex !== undefined) c.sortIndex = s.sortIndex;
      if (!c.auto) {
        if (s.rowGroup !== undefined) c.rowGroup = !!s.rowGroup;
        if (s.rowGroupIndex !== undefined) {
          c.rowGroupIndex = s.rowGroupIndex;
          if (s.rowGroupIndex != null) c.rowGroup = true;
        }
        if (s.aggFunc !== undefined) c.aggFunc = s.aggFunc;
      }
    };
    // The group column may not exist yet when its state is restored.
    if (byId.has(GROUP_COL_ID)) this.ensureGroupCol();
    for (const c of [...this.all, this.groupCol].filter(Boolean) as Column[]) {
      apply(c, byId.get(c.colId) ?? params.defaultState);
    }
    if (params.applyOrder && state.length) {
      const pos = new Map(state.map((s, i) => [s.colId, i]));
      this.all = this.all
        .map((c, i) => ({ c, i }))
        .sort((a, b) => (pos.get(a.c.colId) ?? 1e9 + a.i) - (pos.get(b.c.colId) ?? 1e9 + b.i))
        .map((x) => x.c);
    }
    // keep sort indexes compact
    this.allWithAutoAll()
      .filter((c) => c.sort)
      .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
      .forEach((c, i) => (c.sortIndex = i));
    this.refresh();
    return ok;
  }

  private allWithAutoAll(): Column[] {
    return [...(this.groupCol ? [this.groupCol] : []), ...this.all];
  }

  resetColumnState(): void {
    for (const c of this.all) this.initState(c);
    if (this.groupCol) this.initState(this.groupCol);
    const pos = new Map(this.defOrder.map((id, i) => [id, i]));
    this.all = this.all.slice().sort((a, b) => (pos.get(a.colId) ?? 0) - (pos.get(b.colId) ?? 0));
    this.refresh();
  }

  /** Centre columns that intersect the horizontal window [from, to]. */
  centerRange(from: number, to: number): [number, number] {
    const cols = this.center;
    if (!cols.length) return [0, -1];
    let lo = 0;
    let hi = cols.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cols[mid].left + cols[mid].width <= from) lo = mid + 1;
      else hi = mid;
    }
    const first = lo;
    let last = first;
    while (last + 1 < cols.length && cols[last + 1].left < to) last++;
    return [first, last];
  }
}

export function isRightAligned(d: ColDef): boolean {
  const types = toArray(d.type);
  return types.indexOf('numericColumn') >= 0 || types.indexOf('rightAligned') >= 0 || d.cellDataType === 'number';
}
