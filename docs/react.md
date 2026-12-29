# Huzkar Grid in React

```bash
npm install huzkar-grid
```

React 18 or newer.

```tsx
import { useMemo, useRef, useState } from 'react';
import { HuzkarGridReact, type ColDef, type HuzkarGridReactRef } from 'huzkar-grid/react';

interface Person {
  id: number;
  name: string;
  country: string;
  salary: number;
}

export function People({ people }: { people: Person[] }) {
  const grid = useRef<HuzkarGridReactRef<Person>>(null);
  const [search, setSearch] = useState('');

  const columns = useMemo<ColDef<Person>[]>(
    () => [
      { field: 'name', filter: 'text' },
      { field: 'country', filter: 'set' },
      { field: 'salary', type: 'numericColumn', filter: 'number' },
    ],
    []
  );

  return (
    <>
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" />
      <button onClick={() => grid.current?.api?.exportDataAsExcel({ fileName: 'people' })}>Export</button>
      <div style={{ height: 500 }}>
        <HuzkarGridReact<Person>
          ref={grid}
          rowData={people}
          columnDefs={columns}
          quickFilterText={search}
          getRowId={(p) => String(p.data.id)}
          rowSelection={{ mode: 'multiRow' }}
          pagination
        />
      </div>
    </>
  );
}
```

Everything from `huzkar-grid` is also exported from `huzkar-grid/react`, so one import is enough.

## Props

Every [grid option](api.md#grid-options) is a prop, and every event is an `on…` prop.
When a prop changes, the grid updates that option; it is not created again.

| Extra prop | Meaning |
|---|---|
| `className` | Class of the element around the grid |
| `style` (or `containerStyle`) | Its style. By default it is `width: 100%; height: 100%` |

The grid fills its parent, so the parent needs a height. With `domLayout="autoHeight"` the
grid takes the height of its rows.

## The API

```tsx
const grid = useRef<HuzkarGridReactRef>(null);

<HuzkarGridReact ref={grid} onGridReady={(e) => e.api.sizeColumnsToFit()} />;

grid.current?.api?.getSelectedRows();
```

`ref.current.api` is the same [API](api.md#grid-api) that `createGrid` returns. It is `null`
before the grid is mounted and after it is unmounted.

## React components in cells

A `cellRenderer` can be a React component. It receives the renderer params as props:

```tsx
import type { CellRendererParams } from 'huzkar-grid/react';

function StatusChip({ value }: CellRendererParams<Person, boolean>) {
  return <span className={value ? 'chip on' : 'chip off'}>{value ? 'Active' : 'Inactive'}</span>;
}

function Actions({ data, onEdit }: CellRendererParams<Person> & { onEdit: (p: Person) => void }) {
  if (!data) return null; // group and totals rows have no data
  return <button onClick={() => onEdit(data)}>Edit</button>;
}

const columns: ColDef<Person>[] = [
  { field: 'active', cellRenderer: StatusChip },
  { headerName: '', cellRenderer: Actions, cellRendererParams: { onEdit }, sortable: false, width: 100 },
];
```

These components are rendered inside your React tree (through portals), so context, themes,
routers and stores work inside cells exactly as they do elsewhere.

In the React wrapper every function given as `cellRenderer` is treated as a React component.
A function that returns a DOM element belongs in a class renderer instead (see the
[guide](guide.md#cell-renderers)).

The same works for:

- `detailCellRenderer`: your own content under a master row;
- `fullWidthCellRenderer`;
- `noRowsOverlayComponent` and `loadingOverlayComponent`;
- `cellEditor`.

### React cell editors

An editor component gets `value` and `onValueChange`. Call `onValueChange` with the new value
as the user edits; the grid saves it when editing stops. `stopEditing()` ends the edit.

```tsx
import type { CellEditorParams } from 'huzkar-grid/react';

function StarsEditor({ value, onValueChange, stopEditing }: CellEditorParams) {
  return (
    <span>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={n <= value}
          onClick={() => {
            onValueChange?.(n);
            stopEditing();
          }}
        >
          {n <= value ? '★' : '☆'}
        </button>
      ))}
    </span>
  );
}

{ field: 'rating', editable: true, cellEditor: StarsEditor, cellEditorPopup: true }
```

## Data from state

Pass rows from state and replace them when they change. With `getRowId` the grid keeps each
row's place, selection and open groups, and redraws only what changed:

```tsx
const [rows, setRows] = useState<Person[]>(initial);

const raise = (id: number) =>
  setRows((prev) => prev.map((r) => (r.id === id ? { ...r, salary: r.salary * 1.05 } : r)));

<HuzkarGridReact rowData={rows} getRowId={(p) => String(p.data.id)} columnDefs={columns} />;
```

## Tips

- **Memoise `columnDefs`** (`useMemo`) and callbacks (`useCallback`). The grid keeps the user's
  widths, order and sort when it receives equal definitions again, but it still has to compare
  them and redraw.
- An inline function prop such as `getRowStyle={(p) => ...}` is a new function on every render,
  which makes the grid draw its rows again each time. Define it once outside the component or
  wrap it in `useCallback`.
- Event props (`onCellClicked`...) can be inline; changing them costs nothing.
- In Next.js (app router) put the grid in a client component: `'use client'`.
- `React.StrictMode` mounts components twice in development, so `onGridReady` fires twice there.
