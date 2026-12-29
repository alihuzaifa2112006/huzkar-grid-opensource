# Huzkar Grid guide

Everything the grid can do, with a short example for each feature.
For the full list of options and methods see the [API reference](api.md).

- [1. Install and create a grid](#1-install-and-create-a-grid)
- [2. Columns](#2-columns)
- [3. Rows and data](#3-rows-and-data)
- [4. Sorting](#4-sorting)
- [5. Filtering](#5-filtering)
- [6. Selecting rows](#6-selecting-rows)
- [7. Selecting cells and the clipboard](#7-selecting-cells-and-the-clipboard)
- [8. Editing](#8-editing)
- [9. Grouping and totals](#9-grouping-and-totals)
- [10. Tree data](#10-tree-data)
- [11. Master-detail](#11-master-detail)
- [12. Pagination](#12-pagination)
- [13. Export](#13-export)
- [14. Menus](#14-menus)
- [15. Themes and styling](#15-themes-and-styling)
- [16. Other languages](#16-other-languages)
- [17. Keyboard](#17-keyboard)
- [18. Events](#18-events)
- [19. Performance](#19-performance)

## 1. Install and create a grid

```bash
npm install huzkar-grid
```

```html
<div id="grid" style="height: 500px"></div>
```

```ts
import { createGrid, type GridApi, type GridOptions } from 'huzkar-grid';

interface Person {
  id: number;
  name: string;
  country: string;
  salary: number;
}

const options: GridOptions<Person> = {
  columnDefs: [{ field: 'name' }, { field: 'country' }, { field: 'salary' }],
  rowData: [
    { id: 1, name: 'Ali Khan', country: 'Pakistan', salary: 5200 },
    { id: 2, name: 'Emma Weber', country: 'Germany', salary: 6100 },
  ],
};

const api: GridApi<Person> = createGrid(document.getElementById('grid')!, options);
```

`createGrid` returns the grid's **API**. You use it to change options, read rows, export and so on.
When you remove the grid from the page, call `api.destroy()`.

**Height.** The grid fills its container, so the container needs a height. To let the grid
grow with its rows instead (no vertical scrollbar), set `domLayout: 'autoHeight'`; use that
with pagination or a small number of rows, because every row is then in the page.

**Styles.** The stylesheet is added to the page automatically. If your site has a strict
Content-Security-Policy, set `injectStyles: false` and import it yourself:

```ts
import 'huzkar-grid/styles.css';
```

**Changing options later.**

```ts
api.setGridOption('rowData', newRows);
api.updateGridOptions({ pagination: true, paginationPageSize: 50 });
```

For React see [react.md](react.md).

## 2. Columns

A column is described by a **column definition**:

```ts
const columnDefs: ColDef<Person>[] = [
  { field: 'name', headerName: 'Full name', width: 220 },
  { field: 'address.city' },               // dot paths work
  { field: 'salary', type: 'numericColumn' }, // right-aligned
];
```

If you leave out `headerName`, it is made from the field: `startDate` becomes "Start Date".

Options that most columns share go in `defaultColDef`:

```ts
{ defaultColDef: { filter: true, floatingFilter: true, minWidth: 100 } }
```

`sortable` and `resizable` are on by default; set them to `false` to turn them off.

### Width

| Option | Meaning |
|---|---|
| `width` | Width in pixels (default 200) |
| `minWidth`, `maxWidth` | Limits for resizing and flex |
| `flex` | Share of the free space. `flex: 1` on one column makes it fill the grid; `flex: 2` gets twice the share of `flex: 1` |

```ts
api.autoSizeAllColumns();     // fit every column to its content
api.autoSizeColumns(['name']);
api.sizeColumnsToFit();       // scale the columns to fill the grid's width
```

Double-clicking the edge of a header auto-sizes that column.

### Pinning, hiding, moving

```ts
{ field: 'name', pinned: 'left' }      // 'left', 'right' or true (= left)
{ field: 'internalCode', hide: true }
{ field: 'actions', pinned: 'right', lockPinned: true, suppressMovable: true }
```

Users can drag headers to reorder columns, and pin or hide columns from the column menu.
From code:

```ts
api.setColumnsPinned(['salary'], 'right');
api.setColumnsVisible(['email'], false);
api.moveColumns(['country'], 0);
```

### Remembering the layout

`getColumnState()` returns width, order, pinning, visibility, sort and grouping of every column
as plain data. Store it wherever you like and give it back later:

```ts
localStorage.setItem('people-grid', JSON.stringify(api.getColumnState()));

const saved = localStorage.getItem('people-grid');
if (saved) api.applyColumnState({ state: JSON.parse(saved), applyOrder: true });

api.resetColumnState(); // back to the column definitions
```

Listen to `onColumnResized`, `onColumnMoved`, `onColumnPinned`, `onColumnVisible` and
`onSortChanged` to know when to save.

When you set `columnDefs` again with the same definitions (React does this on every render
unless you memoise), the grid keeps what the user changed. A value is applied again only
when it really changed in the definition.

### Column groups

```ts
columnDefs: [
  { headerName: 'Person', children: [{ field: 'name' }, { field: 'country' }] },
  { headerName: 'Pay', children: [{ field: 'salary' }, { field: 'bonus' }] },
]
```

### Values

```ts
{
  headerName: 'Total pay',
  // compute a value from the row
  valueGetter: (p) => (p.data ? p.data.salary + p.data.bonus : null),
  // turn the value into the text that is shown
  valueFormatter: (p) => (p.value == null ? '' : `$${p.value.toLocaleString()}`),
}
```

Sorting, filtering and export use the value; the formatter only changes what is displayed.

### Cell renderers

A renderer draws the cell. It can be a function that returns a DOM element or an HTML string,
or a class.

```ts
{
  field: 'status',
  cellRenderer: (p) => {
    const chip = document.createElement('span');
    chip.className = `chip chip-${p.value}`;
    chip.textContent = p.value;
    return chip;
  },
}
```

```ts
class LinkRenderer implements ICellRendererComp {
  private a = document.createElement('a');
  init(p: CellRendererParams) { this.refresh(p); }
  getGui() { return this.a; }
  refresh(p: CellRendererParams) {
    this.a.href = `/people/${p.data?.id}`;
    this.a.textContent = p.value;
    return true; // updated in place
  }
}
```

A string returned by a renderer is inserted as HTML. Never build such a string from text a
user typed; return an element and set its `textContent` instead.

Give renderers a name to refer to them from several columns:

```ts
{ components: { link: LinkRenderer }, columnDefs: [{ field: 'name', cellRenderer: 'link' }] }
```

Built-in renderers: `hzGroupCellRenderer` (expand/collapse chevron) and
`hzCheckboxCellRenderer` (used automatically for `cellDataType: 'boolean'`).

### Styling cells

```ts
{
  field: 'salary',
  cellClass: 'money',
  cellClassRules: { 'is-high': (p) => p.value > 100000 },
  cellStyle: (p) => (p.value < 0 ? { color: 'crimson' } : null),
}
```

### Tooltips, wrapping, spanning

```ts
{ field: 'email', tooltipField: 'email' }
{ field: 'name', headerTooltip: 'Legal name', tooltipValueGetter: (p) => `ID ${p.data?.id}` }
{ field: 'notes', wrapText: true, autoHeight: true } // the row grows to fit the text
{ field: 'label', colSpan: (p) => (p.data?.isSummary ? 3 : 1) }
```

## 3. Rows and data

### Row ids

Give each row a stable id whenever you update data. It lets the grid keep selection,
open groups and scroll position, and find rows quickly.

```ts
{ getRowId: (p) => String(p.data.id) }
```

### Updating

Replace everything:

```ts
api.setGridOption('rowData', freshRows);
```

Or change only some rows:

```ts
api.applyTransaction({
  add: [newPerson],
  addIndex: 0,          // optional
  update: [changedPerson],
  remove: [oldPerson],  // matched by getRowId, or by object identity without it
});
```

Change one cell or one row:

```ts
const node = api.getRowNode('42');
node?.setDataValue('salary', 7000);
node?.setData({ ...node.data!, country: 'Spain' });
```

### Reading rows

```ts
api.forEachNode((node) => console.log(node.data));           // every row
api.forEachNodeAfterFilterAndSort((node) => { /* ... */ });   // as displayed
api.getDisplayedRowCount();
api.getDisplayedRowAtIndex(0);
```

### Pinned rows

Rows that stay at the top or bottom while the rest scrolls:

```ts
{
  pinnedTopRowData: [{ name: 'Target', salary: 6000 }],
  pinnedBottomRowData: [{ name: 'Total', salary: 11300 }],
}
```

### Row height and row styles

```ts
{
  rowHeight: 44,
  getRowHeight: (p) => (p.data?.isBig ? 80 : undefined),
  getRowClass: (p) => (p.data?.active ? undefined : 'row-inactive'),
  rowClassRules: { 'row-warning': (p) => (p.data?.salary ?? 0) > 100000 },
  getRowStyle: (p) => (p.node.rowPinned ? { fontWeight: 700 } : undefined),
}
```

### Loading and empty states

- While `rowData` is `undefined` or `null`, the grid shows "Loading...". You can also set `loading: true`.
- With an empty array it shows "No rows to show".
- When filters hide every row it shows "No rows match the filter".

Change the texts with `overlayNoRowsTemplate` / `overlayLoadingTemplate` (HTML strings),
`noRowsOverlayComponent` / `loadingOverlayComponent`, or [`localeText`](#16-other-languages).

## 4. Sorting

Click a header to sort; click again to reverse, again to clear. Hold **Shift** to add a second column.

```ts
{ field: 'name', sort: 'asc' }                         // sorted at the start
{ field: 'code', sortable: false }
{ field: 'priority', comparator: (a, b) => rank[a] - rank[b] }
{ field: 'name', sortingOrder: ['desc', 'asc'] }       // no "unsorted" step
```

From code:

```ts
api.applyColumnState({
  state: [{ colId: 'country', sort: 'asc', sortIndex: 0 }, { colId: 'salary', sort: 'desc', sortIndex: 1 }],
  defaultState: { sort: null }, // clear the others
});
```

The default order puts blanks first, compares numbers and dates by value, and text
without regard to case, with numbers inside text in natural order.

Options: `multiSortKey: 'ctrl'`, `suppressMultiSort`, `alwaysMultiSort`.

## 5. Filtering

Turn a filter on per column:

```ts
{ field: 'name', filter: 'text' }
{ field: 'salary', filter: 'number' }
{ field: 'startDate', filter: 'date' }
{ field: 'country', filter: 'set' }       // tick boxes of the values in the column
{ field: 'notes', filter: true }          // picks one from cellDataType, else text
```

A funnel appears in the header on hover; it stays visible and coloured while the filter is active.
Add `floatingFilter: true` for an input under the header.

| Filter | Conditions |
|---|---|
| text | contains, does not contain, equals, does not equal, begins with, ends with, blank, not blank |
| number | equals, does not equal, greater than (or equal), less than (or equal), between, blank, not blank |
| date | equals, does not equal, before, after, between, blank, not blank |
| set | any combination of the column's values, with search and "select all" |

Text, number and date filters take two conditions joined with AND or OR.

**Dates.** The date filter understands `Date` objects, timestamps, `yyyy-mm-dd` strings
(with or without a time) and `dd/mm/yyyy`. For any other format give a comparator:

```ts
{
  field: 'shipped', // "17.11.2023"
  filter: 'date',
  filterParams: {
    // return 0 if the cell is on the filter date, <0 if before, >0 if after
    comparator: (filterDate: Date, cell: string) => {
      const [d, m, y] = cell.split('.').map(Number);
      return new Date(y, m - 1, d).getTime() - filterDate.getTime();
    },
  },
}
```

Other `filterParams`: `caseSensitive`, `filterOptions` (which conditions to offer),
`defaultOption`, `debounceMs`, `maxNumConditions`, and for the set filter `values`.

### Filters from code

```ts
api.setFilterModel({
  country: { filterType: 'set', values: ['Pakistan', 'Germany'] },
  salary: { filterType: 'number', type: 'inRange', filter: 4000, filterTo: 8000 },
  name: {
    filterType: 'text',
    operator: 'OR',
    conditions: [{ type: 'startsWith', filter: 'a' }, { type: 'contains', filter: 'khan' }],
  },
  startDate: { filterType: 'date', type: 'greaterThan', dateFrom: '2024-01-01' },
});

api.getFilterModel();          // save it, restore it later
api.setFilterModel(null);      // clear all
api.setColumnFilterModel('country', null);
```

### Quick filter

One search box over every column. Each word has to appear somewhere in the row.

```ts
input.addEventListener('input', () => api.setGridOption('quickFilterText', input.value));
```

### Your own filter

```ts
let onlyActive = false;

createGrid(el, {
  isExternalFilterPresent: () => onlyActive,
  doesExternalFilterPass: (node) => node.data?.active === true,
});

onlyActive = true;
api.onFilterChanged(); // run the filters again
```

## 6. Selecting rows

```ts
{ rowSelection: { mode: 'multiRow' } }   // checkbox column + "select all" in the header
{ rowSelection: { mode: 'singleRow' } }
```

| Option | Default | Meaning |
|---|---|---|
| `checkboxes` | `true` | Show the checkbox column |
| `headerCheckbox` | `true` (multiRow) | Show "select all" |
| `enableClickSelection` | `false` | Clicking a row selects it (Ctrl-click adds, Shift-click selects a range) |
| `enableSelectionWithoutKeys` | `false` | A plain click toggles the row |
| `isRowSelectable` | | `(node) => boolean` |
| `selectAll` | `'all'` | What "select all" covers: `'all'`, `'filtered'` or `'currentPage'` |

```ts
api.getSelectedRows();
api.getSelectedNodes();
api.selectAll('filtered');
api.deselectAll();
api.getRowNode('42')?.setSelected(true);

createGrid(el, { onSelectionChanged: (e) => console.log(e.api.getSelectedRows().length) });
```

The older form also works: `rowSelection: 'single' | 'multiple'` together with
`checkboxSelection` / `headerCheckboxSelection` on a column and `suppressRowClickSelection`.

## 7. Selecting cells and the clipboard

```ts
{ cellSelection: true, statusBar: true }
```

Drag over cells, or hold Shift with the arrow keys or a click, to select a rectangle.
Ctrl-drag adds another one. With `statusBar: true` the bar under the grid shows the count,
sum, average, minimum and maximum of the selected numbers, next to the row counts.

| Keys | Action |
|---|---|
| Ctrl+C | Copy the selected cells (or the selected rows, or the focused cell) |
| Ctrl+V | Paste a block copied from Excel or from the grid, starting at the focused cell |
| Delete | Empty the selected editable cells |
| Ctrl+A | Select all cells |

Pasting and Delete only change cells that are `editable`. A single value pasted over a
range fills the range. Options: `copyHeadersToClipboard`, `suppressClipboardPaste`,
and `suppressPaste` on a column.

```ts
api.getCellRanges();
api.addCellRange({ rowStartIndex: 0, rowEndIndex: 4, columnStart: 'name', columnEnd: 'salary' });
api.clearCellSelection();
api.copyToClipboard({ includeHeaders: true });
```

## 8. Editing

```ts
{ field: 'name', editable: true }
{ field: 'salary', editable: (p) => p.data?.active === true }
```

Double-click a cell, press Enter or F2, or just start typing. Enter saves, Escape cancels,
Tab saves and moves to the next editable cell.

### Editors

| `cellEditor` | For |
|---|---|
| `hzTextCellEditor` | Text (the default) |
| `hzNumberCellEditor` | Numbers. Params: `min`, `max`, `step`, `precision` |
| `hzDateCellEditor` | `Date` values |
| `hzDateStringCellEditor` | Dates stored as `yyyy-mm-dd` text |
| `hzSelectCellEditor` | A dropdown. Params: `values` (array, or a function returning one) |
| `hzLargeTextCellEditor` | Long text, in a popup. Params: `rows`, `cols`, `maxLength` |

`cellDataType: 'number' | 'date' | 'dateString' | 'boolean'` picks the matching editor for you.
A boolean column shows a checkbox that edits the value with one click.

```ts
{ field: 'department', editable: true, cellEditor: 'hzSelectCellEditor',
  cellEditorParams: { values: ['Sales', 'Finance', 'Engineering'] } }
{ field: 'salary', editable: true, cellDataType: 'number' }
{ field: 'notes', editable: true, cellEditor: 'hzLargeTextCellEditor' }
```

### Checking and converting what was typed

```ts
{
  field: 'salary',
  editable: true,
  // text -> value
  valueParser: (p) => Number(String(p.newValue).replace(/[^0-9.-]/g, '')),
  // store it; return false to refuse the change
  valueSetter: (p) => {
    if (p.newValue < 0) return false;
    p.data.salary = p.newValue;
    return true;
  },
}
```

### Reacting to a change

```ts
createGrid(el, {
  onCellValueChanged: (e) => save(e.data, e.colDef.field, e.newValue, e.oldValue),
});
```

### Options

| Option | Meaning |
|---|---|
| `singleClickEdit` | One click starts editing (grid or column) |
| `stopEditingWhenCellsLoseFocus` | Save when the user clicks elsewhere on the page |
| `undoRedoCellEditing` | Ctrl+Z / Ctrl+Y, with `undoRedoCellEditingLimit` (default 50) |
| `enterNavigatesVerticallyAfterEdit` | Enter saves and moves down |

```ts
api.startEditingCell({ rowIndex: 0, colKey: 'name' });
api.stopEditing();        // save
api.stopEditing(true);    // cancel
api.undoCellEditing();
api.redoCellEditing();
```

### Your own editor

```ts
class ColourEditor implements ICellEditorComp {
  private input = document.createElement('input');
  init(p: CellEditorParams) { this.input.type = 'color'; this.input.value = p.value ?? '#000000'; }
  getGui() { return this.input; }
  afterGuiAttached() { this.input.focus(); }
  getValue() { return this.input.value; }
}

{ field: 'colour', editable: true, cellEditor: ColourEditor }
```

## 9. Grouping and totals

```ts
createGrid(el, {
  columnDefs: [
    { field: 'country', rowGroup: true, hide: true },
    { field: 'department', rowGroup: true, hide: true },
    { field: 'name' },
    { field: 'salary', aggFunc: 'sum' },
    { field: 'age', aggFunc: 'avg' },
  ],
  autoGroupColumnDef: { headerName: 'Country / Department', minWidth: 280, sort: 'asc' },
  groupDefaultExpanded: 1,       // 0 = all closed, -1 = all open
  grandTotalRow: 'pinnedBottom', // 'top' | 'bottom' | 'pinnedTop' | 'pinnedBottom'
  groupTotalRow: 'bottom',       // a totals row inside each open group
  rowData,
});
```

A "group" column is added for you; `autoGroupColumnDef` adjusts it.
With `groupDisplayType: 'groupRows'` each group is drawn as a full-width row instead.

**Totals.** `aggFunc` is `'sum'`, `'avg'`, `'min'`, `'max'`, `'count'`, `'first'`, `'last'`
or your own function:

```ts
{ field: 'salary', aggFunc: (p) => Math.max(...p.values) - Math.min(...p.values) }
```

Totals are computed from the rows that pass the filters, and again after a cell is edited.

**Letting users group.** Put `enableRowGroup: true` on a column and its menu gets "Group by".
From code:

```ts
api.setRowGroupColumns(['role']);
api.setRowGroupColumns([]);       // no grouping
api.expandAll();
api.collapseAll();
api.getRowNode(id)?.setExpanded(true);
```

In a renderer or a callback, a group row has `node.group === true`, `node.key` (its value),
`node.aggData` (its totals) and `node.allLeafChildren` (its rows); `node.data` is undefined.
Your own cell renderers are not called for group and totals rows.

## 10. Tree data

Each row tells where it sits with a path:

```ts
createGrid(el, {
  treeData: true,
  getDataPath: (row) => row.path, // ['Company', 'Engineering', 'Web', 'Ali Khan']
  autoGroupColumnDef: { headerName: 'Organisation', minWidth: 320 },
  groupDefaultExpanded: 2,
  columnDefs: [{ field: 'title' }, { field: 'budget', aggFunc: 'sum' }],
  rowData,
});
```

A parent that has no row of its own gets a placeholder. With `aggFunc`, every parent shows
the total of the rows below it. When filtering, the parents of matching rows stay, and so do
the children of a matching parent.

## 11. Master-detail

A row that opens to show more:

```ts
createGrid(el, {
  masterDetail: true,
  columnDefs: [
    { field: 'orderId', cellRenderer: 'hzGroupCellRenderer' }, // the column with the chevron
    { field: 'customer' },
    { field: 'total' },
  ],
  detailRowAutoHeight: true, // or detailRowHeight: 300
  detailCellRendererParams: {
    detailGridOptions: {
      columnDefs: [{ field: 'product', flex: 1 }, { field: 'qty' }, { field: 'price' }],
    },
    getDetailRowData: (p) => p.successCallback(p.data.items),
  },
  rowData: orders,
});
```

`getDetailRowData` can call `successCallback` later, for example after a fetch.
If no column uses `hzGroupCellRenderer`, the first column gets the chevron.

- `isRowMaster: (data) => data.items.length > 0` decides which rows can open.
- `detailCellRendererParams` can be a function `(params) => ({ ... })` when the detail differs per row.
- `detailCellRenderer` replaces the nested grid with your own component.
- The detail stays as the user left it (scroll, sort) while its row is open.

```ts
api.getDetailGridInfo('detail|' + orderId)?.api.exportDataAsCsv();
api.forEachDetailGridInfo((info) => info.api.sizeColumnsToFit());
```

## 12. Pagination

```ts
{ pagination: true, paginationPageSize: 50, paginationPageSizeSelector: [20, 50, 100, 500] }
```

```ts
api.paginationGoToPage(3);       // pages start at 0
api.paginationGoToNextPage();
api.paginationGetCurrentPage();
api.paginationGetTotalPages();
api.paginationGetRowCount();
```

`paginationPageSizeSelector: false` hides the page-size dropdown, and
`suppressPaginationPanel: true` hides the whole bar so you can draw your own.

## 13. Export

```ts
api.exportDataAsCsv({ fileName: 'people' });
await api.exportDataAsExcel({ fileName: 'people', sheetName: 'Team' });

const csv: string = api.getDataAsCsv();
const xlsx: Blob = await api.getDataAsExcel();
```

The export has every row that passes the filters, in the current sort order, on all pages,
with groups and totals. Numbers, dates and booleans are written as real numbers, dates and
booleans, so Excel can calculate with them; other values are written as they are displayed.
The Excel file has a bold header that stays in place, filter buttons and the grid's column widths.

| Option | Meaning |
|---|---|
| `fileName` | Without or with extension |
| `columnKeys` | Only these columns, in this order |
| `allColumns` | Include hidden columns |
| `onlySelected` | Only the selected rows |
| `skipColumnHeaders`, `skipRowGroups`, `skipPinnedTop`, `skipPinnedBottom` | Leave parts out |
| `processCellCallback` | `(p) => value` to change a value on the way out |
| `processHeaderCallback` | `(p) => text` to change a header |
| `columnSeparator`, `suppressBom` | CSV only |
| `sheetName`, `freezeHeader`, `autoFilter` | Excel only |

`defaultCsvExportParams` and `defaultExcelExportParams` set these once for the grid,
including the export from the right-click menu.

## 14. Menus

**Right-click menu.** Copy, copy with headers and export by default.

```ts
createGrid(el, {
  getContextMenuItems: (p) => [
    ...p.defaultItems,
    'separator',
    {
      name: `Email ${p.node?.data?.name ?? ''}`,
      disabled: !p.node?.data?.email,
      action: () => (location.href = `mailto:${p.node!.data!.email}`),
    },
    { name: 'More', subMenu: ['autoSizeAll', 'resetColumns'] },
  ],
});
```

Built-in names: `copy`, `copyWithHeaders`, `export`, `csvExport`, `excelExport`, `expandAll`,
`collapseAll`, `autoSizeAll`, `resetColumns`, `columnChooser`, `separator`.
Turn the menu off with `suppressContextMenu: true`; with
`allowContextMenuWithControlKey: true`, Ctrl+right-click opens the browser's own menu.

**Column menu.** The three dots in a header, or a right-click on it.

```ts
createGrid(el, {
  getMainMenuItems: (p) => p.defaultItems.filter((name) => name !== 'resetColumns'),
});
```

Built-in names for it: `sortAscending`, `sortDescending`, `sortUnSort`, `pinSubMenu`, `pinLeft`,
`pinRight`, `clearPinned`, `autoSizeThis`, `autoSizeAll`, `rowGroup`, `rowUnGroup`, `hideColumn`,
`columnFilter`, `columnChooser`, `resetColumns`. Hide the button with `suppressHeaderMenuButton`
on a column.

`api.showColumnChooser()` opens the panel that shows and hides columns.

## 15. Themes and styling

```ts
{ theme: 'light' }  // default
{ theme: 'dark' }
{ theme: 'auto' }   // follows the operating system
{ density: 'compact' }      // smaller rows and text
{ columnBorders: true }     // vertical lines between cells
```

`rowHeight` and `headerHeight` set the heights in pixels (36 and 40 by default, 28 and 32 when compact).

### Your own colours

Everything is a CSS variable. Override them on the grid, or on a class you pass as the theme:

```css
.brand-grid {
  --hz-accent: #7c3aed;
  --hz-header-bg: #f5f3ff;
  --hz-radius: 0;
  --hz-font-family: inherit;
  --hz-font-size: 14px;
}
```

```ts
createGrid(el, { theme: 'brand-grid' });
```

| Variable | What it colours or sizes |
|---|---|
| `--hz-accent`, `--hz-accent-fg` | Focus, selection, sort arrows, primary buttons; text on the accent |
| `--hz-bg`, `--hz-fg`, `--hz-muted` | Background, text, secondary text |
| `--hz-border`, `--hz-row-border` | Outer and header lines; lines between rows |
| `--hz-header-bg`, `--hz-header-fg` | Header |
| `--hz-odd-row-bg` | Every second row |
| `--hz-row-hover`, `--hz-row-selected` | Row under the mouse; selected rows |
| `--hz-range-bg` | Selected cell ranges |
| `--hz-popup-bg`, `--hz-popup-shadow` | Menus and filter panels |
| `--hz-input-bg`, `--hz-input-border` | Inputs and editors |
| `--hz-control-hover` | Hover of buttons and menu items |
| `--hz-radius`, `--hz-control-radius`, `--hz-small-radius`, `--hz-popup-radius` | Corner radii |
| `--hz-font-family`, `--hz-font-size`, `--hz-small-font-size`, `--hz-tiny-font-size` | Text |
| `--hz-cell-px` | Left and right padding of cells |
| `--hz-control-h` | Height of inputs and buttons |

The default font is the system font. To use your page's font, set `--hz-font-family: inherit`.

## 16. Other languages

Give your own text for any key with `localeText`:

```ts
createGrid(el, {
  localeText: {
    noRows: 'Keine Zeilen',
    loading: 'Lädt...',
    filter: 'Filter',
    contains: 'Enthält',
    pageSize: 'Zeilen pro Seite',
    of: 'von',
  },
});
```

<details>
<summary>All keys and their English text</summary>

| Key | English |
|---|---|
| `after` | After |
| `all` | (All) |
| `and` | AND |
| `autoSizeAll` | Autosize all columns |
| `autoSizeThis` | Autosize this column |
| `avg` | Average |
| `before` | Before |
| `blank` | Blank |
| `blanks` | (Blanks) |
| `cellValue` | Value |
| `chooseColumns` | Choose columns |
| `collapseAll` | Collapse all |
| `collapseRow` | Collapse row |
| `columnMenu` | Column menu |
| `contains` | Contains |
| `copy` | Copy |
| `copyShortcut` | Ctrl+C |
| `copyWithHeaders` | Copy with headers |
| `count` | Count |
| `csvExport` | CSV (.csv) |
| `done` | Done |
| `editCell` | Edit |
| `endsWith` | Ends with |
| `equals` | Equals |
| `excelExport` | Excel (.xlsx) |
| `expandAll` | Expand all |
| `expandRow` | Expand row |
| `export` | Export |
| `filter` | Filter |
| `filterOperator` | condition |
| `filterPlaceholder` | Filter... |
| `filterTo` | To |
| `filterValue` | value |
| `filterValueTo` | to value |
| `filtered` | Filtered |
| `firstPage` | First page |
| `greaterThan` | Greater than |
| `greaterThanOrEqual` | Greater than or equal to |
| `gridLabel` | Data grid |
| `group` | Group |
| `groupBy` | Group by |
| `hideColumn` | Hide column |
| `inRange` | Between |
| `joinConditions` | Combine conditions |
| `lastPage` | Last page |
| `lessThan` | Less than |
| `lessThanOrEqual` | Less than or equal to |
| `loading` | Loading... |
| `max` | Max |
| `min` | Min |
| `nextPage` | Next page |
| `noMatches` | No matches |
| `noMatchingRows` | No rows match the filter |
| `noPin` | No pin |
| `noRows` | No rows to show |
| `notBlank` | Not blank |
| `notContains` | Does not contain |
| `notEqual` | Does not equal |
| `of` | of |
| `or` | OR |
| `page` | Page |
| `pageSize` | Page size |
| `pagination` | Pagination |
| `pinColumn` | Pin column |
| `pinLeft` | Pin left |
| `pinRight` | Pin right |
| `previousPage` | Previous page |
| `resetColumns` | Reset columns |
| `resetFilter` | Reset |
| `rows` | Rows |
| `searchColumns` | Search columns... |
| `searchValues` | Search... |
| `selectAll` | (Select all) |
| `selectAllResults` | (Select all search results) |
| `selectAllRows` | Select all rows |
| `selectRow` | Select row |
| `selected` | Selected |
| `sortAscending` | Sort ascending |
| `sortDescending` | Sort descending |
| `sortUnSort` | Clear sort |
| `startsWith` | Begins with |
| `sum` | Sum |
| `to` | to |
| `total` | Total |
| `ungroupBy` | Un-group by |

</details>

## 17. Keyboard

Click a cell, or Tab to the grid and press an arrow key.

| Keys | Action |
|---|---|
| Arrow keys | Move the focused cell |
| Ctrl + arrow | Jump to the first or last row or column |
| Home / End | First or last column (with Ctrl: first or last row too) |
| Page Up / Page Down | One screen up or down |
| Tab / Shift+Tab | Next or previous cell; leaves the grid at the ends |
| Shift + arrows | Extend the cell selection |
| Enter, F2 | Edit the cell; Enter also opens or closes a group |
| any character | Start editing with that character |
| Backspace | Edit, starting empty |
| Delete | Empty the selected editable cells |
| Escape | Cancel the edit, or clear the cell selection |
| Space | Select or deselect the row |
| Ctrl+A | Select all cells (or all rows) |
| Ctrl+C / Ctrl+V | Copy / paste |
| Ctrl+Z / Ctrl+Y | Undo / redo (with `undoRedoCellEditing`) |
| Arrow up from the first row | Move to the header: Enter sorts, Ctrl+Enter opens the column menu (sort, filter, pin, ...) |

`suppressKeyboardEvent: (p) => boolean` on a column lets a cell keep a key for itself.
`suppressCellFocus: true` turns cell focus off altogether.

## 18. Events

Pass a callback as an option, or add a listener later. Every event has `api` and `context`.

```ts
createGrid(el, {
  onCellClicked: (e) => console.log(e.column.getColId(), e.value, e.data),
  onRowDoubleClicked: (e) => openDetails(e.data),
});

const onFilter = (e) => console.log(e.api.getDisplayedRowCount());
api.addEventListener('filterChanged', onFilter);
api.removeEventListener('filterChanged', onFilter);
```

The names are in the [API reference](api.md#events). The event name of `onCellClicked`
is `cellClicked`, and so on.

`context` is anything you put in the `context` option; every callback and renderer receives it.

## 19. Performance

- Give rows an id with `getRowId` when you update data.
- Keep `rowBuffer` (rows drawn outside the view, default 10) small for heavy cell renderers.
- Renderers that are plain functions returning text or an element are the cheapest.
  Add `refresh()` to a class renderer so the grid can update it without rebuilding it.
- `autoHeight` measures each row as it appears; fixed row heights are faster.
- `domLayout: 'autoHeight'` puts every row of the page in the DOM. Use it with pagination.
- Above about 500,000 rows, browsers limit how tall a page can be; page the data on the server instead.
