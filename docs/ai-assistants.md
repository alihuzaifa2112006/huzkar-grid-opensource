# Setting up Huzkar Grid with an AI assistant

You can ask Claude, or any other coding assistant, to add Huzkar Grid to your project.
Give it the link to this page and say what you want. The prompts below are ready to copy.

This page is also written for the assistant: the section
[Facts for the assistant](#facts-for-the-assistant) has what it needs to get the setup right.

## Prompts you can copy

Replace the parts in `<angle brackets>` with your own details.

### Add a grid to a page

```text
Install the npm package huzkar-grid and add a data grid to <page or component>.
Columns: <column 1>, <column 2>, <column 3>.
The rows come from <API endpoint, state or file>.
Turn on sorting, filtering and pagination.
Follow https://github.com/alihuzaifa2112006/huzkar-grid-opensource/blob/main/docs/ai-assistants.md
```

### Add a grid to a React project

```text
Install huzkar-grid and show <data> in a grid on <component>, using the React wrapper
from huzkar-grid/react. Memoise the column definitions and give each row an id with getRowId.
Follow https://github.com/alihuzaifa2112006/huzkar-grid-opensource/blob/main/docs/react.md
```

### Move a project from AG Grid

```text
Replace AG Grid with huzkar-grid in this project, one screen at a time.
Follow https://github.com/alihuzaifa2112006/huzkar-grid-opensource/blob/main/docs/migrating-from-ag-grid.md
Keep the column definitions. Change the imports and the component name, remove the licence key
and the module registration, and replace the theme with theme="light".
Before you change a screen, list the grid features it uses that huzkar-grid does not have yet,
and stop there instead of guessing.
```

### Add one feature to a grid that already works

```text
This project uses huzkar-grid. On <page>, add <Excel export / row grouping by X with totals /
a master-detail row that shows Y / editable cells for columns A and B>.
Use the options described in
https://github.com/alihuzaifa2112006/huzkar-grid-opensource/blob/main/docs/guide.md
```

## Facts for the assistant

**Install**

```bash
npm install huzkar-grid
```

No other packages are needed. The React wrapper needs React 18 or newer.

**Plain JavaScript or TypeScript**

```ts
import { createGrid, type GridApi, type GridOptions } from 'huzkar-grid';

const api: GridApi = createGrid(document.getElementById('grid')!, {
  columnDefs: [{ field: 'name', filter: 'text' }, { field: 'price', type: 'numericColumn' }],
  rowData: rows,
});
```

**React**

```tsx
import { HuzkarGridReact, type ColDef, type HuzkarGridReactRef } from 'huzkar-grid/react';

<div style={{ height: 500 }}>
  <HuzkarGridReact ref={gridRef} rowData={rows} columnDefs={columns} />
</div>;
// the API: gridRef.current?.api
```

**Without a build step**

```html
<script src="https://cdn.jsdelivr.net/npm/huzkar-grid/dist/huzkar-grid.global.js"></script>
<script>
  HuzkarGrid.createGrid(document.getElementById('grid'), { columnDefs: [...], rowData: [...] });
</script>
```

**Things that are easy to get wrong**

- The grid fills its container, so the container needs a height. Without one the grid is
  zero pixels tall. Use `domLayout: 'autoHeight'` to let the grid grow with its rows instead.
- The stylesheet is added to the page automatically. Do not add a CSS import unless
  `injectStyles: false` is set; then import `huzkar-grid/styles.css`.
- There are no modules to register and there is no licence key.
- Set `getRowId` whenever the rows are updated or replaced, so selection and open groups are kept.
- In React, a function given as `cellRenderer` is a React component. In plain JavaScript it is a
  function that returns an element or an HTML string.
- Themes are strings: `theme: 'light' | 'dark' | 'auto'`, plus `density: 'compact'` and
  `columnBorders: true`. Colours and sizes are CSS variables that start with `--hz-`.
- `exportDataAsExcel()` is async and returns a promise.
- Group rows and totals rows have no `data`. Check `params.data` before reading from it.

**Names of the options**

They follow the usual grid vocabulary: `columnDefs`, `rowData`, `defaultColDef`, `field`,
`headerName`, `width`, `flex`, `pinned`, `hide`, `sortable`, `filter`, `floatingFilter`,
`valueGetter`, `valueFormatter`, `cellRenderer`, `cellStyle`, `editable`, `cellEditor`,
`rowSelection`, `pagination`, `rowGroup`, `aggFunc`, `treeData`, `masterDetail`.
The full list is in the [API reference](api.md), and the types `GridOptions`, `ColDef` and
`GridApi` ship with the package.

**Not available in this version**

Pivoting, a server-side or infinite row model, charts, row dragging, the fill handle, custom
filter components, `headerComponent`, the side bar and right-to-left layout. If the task needs
one of these, say so instead of working around it.

**Where to read more**

- [Guide](guide.md): every feature with an example
- [API reference](api.md): all options, methods and events
- [React](react.md)
- [Coming from AG Grid](migrating-from-ag-grid.md)

## After the assistant is done

Check these before you accept the change:

- The grid is visible and has a height.
- The browser console shows no errors.
- Sorting and filtering work on real data, not only on sample rows.
- Any feature it could not provide was reported to you, not silently left out.
