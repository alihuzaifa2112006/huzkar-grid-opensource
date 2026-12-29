import { useCallback, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HuzkarGridReact, type CellRendererParams, type ColDef, type HuzkarGridReactRef } from 'huzkar-grid/react';
import { makeEmployees, money, type Employee } from '../data';
import type { Demo, DemoTheme } from './shared';

function StatusChip({ value }: CellRendererParams<Employee, boolean>) {
  return <span className={value ? 'chip chip-delivered' : 'chip chip-cancelled'}>{value ? 'Active' : 'Inactive'}</span>;
}

function RaiseButton({ data, onRaise }: CellRendererParams<Employee> & { onRaise: (id: number) => void }) {
  if (!data) return null;
  return (
    <button type="button" className="btn btn-small" onClick={() => onRaise(data.id)}>
      Raise 5%
    </button>
  );
}

function App({ theme }: { theme: DemoTheme }) {
  const gridRef = useRef<HuzkarGridReactRef<Employee>>(null);
  const [rows, setRows] = useState(() => makeEmployees(2000, 9));
  const [quick, setQuick] = useState('');
  const [raises, setRaises] = useState(0);

  // rows are replaced, never mutated: getRowId lets the grid keep each row's place and selection
  const onRaise = useCallback((id: number) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, salary: Math.round(r.salary * 1.05) } : r)));
    setRaises((n) => n + 1);
  }, []);

  const columns = useMemo<ColDef<Employee>[]>(
    () => [
      { field: 'name', width: 200, filter: 'text' },
      { field: 'department', width: 160, filter: 'set' },
      { field: 'role', width: 170, filter: 'set' },
      { field: 'salary', width: 140, type: 'numericColumn', filter: 'number', valueFormatter: (p) => money(p.value) },
      { field: 'active', headerName: 'Status', width: 130, filter: 'set', cellRenderer: StatusChip },
      { headerName: 'Action', width: 130, sortable: false, cellRenderer: RaiseButton, cellRendererParams: { onRaise } },
      { field: 'email', flex: 1, minWidth: 240 },
    ],
    [onRaise]
  );

  return (
    <div className="react-demo">
      <div className="toolbar">
        <label className="search">
          <span className="visually-hidden">Search all columns</span>
          <input type="search" placeholder="Search all columns" value={quick} onChange={(e) => setQuick(e.target.value)} />
        </label>
        <button type="button" className="btn btn-primary" onClick={() => void gridRef.current?.api?.exportDataAsExcel({ fileName: 'team' })}>
          Export Excel
        </button>
        <span className="toolbar-note" aria-live="polite">
          Raises given: {raises}
        </span>
      </div>
      <div className="grid-wrap">
        <HuzkarGridReact<Employee>
          ref={gridRef}
          theme={theme}
          rowData={rows}
          columnDefs={columns}
          quickFilterText={quick}
          getRowId={(p) => String(p.data.id)}
          rowSelection={{ mode: 'multiRow' }}
          pagination
          paginationPageSize={50}
        />
      </div>
    </div>
  );
}

export const reactDemo: Demo = {
  id: 'react',
  label: 'React',
  title: 'The same grid as a React component',
  summary:
    'Grid options are props, and cells can be React components: the status chip and the button here are. The button changes React state, and the grid updates the one row that changed.',
  mount(host, _toolbar, theme) {
    const root = createRoot(host);
    root.render(<App theme={theme} />);
    return {
      destroy: () => root.unmount(),
      setTheme: (t) => root.render(<App theme={t} />),
    };
  },
};
