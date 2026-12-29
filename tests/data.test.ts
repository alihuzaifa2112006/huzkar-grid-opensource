import { afterEach, describe, expect, it } from 'vitest';
import type { ColDef } from 'huzkar-grid';
import { cleanup, make, people, shown, type Person } from './helpers';

afterEach(cleanup);

const cols: ColDef<Person>[] = [
  { field: 'id' },
  { field: 'name', filter: 'text' },
  { field: 'country', filter: 'set' },
  { field: 'dept' },
  { field: 'salary', filter: 'number' },
  { field: 'joined', filter: 'date' },
  { field: 'active' },
];

describe('sorting', () => {
  it('sorts ascending and descending, blanks first when ascending', () => {
    const api = make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id) });
    api.applyColumnState({ state: [{ colId: 'salary', sort: 'asc' }] });
    expect(shown(api)).toEqual(['4', '1', '3', '2', '6', '5']);
    api.applyColumnState({ state: [{ colId: 'salary', sort: 'desc' }] });
    expect(shown(api)).toEqual(['5', '6', '2', '3', '1', '4']);
  });

  it('sorts by several columns in sortIndex order', () => {
    const api = make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id) });
    api.applyColumnState({
      state: [
        { colId: 'country', sort: 'asc', sortIndex: 0 },
        { colId: 'salary', sort: 'desc', sortIndex: 1 },
      ],
    });
    expect(shown(api)).toEqual(['5', '2', '4', '6', '3', '1']);
  });

  it('ignores case and sorts numbers inside text naturally', () => {
    const api = make<{ v: string }>({
      columnDefs: [{ field: 'v', sort: 'asc' }],
      rowData: [{ v: 'item 10' }, { v: 'Item 2' }, { v: 'apple' }, { v: 'Banana' }],
    });
    const values = [0, 1, 2, 3].map((i) => api.getDisplayedRowAtIndex(i)!.data!.v);
    expect(values).toEqual(['apple', 'Banana', 'Item 2', 'item 10']);
  });

  it('uses a custom comparator', () => {
    const api = make({
      columnDefs: [{ field: 'name', sort: 'asc', comparator: (a: string, b: string) => a.length - b.length }, { field: 'id' }],
      rowData: people(),
      getRowId: (p) => String(p.data.id),
    });
    expect(shown(api)[0]).toBe('4'); // "Chen Li" is the shortest name
  });

  it('returns to the original order when the sort is cleared', () => {
    const api = make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id) });
    api.applyColumnState({ state: [{ colId: 'name', sort: 'desc' }] });
    api.applyColumnState({ defaultState: { sort: null } });
    expect(shown(api)).toEqual(['1', '2', '3', '4', '5', '6']);
  });
});

describe('filtering', () => {
  const start = () => make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id) });

  it('text filter: contains, case-insensitive', () => {
    const api = start();
    api.setFilterModel({ name: { filterType: 'text', type: 'contains', filter: 'AZ' } });
    expect(shown(api)).toEqual(['3', '6']);
    expect(api.isAnyFilterPresent()).toBe(true);
  });

  it('text filter: two conditions joined with OR', () => {
    const api = start();
    api.setFilterModel({
      name: {
        filterType: 'text',
        operator: 'OR',
        conditions: [
          { type: 'startsWith', filter: 'ali' },
          { type: 'endsWith', filter: 'weber' },
        ],
      },
    });
    expect(shown(api)).toEqual(['1', '5']);
  });

  it('number filter: range, and blank', () => {
    const api = start();
    api.setFilterModel({ salary: { filterType: 'number', type: 'inRange', filter: 700, filterTo: 1100 } });
    expect(shown(api)).toEqual(['2', '3', '6']);
    api.setFilterModel({ salary: { filterType: 'number', type: 'blank' } });
    expect(shown(api)).toEqual(['4']);
  });

  it('date filter works on yyyy-mm-dd strings', () => {
    const api = start();
    api.setFilterModel({ joined: { filterType: 'date', type: 'equals', dateFrom: '2020-01-15' } });
    expect(shown(api)).toEqual(['1', '6']);
    api.setFilterModel({ joined: { filterType: 'date', type: 'greaterThan', dateFrom: '2021-01-01' } });
    expect(shown(api)).toEqual(['3', '4']);
    api.setFilterModel({ joined: { filterType: 'date', type: 'inRange', dateFrom: '2019-01-01', dateTo: '2020-01-15' } });
    expect(shown(api)).toEqual(['1', '2', '6']);
  });

  it('date filter can use a custom comparator', () => {
    const api = make<{ id: number; d: string }>({
      columnDefs: [
        {
          field: 'd',
          filter: 'date',
          filterParams: {
            // dates stored as dd.mm.yyyy
            comparator: (filterDate: Date, cell: string) => {
              const [d, m, y] = cell.split('.').map(Number);
              return new Date(y, m - 1, d).getTime() - filterDate.getTime();
            },
          },
        },
      ],
      rowData: [
        { id: 1, d: '05.03.2024' },
        { id: 2, d: '17.11.2023' },
      ],
      getRowId: (p) => String(p.data.id),
    });
    api.setFilterModel({ d: { filterType: 'date', type: 'lessThan', dateFrom: '2024-01-01' } });
    expect(shown(api)).toEqual(['2']);
  });

  it('set filter keeps the chosen values', () => {
    const api = start();
    api.setFilterModel({ country: { filterType: 'set', values: ['Germany', 'Japan'] } });
    expect(shown(api)).toEqual(['2', '4', '5']);
  });

  it('combines column filters, the quick filter and an external filter', () => {
    let onlyActive = false;
    const api = make({
      columnDefs: cols,
      rowData: people(),
      getRowId: (p) => String(p.data.id),
      isExternalFilterPresent: () => onlyActive,
      doesExternalFilterPass: (node) => !!node.data?.active,
    });
    api.setFilterModel({ country: { filterType: 'set', values: ['Pakistan'] } });
    api.setGridOption('quickFilterText', 'engineering');
    expect(shown(api)).toEqual(['6']);
    api.setGridOption('quickFilterText', '');
    onlyActive = true;
    api.onFilterChanged();
    expect(shown(api)).toEqual(['1', '3', '6']);
    api.setFilterModel(null);
    expect(shown(api)).toEqual(['1', '3', '4', '6']);
  });

  it('the quick filter needs every word to match somewhere in the row', () => {
    const api = start();
    api.setGridOption('quickFilterText', 'pakistan sales');
    expect(shown(api)).toEqual(['1']);
  });
});

describe('grouping and aggregation', () => {
  const groupCols: ColDef<Person>[] = [
    { field: 'country', rowGroup: true, hide: true },
    { field: 'name' },
    { field: 'salary', aggFunc: 'sum' },
    { field: 'id', aggFunc: 'count' },
  ];

  it('builds groups with totals, closed by default', () => {
    const api = make({ columnDefs: groupCols, rowData: people() });
    expect(api.getDisplayedRowCount()).toBe(3);
    const pk = api.getDisplayedRowAtIndex(0)!;
    expect(pk.group).toBe(true);
    expect(pk.key).toBe('Pakistan');
    expect(pk.aggData).toEqual({ salary: 2300, id: 3 });
    expect(pk.allLeafChildren!.length).toBe(3);
  });

  it('opens and closes groups', () => {
    const api = make({ columnDefs: groupCols, rowData: people() });
    api.getDisplayedRowAtIndex(0)!.setExpanded(true);
    expect(api.getDisplayedRowCount()).toBe(6);
    expect(api.getDisplayedRowAtIndex(1)!.data!.name).toBe('Ali Khan');
    api.collapseAll();
    expect(api.getDisplayedRowCount()).toBe(3);
    api.expandAll();
    expect(api.getDisplayedRowCount()).toBe(9);
  });

  it('adds group totals and a grand total', () => {
    const api = make({
      columnDefs: groupCols,
      rowData: people(),
      groupDefaultExpanded: -1,
      groupTotalRow: 'bottom',
      grandTotalRow: 'bottom',
    });
    // 3 groups + 6 rows + 3 group totals + 1 grand total
    expect(api.getDisplayedRowCount()).toBe(13);
    const last = api.getDisplayedRowAtIndex(12)!;
    expect(last.footer).toBe(true);
    expect(last.aggData!.salary).toBe(4400);
  });

  it('pins the grand total when asked', () => {
    const api = make({ columnDefs: groupCols, rowData: people(), grandTotalRow: 'pinnedBottom' });
    expect(api.getPinnedBottomRowCount()).toBe(1);
    expect(api.getPinnedBottomRow(0)!.aggData!.salary).toBe(4400);
  });

  it('aggregates only the filtered rows', () => {
    const api = make({ columnDefs: groupCols, rowData: people() });
    api.setGridOption('quickFilterText', 'omar');
    expect(api.getDisplayedRowCount()).toBe(1);
    expect(api.getDisplayedRowAtIndex(0)!.aggData!.salary).toBe(1100);
  });

  it('supports avg, min, max and a custom function', () => {
    const api = make({
      columnDefs: [
        { field: 'dept', rowGroup: true },
        { field: 'salary', aggFunc: 'avg' },
        { colId: 'top', valueGetter: (p) => p.data?.salary, aggFunc: 'max' },
        { colId: 'low', valueGetter: (p) => p.data?.salary, aggFunc: 'min' },
        { colId: 'names', valueGetter: (p) => p.data?.name, aggFunc: (p) => p.values.length },
      ],
      rowData: people(),
    });
    const sales = api.getDisplayedRowAtIndex(0)!;
    expect(sales.key).toBe('Sales');
    expect(sales.aggData).toEqual({ salary: 700, top: 900, low: 500, names: 2 });
  });

  it('regroups through the api', () => {
    const api = make({ columnDefs: groupCols, rowData: people() });
    api.setRowGroupColumns(['name']);
    expect(api.getDisplayedRowCount()).toBe(6);
    api.setRowGroupColumns([]);
    expect(api.getDisplayedRowAtIndex(0)!.group).toBe(false);
  });

  it('recomputes totals after a cell edit', () => {
    const api = make({ columnDefs: groupCols, rowData: people(), getRowId: (p) => String(p.data.id) });
    api.getRowNode('1')!.setDataValue('salary', 1500);
    expect(api.getDisplayedRowAtIndex(0)!.aggData!.salary).toBe(3300);
  });
});

describe('tree data', () => {
  const rows = [
    { path: ['A'], size: 1 },
    { path: ['A', 'B'], size: 2 },
    { path: ['A', 'B', 'C'], size: 4 },
    { path: ['A', 'D'], size: 8 },
    { path: ['X', 'Y'], size: 16 }, // "X" has no row of its own
  ];
  const options = {
    columnDefs: [{ field: 'size', aggFunc: 'sum' as const }],
    rowData: rows,
    treeData: true,
    getDataPath: (d: { path: string[] }) => d.path,
  };

  it('builds the hierarchy, with placeholders for missing parents', () => {
    const api = make<any>({ ...options, groupDefaultExpanded: -1 });
    const keys = [0, 1, 2, 3, 4, 5].map((i) => `${api.getDisplayedRowAtIndex(i)!.level}:${api.getDisplayedRowAtIndex(i)!.key}`);
    expect(keys).toEqual(['0:A', '1:B', '2:C', '1:D', '0:X', '1:Y']);
    expect(api.getDisplayedRowAtIndex(4)!.data).toBeUndefined();
  });

  it('sums the leaves into each parent', () => {
    const api = make<any>({ ...options, groupDefaultExpanded: -1 });
    expect(api.getDisplayedRowAtIndex(0)!.aggData!.size).toBe(12);
    expect(api.getDisplayedRowAtIndex(1)!.aggData!.size).toBe(4);
  });

  it('keeps the parents of rows that match a filter', () => {
    const api = make<any>({
      ...options,
      columnDefs: [{ field: 'size', filter: 'number' }],
      groupDefaultExpanded: -1,
    });
    api.setFilterModel({ size: { filterType: 'number', type: 'equals', filter: 4 } });
    const keys = [0, 1, 2].map((i) => api.getDisplayedRowAtIndex(i)!.key);
    expect(api.getDisplayedRowCount()).toBe(3);
    expect(keys).toEqual(['A', 'B', 'C']);
  });
});

describe('pagination', () => {
  it('pages through the rows', () => {
    const api = make({ columnDefs: cols, rowData: people(), pagination: true, paginationPageSize: 4, getRowId: (p) => String(p.data.id) });
    expect(api.paginationGetTotalPages()).toBe(2);
    expect(shown(api)).toEqual(['1', '2', '3', '4']);
    api.paginationGoToNextPage();
    expect(shown(api)).toEqual(['5', '6']);
    expect(api.paginationGetCurrentPage()).toBe(1);
    api.paginationGoToNextPage(); // already on the last page
    expect(api.paginationGetCurrentPage()).toBe(1);
    api.setGridOption('paginationPageSize', 5);
    expect(api.paginationGetTotalPages()).toBe(2);
    expect(api.paginationGetRowCount()).toBe(6);
  });
});

describe('transactions and row data', () => {
  it('adds, updates and removes rows', () => {
    const api = make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id) });
    const res = api.applyTransaction({
      add: [{ id: 7, name: 'New', country: 'Spain', dept: 'Sales', salary: 1, joined: '2024-01-01', active: true }],
      update: [{ id: 2, name: 'Emma Changed', country: 'Germany', dept: 'Sales', salary: 950, joined: '2019-06-01', active: false }],
      remove: [{ id: 1 } as Person],
    });
    expect(res.add.length).toBe(1);
    expect(res.update.length).toBe(1);
    expect(res.remove.length).toBe(1);
    expect(shown(api)).toEqual(['2', '3', '4', '5', '6', '7']);
    expect(api.getRowNode('2')!.data!.name).toBe('Emma Changed');
  });

  it('keeps selection when rows are replaced and getRowId is set', () => {
    const api = make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id), rowSelection: { mode: 'multiRow' } });
    api.getRowNode('3')!.setSelected(true);
    api.setGridOption('rowData', people().filter((p) => p.id !== 1));
    expect(api.getSelectedRows().map((r) => r.id)).toEqual([3]);
    api.setGridOption('rowData', people().filter((p) => p.id !== 3));
    expect(api.getSelectedRows()).toEqual([]);
  });

  it('reads nested fields and value getters', () => {
    const api = make<any>({
      columnDefs: [
        { field: 'address.city' },
        { colId: 'full', valueGetter: (p: any) => `${p.data.first} ${p.getValue('address.city')}` },
      ],
      rowData: [{ first: 'Ali', address: { city: 'Lahore' } }],
    });
    const node = api.getDisplayedRowAtIndex(0)!;
    expect(api.getCellValue({ rowNode: node, colKey: 'address.city' })).toBe('Lahore');
    expect(api.getCellValue({ rowNode: node, colKey: 'full' })).toBe('Ali Lahore');
  });
});
