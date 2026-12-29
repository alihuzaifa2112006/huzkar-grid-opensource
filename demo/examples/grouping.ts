import { createGrid, type ColDef } from 'huzkar-grid';
import { makeEmployees, makeOrders, makeOrg, money, money2, shortDate, type Employee, type Order, type OrgNode } from '../data';
import { button, expose, searchBox, type Demo } from './shared';

const groupColumns: ColDef<Employee>[] = [
  { field: 'country', rowGroup: true, hide: true, enableRowGroup: true },
  { field: 'department', rowGroup: true, hide: true, enableRowGroup: true },
  { field: 'name', width: 200 },
  { field: 'role', width: 170, enableRowGroup: true },
  { field: 'salary', width: 150, type: 'numericColumn', aggFunc: 'sum', valueFormatter: (p) => money(p.value) },
  { field: 'bonus', width: 140, type: 'numericColumn', aggFunc: 'sum', valueFormatter: (p) => money(p.value) },
  {
    field: 'age',
    width: 130,
    type: 'numericColumn',
    aggFunc: 'avg',
    valueFormatter: (p) => (p.value === null || p.value === undefined ? '' : Number(p.value).toFixed(p.node?.group ? 1 : 0)),
  },
  { field: 'rating', width: 130, type: 'numericColumn', aggFunc: 'max' },
];

export const grouping: Demo = {
  id: 'grouping',
  label: 'Grouping',
  title: 'Group rows and total them',
  summary:
    '5,000 people grouped by country, then department. Each group shows the sum of salary and bonus, the average age and the best rating; the last row is the total of everything. Use a column menu to group by another column.',
  mount(host, toolbar, theme) {
    const api = createGrid<Employee>(host, {
      theme,
      columnDefs: groupColumns,
      autoGroupColumnDef: { headerName: 'Country / Department', minWidth: 300, sort: 'asc' },
      rowData: makeEmployees(5000, 5),
      groupDefaultExpanded: 1,
      grandTotalRow: 'pinnedBottom',
      statusBar: true,
    });
    expose(api);
    toolbar.append(
      button('Export Excel', () => void api.exportDataAsExcel({ fileName: 'salaries-by-country' }), true),
      button('Expand all', () => api.expandAll()),
      button('Collapse all', () => api.collapseAll()),
      button('Group by role', () => api.setRowGroupColumns(['role'])),
      button('Country, then department', () => api.setRowGroupColumns(['country', 'department']))
    );
    return {
      destroy: () => api.destroy(),
      setTheme: (t) => api.setGridOption('theme', t),
    };
  },
};

const treeColumns: ColDef<OrgNode>[] = [
  { field: 'title', width: 200 },
  { field: 'headcount', width: 140, type: 'numericColumn', aggFunc: 'sum' },
  { field: 'budget', width: 170, type: 'numericColumn', aggFunc: 'sum', valueFormatter: (p) => money(p.value) },
];

export const tree: Demo = {
  id: 'tree',
  label: 'Tree data',
  title: 'Rows that have children',
  summary:
    'Each row says where it sits with a path such as Company → Department → Team → Person. Head count and budget roll up to every level. Filtering keeps the parents of the rows that match.',
  mount(host, toolbar, theme) {
    const api = createGrid<OrgNode>(host, {
      theme,
      columnDefs: treeColumns,
      autoGroupColumnDef: { headerName: 'Organisation', minWidth: 340, flex: 1 },
      rowData: makeOrg(),
      treeData: true,
      getDataPath: (d) => d.path,
      groupDefaultExpanded: 2,
    });
    expose(api);
    toolbar.append(
      searchBox('Search the organisation', (v) => api.setGridOption('quickFilterText', v)),
      button('Expand all', () => api.expandAll()),
      button('Collapse all', () => api.collapseAll())
    );
    return {
      destroy: () => api.destroy(),
      setTheme: (t) => api.setGridOption('theme', t),
    };
  },
};

function statusChip(params: { value: string }): HTMLElement {
  const el = document.createElement('span');
  el.className = `chip chip-${String(params.value).toLowerCase()}`;
  el.textContent = params.value;
  return el;
}

const orderColumns: ColDef<Order>[] = [
  { field: 'orderId', headerName: 'Order', width: 150, cellRenderer: 'hzGroupCellRenderer' },
  { field: 'customer', width: 220, filter: 'set' },
  { field: 'country', width: 180, filter: 'set' },
  { field: 'date', width: 130, filter: 'date', valueFormatter: (p) => shortDate(p.value) },
  { field: 'status', width: 130, filter: 'set', cellRenderer: statusChip },
  { headerName: 'Lines', width: 90, type: 'numericColumn', valueGetter: (p) => p.data?.items.length },
  { field: 'total', width: 150, type: 'numericColumn', valueFormatter: (p) => money2(p.value) },
];

export const masterDetail: Demo = {
  id: 'master-detail',
  label: 'Master-detail',
  title: 'Open a row to see its lines',
  summary:
    'Each order opens to a second grid with its line items. The detail row grows to fit that grid, and stays as you left it while you scroll.',
  mount(host, toolbar, theme) {
    const api = createGrid<Order>(host, {
      theme,
      columnDefs: orderColumns,
      rowData: makeOrders(400),
      getRowId: (p) => p.data.orderId,
      masterDetail: true,
      detailRowAutoHeight: true,
      detailCellRendererParams: {
        detailGridOptions: {
          columnDefs: [
            { field: 'sku', headerName: 'SKU', width: 130 },
            { field: 'product', flex: 1, minWidth: 200 },
            { field: 'qty', headerName: 'Quantity', width: 120, type: 'numericColumn' },
            { field: 'price', width: 120, type: 'numericColumn', valueFormatter: (p: any) => money2(p.value) },
            {
              headerName: 'Amount',
              width: 140,
              type: 'numericColumn',
              valueGetter: (p: any) => (p.data ? p.data.qty * p.data.price : null),
              valueFormatter: (p: any) => money2(p.value),
            },
          ],
        },
        getDetailRowData: (p) => p.successCallback(p.data.items),
      },
      pagination: true,
      paginationPageSize: 20,
    });
    expose(api);
    toolbar.append(
      button('Open first 3', () => {
        for (let i = 0; i < 3; i++) {
          const node = api.getRowNode(`PO-${24000 + i}`);
          node?.setExpanded(true);
        }
      }),
      button('Collapse all', () => api.collapseAll())
    );
    return {
      destroy: () => api.destroy(),
      setTheme: (t) => api.setGridOption('theme', t),
    };
  },
};
