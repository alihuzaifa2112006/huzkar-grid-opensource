import { createGrid, type ColDef } from 'huzkar-grid';
import { DEPARTMENTS, makeEmployees, money, shortDate, type Employee } from '../data';
import { button, expose, note, type Demo } from './shared';

const ROLES = ['Analyst', 'Specialist', 'Senior Specialist', 'Team Lead', 'Manager', 'Director'];

const columns: ColDef<Employee>[] = [
  { field: 'id', headerName: 'ID', width: 80, type: 'numericColumn', editable: false },
  { field: 'name', width: 190 },
  { field: 'department', width: 160, cellEditor: 'hzSelectCellEditor', cellEditorParams: { values: DEPARTMENTS } },
  { field: 'role', width: 170, cellEditor: 'hzSelectCellEditor', cellEditorParams: { values: ROLES } },
  {
    field: 'salary',
    width: 130,
    cellDataType: 'number',
    valueFormatter: (p) => money(p.value),
    // refuse negative salaries
    valueSetter: (p) => {
      if (p.newValue !== null && p.newValue < 0) return false;
      p.data.salary = p.newValue ?? 0;
      return true;
    },
  },
  { field: 'startDate', headerName: 'Start date', width: 150, cellDataType: 'dateString', valueFormatter: (p) => shortDate(p.value) },
  { field: 'active', width: 100, cellDataType: 'boolean' },
  { field: 'notes', flex: 1, minWidth: 220, cellEditor: 'hzLargeTextCellEditor' },
];

export const editing: Demo = {
  id: 'editing',
  label: 'Editing',
  title: 'Edit cells like a spreadsheet',
  summary:
    'Double-click a cell or just start typing. Enter saves, Escape cancels, Tab moves to the next cell. Paste a block from Excel with Ctrl+V, clear cells with Delete, undo with Ctrl+Z.',
  mount(host, toolbar, theme) {
    const status = note('No changes yet');
    let nextId = 301;
    const api = createGrid<Employee>(host, {
      theme,
      columnDefs: columns,
      defaultColDef: { editable: true },
      rowData: makeEmployees(300, 3),
      getRowId: (p) => String(p.data.id),
      rowSelection: { mode: 'multiRow' },
      cellSelection: true,
      undoRedoCellEditing: true,
      stopEditingWhenCellsLoseFocus: true,
      onCellValueChanged: (e) => {
        status.textContent = `${e.colDef.headerName ?? e.colDef.field} of row ${e.data?.id}: ${e.oldValue ?? '(empty)'} → ${e.newValue ?? '(empty)'}`;
      },
    });
    expose(api);
    toolbar.append(
      button(
        'Add row',
        () => {
          const row: Employee = {
            id: nextId++,
            name: 'New person',
            email: '',
            country: 'Pakistan',
            department: 'Engineering',
            role: 'Analyst',
            salary: 40000,
            bonus: 0,
            age: 30,
            startDate: '2026-01-01',
            active: true,
            rating: 3,
            notes: '',
          };
          api.applyTransaction({ add: [row], addIndex: 0 });
          api.ensureIndexVisible(0);
          api.startEditingCell({ rowIndex: 0, colKey: 'name' });
        },
        true
      ),
      button('Delete selected', () => {
        const rows = api.getSelectedRows();
        if (rows.length) api.applyTransaction({ remove: rows });
        status.textContent = rows.length ? `${rows.length} row(s) deleted` : 'Tick the rows to delete first';
      }),
      button('Undo', () => api.undoCellEditing()),
      button('Redo', () => api.redoCellEditing()),
      status
    );
    return {
      destroy: () => api.destroy(),
      setTheme: (t) => api.setGridOption('theme', t),
    };
  },
};
