import { createGrid, type ColDef } from 'huzkar-grid';
import { makeEmployees, money, shortDate, type Employee } from '../data';
import { button, expose, searchBox, type Demo } from './shared';

function stars(params: { value: number }): HTMLElement {
  const el = document.createElement('span');
  el.className = 'stars';
  const n = Math.max(0, Math.min(5, Number(params.value) || 0));
  el.textContent = '★'.repeat(n) + '☆'.repeat(5 - n);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', `${n} out of 5`);
  return el;
}

const columns: ColDef<Employee>[] = [
  { field: 'id', headerName: 'ID', width: 90, type: 'numericColumn', filter: 'number' },
  { field: 'name', width: 190, pinned: 'left', filter: 'text' },
  { field: 'country', width: 180, filter: 'set' },
  { field: 'department', width: 150, filter: 'set' },
  { field: 'role', width: 170, filter: 'set' },
  {
    field: 'salary',
    width: 130,
    type: 'numericColumn',
    filter: 'number',
    valueFormatter: (p) => money(p.value),
    cellClassRules: { 'demo-strong': (p) => p.value >= 110000 },
  },
  { field: 'bonus', width: 120, type: 'numericColumn', filter: 'number', valueFormatter: (p) => money(p.value) },
  { field: 'age', width: 90, type: 'numericColumn', filter: 'number' },
  { field: 'startDate', headerName: 'Start date', width: 140, filter: 'date', valueFormatter: (p) => shortDate(p.value) },
  { field: 'rating', width: 120, filter: 'number', cellRenderer: stars },
  { field: 'active', width: 100, cellDataType: 'boolean', filter: 'set' },
  { field: 'email', width: 280, filter: 'text', tooltipField: 'email' },
];

export const overview: Demo = {
  id: 'overview',
  label: 'Overview',
  title: '100,000 rows, everything switched on',
  summary:
    'Sort by clicking a header (Shift-click for more than one), filter from the funnel or the row under the header, drag headers to reorder, drag their edges to resize. Drag over cells to select a range and copy it with Ctrl+C. Right-click for the menu.',
  mount(host, toolbar, theme) {
    const api = createGrid<Employee>(host, {
      theme,
      columnDefs: columns,
      defaultColDef: { floatingFilter: true },
      rowData: makeEmployees(100000),
      getRowId: (p) => String(p.data.id),
      rowSelection: { mode: 'multiRow' },
      cellSelection: true,
      statusBar: true,
    });
    expose(api);
    toolbar.append(
      searchBox('Search all columns', (v) => api.setGridOption('quickFilterText', v)),
      button('Export Excel', () => void api.exportDataAsExcel({ fileName: 'employees' }), true),
      button('Export CSV', () => api.exportDataAsCsv({ fileName: 'employees' })),
      button('Columns', () => api.showColumnChooser()),
      button('Clear filters', () => api.setFilterModel(null)),
      button('Autosize all columns', () => api.autoSizeAllColumns())
    );
    return {
      destroy: () => api.destroy(),
      setTheme: (t) => api.setGridOption('theme', t),
    };
  },
};
