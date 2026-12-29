# Huzkar Grid

A fast, free and open-source data grid for the web.

It shows 100,000 rows as smoothly as 100, has no dependencies, and comes with the
features that usually sit behind a paid licence: row grouping with totals, tree data,
master-detail, a set filter, cell range selection and real Excel export.

Works with plain JavaScript or TypeScript, and has a React wrapper.

```bash
npm install huzkar-grid
```

**[Live demo](https://alihuzaifa2112006.github.io/huzkar-grid-opensource/)** ·
**[Guide](docs/guide.md)** ·
**[API reference](docs/api.md)** ·
**[React](docs/react.md)** ·
**[Coming from AG Grid](docs/migrating-from-ag-grid.md)**

## What it does

| Area | Included |
|---|---|
| Speed | Only the rows and columns in view are in the page. 100,000 rows sort in about a tenth of a second. |
| Columns | Resize, drag to reorder, pin left or right, hide, group under shared headers, flex widths, auto-size, save and restore the layout |
| Sorting | One or many columns, custom comparators, natural order for text ("item 2" before "item 10") |
| Filtering | Text, number, date and set filters, filter row under the header, quick search across all columns, your own external filter |
| Selection | Rows (single, multiple, checkboxes, select all) and rectangular cell ranges with sum, average, min, max and count in the status bar |
| Clipboard | Copy cells or rows with Ctrl+C, paste a block from Excel with Ctrl+V, clear with Delete |
| Editing | Text, number, date, dropdown, long text and checkbox editors, your own editors, undo and redo |
| Grouping | Group rows by any columns, totals per group (sum, average, min, max, count, first, last, or your own), grand total |
| Tree data | Rows with children, totals that roll up, filtering that keeps parents |
| Master-detail | A second grid (or anything you like) under a row, sized to its content |
| Pagination | Page bar with page-size selector |
| Export | CSV, and real `.xlsx` files built in the browser |
| Menus | Right-click menu, column menu, column chooser, all customisable |
| Look | Light, dark and automatic themes, a compact density, every colour and size a CSS variable |
| Keyboard | Arrow keys, Tab, Home/End, Page Up/Down, Enter and F2 to edit, Space to select |
| Languages | Every text of the grid can be replaced |
| Types | Written in TypeScript; types ship with the package |

The whole grid is about 50 KB gzipped.

## Quick start

### Plain JavaScript or TypeScript

```html
<div id="grid" style="height: 500px"></div>
```

```ts
import { createGrid } from 'huzkar-grid';

const api = createGrid(document.getElementById('grid')!, {
  columnDefs: [
    { field: 'name', filter: 'text' },
    { field: 'country', filter: 'set' },
    { field: 'salary', type: 'numericColumn', filter: 'number' },
  ],
  rowData: [
    { name: 'Ali Khan', country: 'Pakistan', salary: 5200 },
    { name: 'Emma Weber', country: 'Germany', salary: 6100 },
  ],
});

// later
api.exportDataAsExcel({ fileName: 'people' });
```

The grid fills the element you give it, so that element needs a height
(or use `domLayout: 'autoHeight'` to let the grid grow with its rows).
The stylesheet is added to the page for you.

### React

```tsx
import { useRef } from 'react';
import { HuzkarGridReact, type ColDef, type HuzkarGridReactRef } from 'huzkar-grid/react';

const columns: ColDef[] = [
  { field: 'name', filter: 'text' },
  { field: 'country', filter: 'set' },
  { field: 'salary', type: 'numericColumn' },
];

export function People({ rows }: { rows: any[] }) {
  const grid = useRef<HuzkarGridReactRef>(null);
  return (
    <div style={{ height: 500 }}>
      <HuzkarGridReact ref={grid} rowData={rows} columnDefs={columns} pagination />
    </div>
  );
}
```

Every grid option is a prop. Cells can be React components. See [React](docs/react.md).

### Straight from a `<script>` tag

```html
<div id="grid" style="height: 500px"></div>
<script src="https://cdn.jsdelivr.net/npm/huzkar-grid/dist/huzkar-grid.global.js"></script>
<script>
  HuzkarGrid.createGrid(document.getElementById('grid'), {
    columnDefs: [{ field: 'name' }, { field: 'salary' }],
    rowData: [{ name: 'Ali', salary: 5200 }],
  });
</script>
```

## Let an AI assistant set it up

Give Claude, or any other coding assistant, the link below and say what you need:

```text
Install the npm package huzkar-grid and add a data grid to my orders page,
with sorting, filtering and pagination.
Follow https://github.com/alihuzaifa2112006/huzkar-grid-opensource/blob/main/docs/ai-assistants.md
```

[More prompts](docs/ai-assistants.md), including one for moving a project from AG Grid.

## Documentation

- [Guide](docs/guide.md): every feature, with examples
- [API reference](docs/api.md): grid options, column options, methods, events
- [React](docs/react.md)
- [Coming from AG Grid](docs/migrating-from-ag-grid.md)
- [Setting it up with an AI assistant](docs/ai-assistants.md)
- [Publishing a release](docs/publishing.md) (for maintainers)

## Run the demo locally

```bash
git clone https://github.com/alihuzaifa2112006/huzkar-grid-opensource.git
cd huzkar-grid-opensource
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Demo site with live reload |
| `npm test` | Unit tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Build the package into `dist/` |
| `npm run build:demo` | Build the demo site into `demo-dist/` |

## Browser support

Current versions of Chrome, Edge, Firefox and Safari. The colours use `color-mix()`,
which those browsers have had since 2023.

## Not in this version

Pivoting, a server-side row model, charts, row dragging, the fill handle, custom filter
components and right-to-left layout are not built yet. Requests and pull requests are welcome.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Bugs and ideas go in the
[issue tracker](https://github.com/alihuzaifa2112006/huzkar-grid-opensource/issues).

## Licence

[MIT](LICENSE). Free for personal and commercial use.

Huzkar Grid is an independent project, written from scratch. It is not affiliated with,
endorsed by or derived from AG Grid. "AG Grid" is a trademark of AG Grid Ltd and is
mentioned only to describe compatibility.
