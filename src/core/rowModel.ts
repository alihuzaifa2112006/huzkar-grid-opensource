import type { Grid } from './grid';
import type { Column } from './columns';
import type { AggFuncName, RowPinned, RowTransaction, RowTransactionResult } from './types';
import { clamp, dateToIso, defaultComparator } from './utils';

/** One row of the grid: a data row, a group, a totals row or a detail row. */
export class RowNode<TData = any> {
  id = '';
  data: TData | undefined = undefined;
  /** Position among the displayed rows, or null when the row is not displayed. */
  rowIndex: number | null = null;
  rowTop = 0;
  rowHeight = 0;
  level = 0;
  parent: RowNode<TData> | null = null;
  group = false;
  key: any = null;
  field: string | null = null;
  childrenAfterGroup: RowNode<TData>[] | null = null;
  childrenAfterSort: RowNode<TData>[] | null = null;
  allLeafChildren: RowNode<TData>[] | null = null;
  aggData: Record<string, any> | null = null;
  expanded = false;
  master = false;
  detail = false;
  detailNode: RowNode<TData> | null = null;
  footer = false;
  sibling: RowNode<TData> | null = null;
  rowPinned: RowPinned = null;
  selectable = true;
  selected = false;
  sourceRowIndex = -1;
  /** @internal */ _grid: Grid;
  /** @internal cached quick-filter text */ _qf: string | null = null;
  /** @internal measured height of auto-height content */ _autoH = 0;
  /** @internal tree-data node without a row of its own */ _filler = false;

  constructor(grid: Grid) {
    this._grid = grid;
  }

  get childrenAfterFilter(): RowNode<TData>[] | null {
    return this.childrenAfterGroup;
  }

  get allChildrenCount(): number | null {
    return this.allLeafChildren ? this.allLeafChildren.length : null;
  }

  /** true, false, or undefined when only some of a group's rows are selected. */
  isSelected(): boolean | undefined {
    return this._grid.selection.stateOf(this);
  }

  setSelected(selected: boolean, clearOthers = false): void {
    this._grid.selection.setNodes([this], selected, { clearOthers, source: 'api' });
  }

  isExpandable(): boolean {
    if (this.footer || this.detail) return false;
    return (this.group && !!this.childrenAfterGroup && this.childrenAfterGroup.length > 0) || this.master;
  }

  setExpanded(expanded: boolean): void {
    this._grid.setRowNodeExpanded(this, expanded);
  }

  /** Replace the row's data object. */
  setData(data: TData): void {
    this.data = data;
    this._qf = null;
    this._grid.onNodeDataChanged(this);
  }

  /** Alias of setData. */
  updateData(data: TData): void {
    this.setData(data);
  }

  /** Set one cell. Returns true if the value changed. */
  setDataValue(colKey: string | Column, value: any, source = 'api'): boolean {
    return this._grid.setCellValue(this, colKey, value, source);
  }

  isRowPinned(): boolean {
    return this.rowPinned !== null;
  }
}

export type RefreshStep = 'group' | 'filter' | 'aggregate' | 'sort' | 'map' | 'page';
const STEP_ORDER: RefreshStep[] = ['filter', 'aggregate', 'sort', 'map', 'page'];

const num = (v: any): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return isNaN(n) ? null : n;
};

export const AGG_FUNCS: Record<AggFuncName, (values: any[]) => any> = {
  sum(values) {
    let total = 0;
    let any = false;
    for (const v of values) {
      const n = num(v);
      if (n !== null) {
        total += n;
        any = true;
      }
    }
    return any ? total : null;
  },
  avg(values) {
    let total = 0;
    let count = 0;
    for (const v of values) {
      const n = num(v);
      if (n !== null) {
        total += n;
        count++;
      }
    }
    return count ? total / count : null;
  },
  min(values) {
    let out: any = null;
    for (const v of values) if (v !== null && v !== undefined && v !== '' && (out === null || defaultComparator(v, out) < 0)) out = v;
    return out;
  },
  max(values) {
    let out: any = null;
    for (const v of values) if (v !== null && v !== undefined && v !== '' && (out === null || defaultComparator(v, out) > 0)) out = v;
    return out;
  },
  count(values) {
    return values.length;
  },
  first(values) {
    return values.length ? values[0] : null;
  },
  last(values) {
    return values.length ? values[values.length - 1] : null;
  },
};

/**
 * Client-side row model. Turns rowData into the list of displayed rows:
 *   filter -> group / tree -> aggregate -> sort -> flatten -> paginate -> layout
 */
export class RowModel {
  root: RowNode;
  leafNodes: RowNode[] = [];
  byId = new Map<string, RowNode>();
  groupById = new Map<string, RowNode>();
  filteredLeaves: RowNode[] = [];
  /** Rows after flattening the open groups, before pagination. */
  flat: RowNode[] = [];
  /** Rows of the current page, including open detail rows. */
  displayed: RowNode[] = [];
  tops = new Float64Array(1);
  totalHeight = 0;
  page = 0;
  pageCount = 1;
  /** Number of rows that pagination counts. */
  rowCount = 0;
  grandTotal: RowNode | null = null;
  expandedState = new Map<string, boolean>();
  hasData = false;
  private nextId = 0;

  constructor(private grid: Grid) {
    this.root = new RowNode(grid);
    this.root.id = 'ROOT';
    this.root.level = -1;
    this.root.group = true;
  }

  // ------------------------------------------------------------ data

  setRowData(rows: any[] | null | undefined): void {
    const g = this.grid;
    const getId = g.options.getRowId;
    const list = rows ?? [];
    this.hasData = rows != null;
    const prev = getId ? this.byId : null;
    const byId = new Map<string, RowNode>();
    const nodes: RowNode[] = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      const data = list[i];
      const id = getId ? String(getId({ data, level: 0, api: g, context: g.options.context })) : String(i);
      let node = prev ? prev.get(id) : undefined;
      if (node) {
        if (node.data !== data) {
          node.data = data;
          node._qf = null;
        }
      } else {
        node = new RowNode(g);
        node.id = id;
        node.data = data;
      }
      node.sourceRowIndex = i;
      this.prepLeaf(node);
      byId.set(id, node);
      nodes[i] = node;
    }
    this.nextId = list.length;
    this.leafNodes = nodes;
    this.byId = byId;
  }

  prepLeaf(node: RowNode): void {
    const o = this.grid.options;
    node.master = !!o.masterDetail && (o.isRowMaster ? !!o.isRowMaster(node.data) : true);
    if (!node.master) node.expanded = false;
    node.selectable = this.grid.selection.isSelectable(node);
  }

  applyTransaction(tx: RowTransaction): RowTransactionResult {
    const g = this.grid;
    const getId = g.options.getRowId;
    const res: RowTransactionResult = { add: [], update: [], remove: [] };
    let byData: Map<any, RowNode> | null = null;
    const find = (data: any): RowNode | undefined => {
      if (getId) return this.byId.get(String(getId({ data, level: 0, api: g, context: g.options.context })));
      if (!byData) byData = new Map(this.leafNodes.map((n) => [n.data, n]));
      return byData.get(data);
    };
    if (tx.remove?.length) {
      const gone = new Set<RowNode>();
      for (const d of tx.remove) {
        const n = find(d);
        if (n) {
          gone.add(n);
          this.byId.delete(n.id);
          res.remove.push(n);
        }
      }
      this.leafNodes = this.leafNodes.filter((n) => !gone.has(n));
    }
    if (tx.update?.length) {
      for (const d of tx.update) {
        const n = find(d);
        if (!n) continue;
        n.data = d;
        n._qf = null;
        this.prepLeaf(n);
        res.update.push(n);
      }
    }
    if (tx.add?.length) {
      const nodes = tx.add.map((data) => {
        const node = new RowNode(g);
        node.id = getId ? String(getId({ data, level: 0, api: g, context: g.options.context })) : String(this.nextId++);
        node.data = data;
        this.prepLeaf(node);
        this.byId.set(node.id, node);
        return node;
      });
      if (tx.addIndex != null && tx.addIndex >= 0 && tx.addIndex < this.leafNodes.length) {
        this.leafNodes.splice(tx.addIndex, 0, ...nodes);
      } else {
        for (const n of nodes) this.leafNodes.push(n);
      }
      res.add = nodes;
    }
    this.leafNodes.forEach((n, i) => (n.sourceRowIndex = i));
    this.hasData = true;
    return res;
  }

  getNode(id: string): RowNode | undefined {
    return this.byId.get(id) ?? this.groupById.get(id);
  }

  // ------------------------------------------------------------ pipeline

  refresh(step: RefreshStep = 'filter'): void {
    const i = step === 'group' ? 0 : STEP_ORDER.indexOf(step);
    if (i <= 0) this.doFilterAndGroup();
    if (i <= 1) this.doAggregate();
    if (i <= 2) this.doSort();
    if (i <= 3) this.doFlatten();
    this.doPaginate();
  }

  /** After a cell edit: recompute the totals without sorting or filtering again. */
  reaggregate(): void {
    this.doAggregate();
    this.doFlatten();
    this.doPaginate();
  }

  private isOpenByDefault(node: RowNode): boolean {
    const o = this.grid.options;
    if (o.isGroupOpenByDefault) {
      return !!o.isGroupOpenByDefault({ rowNode: node, key: node.key, level: node.level, field: node.field });
    }
    const d = o.groupDefaultExpanded ?? 0;
    return d === -1 || node.level < d;
  }

  private doFilterAndGroup(): void {
    const g = this.grid;
    const o = g.options;
    const root = this.root;
    const pass = g.filters.buildPredicate();
    this.groupById = new Map();

    if (o.treeData && o.getDataPath) {
      this.buildTree(pass);
      return;
    }

    const leaves = pass ? this.leafNodes.filter(pass) : this.leafNodes;
    this.filteredLeaves = leaves;
    root.allLeafChildren = leaves;
    const groupCols = g.columns.getRowGroupColumns();

    if (!groupCols.length) {
      for (const n of leaves) {
        n.parent = root;
        n.level = 0;
        n.group = false;
        n.childrenAfterGroup = null;
      }
      root.childrenAfterGroup = leaves;
      return;
    }

    root.childrenAfterGroup = [];
    const maps = new Map<RowNode, Map<string, RowNode>>();
    const depth = groupCols.length;
    for (const leaf of leaves) {
      let parent = root;
      for (let i = 0; i < depth; i++) {
        const col = groupCols[i];
        const raw = g.getValue(col, leaf);
        const keyStr = raw === null || raw === undefined || raw === '' ? '' : raw instanceof Date ? dateToIso(raw) : String(raw);
        let m = maps.get(parent);
        if (!m) maps.set(parent, (m = new Map()));
        let grp = m.get(keyStr);
        if (!grp) {
          grp = new RowNode(g);
          grp.group = true;
          grp.key = raw ?? null;
          grp.field = col.colId;
          grp.level = i;
          grp.parent = parent;
          grp.id = `${parent === root ? 'group' : parent.id}|${col.colId}:${keyStr}`;
          grp.childrenAfterGroup = [];
          grp.allLeafChildren = [];
          grp.selectable = false;
          const saved = this.expandedState.get(grp.id);
          grp.expanded = saved !== undefined ? saved : this.isOpenByDefault(grp);
          m.set(keyStr, grp);
          this.groupById.set(grp.id, grp);
          parent.childrenAfterGroup!.push(grp);
        }
        grp.allLeafChildren!.push(leaf);
        parent = grp;
      }
      leaf.parent = parent;
      leaf.level = depth;
      leaf.group = false;
      leaf.childrenAfterGroup = null;
      parent.childrenAfterGroup!.push(leaf);
    }
  }

  private buildTree(pass: ((node: RowNode) => boolean) | null): void {
    const g = this.grid;
    const getPath = g.options.getDataPath!;
    const root = this.root;
    root.childrenAfterGroup = [];
    const maps = new Map<RowNode, Map<string, RowNode>>();
    for (const leaf of this.leafNodes) {
      leaf.childrenAfterGroup = [];
      leaf.group = false;
    }
    for (const leaf of this.leafNodes) {
      const path = getPath(leaf.data) || [];
      let parent = root;
      for (let i = 0; i < path.length; i++) {
        const key = String(path[i]);
        const last = i === path.length - 1;
        let m = maps.get(parent);
        if (!m) maps.set(parent, (m = new Map()));
        let n = m.get(key);
        if (!n) {
          if (last) n = leaf;
          else {
            n = new RowNode(g);
            n._filler = true;
            n.id = 'tree|' + path.slice(0, i + 1).join('|');
            n.childrenAfterGroup = [];
            n.selectable = false;
            this.groupById.set(n.id, n);
          }
          n.key = key;
          n.level = i;
          n.parent = parent;
          m.set(key, n);
          parent.childrenAfterGroup!.push(n);
        } else if (last && n !== leaf && n._filler) {
          // the real row arrives after a placeholder was made for its path
          leaf.childrenAfterGroup = n.childrenAfterGroup;
          for (const c of leaf.childrenAfterGroup!) c.parent = leaf;
          const kids = maps.get(n);
          if (kids) maps.set(leaf, kids);
          leaf.key = key;
          leaf.level = i;
          leaf.parent = parent;
          const arr = parent.childrenAfterGroup!;
          arr[arr.indexOf(n)] = leaf;
          m.set(key, leaf);
          this.groupById.delete(n.id);
          n = leaf;
        }
        parent = n;
      }
    }

    const filtered: RowNode[] = [];
    // A row is kept if it passes, if an ancestor passed, or if one of its descendants passes.
    const visit = (node: RowNode, ancestorPassed: boolean): boolean => {
      const self = !node._filler && (!pass || pass(node));
      const kept: RowNode[] = [];
      const leaves: RowNode[] = [];
      for (const c of node.childrenAfterGroup!) {
        if (visit(c, ancestorPassed || self)) {
          kept.push(c);
          if (c.childrenAfterGroup && c.childrenAfterGroup.length) for (const l of c.allLeafChildren!) leaves.push(l);
          else leaves.push(c);
        }
      }
      node.childrenAfterGroup = kept;
      node.allLeafChildren = leaves;
      node.group = kept.length > 0;
      if (node.group) {
        const saved = this.expandedState.get(node.id);
        node.expanded = saved !== undefined ? saved : this.isOpenByDefault(node);
      }
      const keep = self || ancestorPassed || kept.length > 0;
      if (keep && !node._filler) filtered.push(node);
      return keep;
    };
    const top: RowNode[] = [];
    const allLeaves: RowNode[] = [];
    for (const c of root.childrenAfterGroup) {
      if (visit(c, false)) {
        top.push(c);
        if (c.childrenAfterGroup && c.childrenAfterGroup.length) for (const l of c.allLeafChildren!) allLeaves.push(l);
        else allLeaves.push(c);
      }
    }
    root.childrenAfterGroup = top;
    root.allLeafChildren = allLeaves;
    this.filteredLeaves = filtered;
  }

  private doAggregate(): void {
    const g = this.grid;
    const valueCols = g.columns.getValueColumns();
    const visit = (node: RowNode): void => {
      const kids = node.childrenAfterGroup;
      if (!kids) return;
      for (const c of kids) if (c.childrenAfterGroup && c.childrenAfterGroup.length) visit(c);
      if (!node.group && node !== this.root) {
        node.aggData = null;
        return;
      }
      if (!valueCols.length) {
        node.aggData = null;
        return;
      }
      const agg: Record<string, any> = {};
      for (const col of valueCols) agg[col.colId] = this.aggregate(col, node);
      node.aggData = agg;
    };
    visit(this.root);
  }

  private aggregate(col: Column, node: RowNode): any {
    const g = this.grid;
    const leaves = node.allLeafChildren ?? [];
    const values: any[] = new Array(leaves.length);
    for (let i = 0; i < leaves.length; i++) values[i] = g.getLeafValue(col, leaves[i]);
    const fn = col.aggFunc;
    if (typeof fn === 'function') {
      return fn({ values, column: col, colDef: col.colDef, rowNode: node, api: g, context: g.options.context });
    }
    const impl = fn ? AGG_FUNCS[fn] : null;
    return impl ? impl(values) : null;
  }

  private doSort(): void {
    const g = this.grid;
    const sortCols = g.columns.getSortColumns();
    const sortArr = (nodes: RowNode[]): RowNode[] => {
      const n = nodes.length;
      if (!sortCols.length || n < 2) return nodes;
      const keys = sortCols.map((col) => {
        const out = new Array(n);
        for (let i = 0; i < n; i++) out[i] = g.getValue(col, nodes[i]);
        return out;
      });
      const idx = new Array(n);
      for (let i = 0; i < n; i++) idx[i] = i;
      idx.sort((a: number, b: number) => {
        for (let k = 0; k < sortCols.length; k++) {
          const col = sortCols[k];
          const desc = col.sort === 'desc';
          const cmp = col.colDef.comparator
            ? col.colDef.comparator(keys[k][a], keys[k][b], nodes[a], nodes[b], desc)
            : defaultComparator(keys[k][a], keys[k][b]);
          if (cmp) return desc ? -cmp : cmp;
        }
        return a - b;
      });
      const out = new Array(n);
      for (let i = 0; i < n; i++) out[i] = nodes[idx[i]];
      return out;
    };
    const visit = (node: RowNode): void => {
      if (!node.childrenAfterGroup) {
        node.childrenAfterSort = null;
        return;
      }
      node.childrenAfterSort = sortArr(node.childrenAfterGroup);
      for (const c of node.childrenAfterGroup) if (c.childrenAfterGroup) visit(c);
    };
    visit(this.root);
  }

  footerFor(group: RowNode): RowNode {
    const f = new RowNode(this.grid);
    f.footer = true;
    f.group = true;
    f.sibling = group;
    f.level = group === this.root ? 0 : group.level;
    f.id = 'footer|' + group.id;
    f.key = group.key;
    f.field = group.field;
    f.aggData = group.aggData;
    f.selectable = false;
    return f;
  }

  private doFlatten(): void {
    const o = this.grid.options;
    const out: RowNode[] = [];
    const totalRow = o.groupTotalRow ?? (o.groupIncludeFooter ? 'bottom' : undefined);
    const visit = (nodes: RowNode[]): void => {
      for (const n of nodes) {
        out.push(n);
        if (n.group && n.expanded && n.childrenAfterSort) {
          if (totalRow === 'top') out.push(this.footerFor(n));
          visit(n.childrenAfterSort);
          if (totalRow === 'bottom') out.push(this.footerFor(n));
        }
      }
    };
    const grand = o.grandTotalRow ?? (o.groupIncludeTotalFooter ? 'bottom' : undefined);
    this.grandTotal = null;
    if (grand === 'pinnedTop' || grand === 'pinnedBottom') {
      const f = this.footerFor(this.root);
      f.rowPinned = grand === 'pinnedTop' ? 'top' : 'bottom';
      this.grandTotal = f;
    }
    if (grand === 'top') out.push(this.footerFor(this.root));
    visit(this.root.childrenAfterSort ?? []);
    if (grand === 'bottom') out.push(this.footerFor(this.root));
    this.flat = out;
  }

  private doPaginate(): void {
    const g = this.grid;
    const o = g.options;
    for (const n of this.displayed) n.rowIndex = null;
    let rows = this.flat;
    this.rowCount = rows.length;
    if (o.pagination) {
      const size = g.pageSize();
      this.pageCount = Math.max(1, Math.ceil(rows.length / size));
      this.page = clamp(this.page, 0, this.pageCount - 1);
      rows = rows.slice(this.page * size, (this.page + 1) * size);
    } else {
      this.pageCount = 1;
      this.page = 0;
    }
    if (o.masterDetail) {
      const out: RowNode[] = [];
      for (const n of rows) {
        out.push(n);
        if (n.master && n.expanded && !n.footer) out.push(this.detailFor(n));
      }
      rows = out;
    }
    this.displayed = rows;
    this.layout();
  }

  private detailFor(master: RowNode): RowNode {
    if (!master.detailNode) {
      const d = new RowNode(this.grid);
      d.detail = true;
      d.parent = master;
      d.id = 'detail|' + master.id;
      d.selectable = false;
      master.detailNode = d;
    }
    master.detailNode.data = master.data;
    master.detailNode.level = master.level + 1;
    return master.detailNode;
  }

  /** Recompute the vertical position of every displayed row. */
  layout(): void {
    const g = this.grid;
    const rows = this.displayed;
    const n = rows.length;
    const tops = new Float64Array(n + 1);
    let y = 0;
    for (let i = 0; i < n; i++) {
      const node = rows[i];
      node.rowIndex = i;
      node.rowTop = y;
      tops[i] = y;
      const hgt = g.heightOf(node);
      node.rowHeight = hgt;
      y += hgt;
    }
    tops[n] = y;
    this.tops = tops;
    this.totalHeight = y;
  }

  /** Index of the row that covers the vertical offset `y`. */
  indexAt(y: number): number {
    const n = this.displayed.length;
    if (n === 0) return 0;
    const tops = this.tops;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tops[mid] <= y) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  // ------------------------------------------------------------ iteration

  forEachNode(cb: (node: RowNode, index: number) => void, includeFooters = false): void {
    let i = 0;
    if (!this.grid.options.treeData && !this.grid.columns.getRowGroupColumns().length) {
      for (const n of this.leafNodes) cb(n, i++);
      return;
    }
    // groups (built from the filtered rows) first, then every data row
    const seen = new Set<RowNode>();
    const visit = (nodes: RowNode[]): void => {
      for (const n of nodes) {
        if (n.footer && !includeFooters) continue;
        seen.add(n);
        cb(n, i++);
        if (n.childrenAfterGroup) visit(n.childrenAfterGroup);
      }
    };
    visit(this.root.childrenAfterGroup ?? []);
    for (const n of this.leafNodes) if (!seen.has(n)) cb(n, i++);
  }

  forEachAfterFilterAndSort(cb: (node: RowNode, index: number) => void): void {
    let i = 0;
    const visit = (nodes: RowNode[]): void => {
      for (const n of nodes) {
        cb(n, i++);
        if (n.childrenAfterSort) visit(n.childrenAfterSort);
      }
    };
    visit(this.root.childrenAfterSort ?? []);
  }

  setAllExpanded(expanded: boolean): void {
    const visit = (nodes: RowNode[]): void => {
      for (const n of nodes) {
        if (n.group && !n.footer) {
          n.expanded = expanded;
          this.expandedState.set(n.id, expanded);
        }
        if (n.childrenAfterGroup) visit(n.childrenAfterGroup);
      }
    };
    visit(this.root.childrenAfterGroup ?? []);
  }
}
