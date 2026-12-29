# API reference

The exact types are in the package (`GridOptions`, `ColDef`, `GridApi`, ...); your editor shows
them as you type. This page lists everything in one place. Examples are in the [guide](guide.md).

- [createGrid](#creategrid)
- [Grid options](#grid-options)
- [Column options](#column-options)
- [Grid API](#grid-api)
- [Events](#events)
- [RowNode](#rownode)
- [Column](#column)
- [Component interfaces](#component-interfaces)

## createGrid

```ts
function createGrid<TData = any>(element: HTMLElement, options: GridOptions<TData>): GridApi<TData>;
```

Other exports: `RowNode`, `Column`, the built-in renderer and editor classes, `defaultComparator(a, b)`,
`toDate(value)`, `VERSION`, and all the types.

## Grid options

### Columns and data

| Option | Type | Notes |
|---|---|---|
| `columnDefs` | `(ColDef \| ColGroupDef)[]` | The columns |
| `defaultColDef` | `ColDef` | Merged under every column |
| `columnTypes` | `Record<string, ColDef>` | Named sets of column options, used with `type` |
| `autoGroupColumnDef` | `ColDef` | Adjusts the group column |
| `maintainColumnOrder` | `boolean` | Keep the user's order when `columnDefs` changes |
| `suppressMovableColumns` | `boolean` | No drag to reorder |
| `rowData` | `TData[] \| null` | `null`/`undefined` shows the loading overlay |
| `getRowId` | `(p) => string \| number` | Stable id of a row. `p.data` |
| `pinnedTopRowData`, `pinnedBottomRowData` | `any[]` | Rows that do not scroll |
| `context` | `any` | Passed to every callback as `params.context` |
| `components` | `Record<string, any>` | Named renderers and editors |

### Look and layout

| Option | Type | Default |
|---|---|---|
| `theme` | `'light' \| 'dark' \| 'auto'` or a class name | `'light'` |
| `density` | `'standard' \| 'compact'` | `'standard'` |
| `columnBorders` | `boolean` | `false` |
| `rowHeight` | `number` | 36 (28 compact) |
| `getRowHeight` | `(p) => number \| undefined` | |
| `headerHeight` | `number` | 40 (32 compact) |
| `groupHeaderHeight`, `floatingFiltersHeight` | `number` | `headerHeight` |
| `domLayout` | `'normal' \| 'autoHeight'` | `'normal'` |
| `animateRows` | `boolean` | `true` |
| `rowClass`, `getRowClass`, `rowClassRules` | | Classes for rows |
| `rowStyle`, `getRowStyle` | | Inline styles for rows |
| `injectStyles` | `boolean` | `true` |
| `localeText` | `Record<string, string>` | |
| `ariaLabel` | `string` | "Data grid" |
| `tooltipShowDelay` | `number` (ms) | 600 |
| `rowBuffer` | `number` | 10 |
| `suppressRowVirtualisation`, `suppressColumnVirtualisation` | `boolean` | `false` |

### Sorting and filtering

| Option | Notes |
|---|---|
| `multiSortKey` | `'shift'` (default) or `'ctrl'` |
| `suppressMultiSort`, `alwaysMultiSort` | |
| `quickFilterText` | Search text over all columns |
| `isExternalFilterPresent` | `() => boolean` |
| `doesExternalFilterPass` | `(node) => boolean` |

### Pagination

| Option | Default |
|---|---|
| `pagination` | `false` |
| `paginationPageSize` | 100 |
| `paginationPageSizeSelector` | `[20, 50, 100]`; `false` hides it |
| `suppressPaginationPanel` | `false` |

### Selection

| Option | Notes |
|---|---|
| `rowSelection` | `{ mode: 'singleRow' \| 'multiRow', checkboxes?, headerCheckbox?, enableClickSelection?, enableSelectionWithoutKeys?, isRowSelectable?, selectAll? }`, or `'single'` / `'multiple'` |
| `suppressRowClickSelection`, `rowMultiSelectWithClick`, `isRowSelectable` | Used with the string form |
| `cellSelection` | Select ranges of cells (`enableRangeSelection` is an alias) |
| `suppressCellFocus` | No focused cell |
| `enableCellTextSelection` | Let users select text in cells with the mouse |
| `statusBar` | Row counts and range aggregation under the grid |

### Editing and clipboard

| Option | Notes |
|---|---|
| `singleClickEdit` | |
| `stopEditingWhenCellsLoseFocus` | |
| `undoRedoCellEditing`, `undoRedoCellEditingLimit` | Limit defaults to 50 |
| `enterNavigatesVerticallyAfterEdit` | |
| `copyHeadersToClipboard` | |
| `suppressClipboardPaste` | |

### Grouping, tree, master-detail

| Option | Notes |
|---|---|
| `groupDisplayType` | `'singleColumn'` (default) or `'groupRows'` |
| `groupDefaultExpanded` | Levels open at the start; `-1` for all |
| `isGroupOpenByDefault` | `(p) => boolean`, with `rowNode`, `key`, `level`, `field` |
| `groupTotalRow` | `'top' \| 'bottom'` |
| `grandTotalRow` | `'top' \| 'bottom' \| 'pinnedTop' \| 'pinnedBottom'` |
| `suppressAggFuncInHeader` | Show "Salary" instead of "sum(Salary)" |
| `treeData`, `getDataPath` | |
| `masterDetail`, `isRowMaster` | |
| `detailCellRendererParams` | `{ detailGridOptions, getDetailRowData }` or a function returning it |
| `detailCellRenderer` | Your own detail component |
| `detailRowHeight` | Default 300 |
| `detailRowAutoHeight` | Size the detail row to its content |
| `isFullWidthRow`, `fullWidthCellRenderer`, `fullWidthCellRendererParams` | Rows drawn as one cell |

### Overlays, menus, export

| Option | Notes |
|---|---|
| `loading` | Force the loading overlay on or off |
| `overlayLoadingTemplate`, `overlayNoRowsTemplate` | HTML strings |
| `loadingOverlayComponent`, `noRowsOverlayComponent` | Components |
| `suppressNoRowsOverlay` | |
| `suppressContextMenu`, `allowContextMenuWithControlKey` | |
| `getContextMenuItems` | `(p) => (string \| MenuItemDef)[]` |
| `getMainMenuItems` | `(p) => (string \| MenuItemDef)[]` |
| `defaultCsvExportParams`, `defaultExcelExportParams` | |

`MenuItemDef`: `{ name, action?, icon?, shortcut?, disabled?, checked?, subMenu?, cssClasses?, tooltip? }`.

## Column options

### Identity and header

| Option | Notes |
|---|---|
| `field` | Property of the row; dot paths allowed |
| `colId` | Unique id; defaults to `field` |
| `headerName`, `headerValueGetter` | |
| `headerTooltip`, `headerClass`, `wrapHeaderText` | |
| `type` | Key(s) of `columnTypes`; built in: `'numericColumn'`, `'rightAligned'` |
| `cellDataType` | `'text' \| 'number' \| 'boolean' \| 'date' \| 'dateString'`: picks editor, filter and alignment |

### Size and position

`width`, `initialWidth`, `minWidth` (40), `maxWidth`, `flex`, `initialFlex`, `resizable` (true),
`suppressSizeToFit`, `suppressAutoSize`, `hide`, `initialHide`, `lockVisible`, `pinned`, `initialPinned`,
`lockPinned`, `lockPosition` (`true \| 'left' \| 'right'`), `suppressMovable`.

The `initial…` forms apply only when the column is created; the plain forms are applied again
whenever their value changes in the definition.

### Sorting and filtering

| Option | Notes |
|---|---|
| `sortable` | Default `true` |
| `sort`, `initialSort` | `'asc' \| 'desc' \| null` |
| `sortIndex`, `initialSortIndex` | Order among sorted columns |
| `sortingOrder` | Default `['asc', 'desc', null]` |
| `comparator` | `(a, b, nodeA, nodeB, isDescending) => number` |
| `filter` | `true`, `'text'`, `'number'`, `'date'`, `'set'` |
| `filterParams` | See the guide |
| `floatingFilter` | Input under the header |
| `filterValueGetter` | Value to filter on, if different from the cell value |
| `getQuickFilterText` | Text the quick filter searches for this column |
| `suppressHeaderMenuButton`, `suppressHeaderFilterButton` | |

### Values and rendering

| Option | Notes |
|---|---|
| `valueGetter` | `(p) => any`; `p.data`, `p.node`, `p.getValue(colKey)` |
| `valueFormatter` | `(p) => string` |
| `valueParser` | `(p) => any`; `p.newValue`, `p.oldValue` |
| `valueSetter` | `(p) => boolean \| void`; return `false` to refuse |
| `equals` | `(a, b) => boolean`: when two values count as the same |
| `cellRenderer`, `cellRendererParams`, `cellRendererSelector` | |
| `cellStyle`, `cellClass`, `cellClassRules` | |
| `autoHeight`, `wrapText` | |
| `colSpan` | `(p) => number` |
| `tooltipField`, `tooltipValueGetter` | |

### Editing, selection, grouping

| Option | Notes |
|---|---|
| `editable` | `boolean` or `(p) => boolean` |
| `cellEditor`, `cellEditorParams`, `cellEditorPopup`, `singleClickEdit` | |
| `checkboxSelection`, `headerCheckboxSelection` | Checkbox inside this column (string form of `rowSelection`) |
| `headerCheckboxSelectionFilteredOnly`, `headerCheckboxSelectionCurrentPageOnly` | |
| `rowGroup`, `initialRowGroup`, `rowGroupIndex` | Group by this column |
| `enableRowGroup` | Offer "Group by" in the column menu |
| `aggFunc`, `initialAggFunc` | `'sum' \| 'avg' \| 'min' \| 'max' \| 'count' \| 'first' \| 'last'` or a function |
| `suppressKeyboardEvent` | `(p) => boolean` |
| `suppressPaste` | |
| `onCellClicked`, `onCellDoubleClicked`, `onCellContextMenu`, `onCellValueChanged` | Per-column events |

`ColGroupDef`: `{ headerName?, groupId?, headerClass?, headerTooltip?, children }`.

## Grid API

### Options and events

| Method | |
|---|---|
| `getGridOption(key)` | |
| `setGridOption(key, value)` | |
| `updateGridOptions(options)` | Several at once |
| `addEventListener(type, listener)`, `removeEventListener(type, listener)` | |
| `destroy()`, `isDestroyed()` | |

### Rows

| Method | |
|---|---|
| `getRowNode(id)` | |
| `forEachNode(cb)` | Every row and group |
| `forEachLeafNode(cb)` | Every data row |
| `forEachNodeAfterFilter(cb)`, `forEachNodeAfterFilterAndSort(cb)` | |
| `getDisplayedRowCount()`, `getDisplayedRowAtIndex(i)` | Rows of the current page |
| `getPinnedTopRow(i)`, `getPinnedBottomRow(i)`, `getPinnedTopRowCount()`, `getPinnedBottomRowCount()` | |
| `applyTransaction({ add, addIndex, update, remove })` | Returns the affected nodes |
| `refreshCells({ rowNodes?, columns? })` | Draw cells again |
| `redrawRows({ rowNodes? })` | Rebuild rows |
| `refreshClientSideRowModel(step?)` | Run filter, sort and grouping again |
| `getCellValue({ rowNode, colKey, useFormatter? })` | |
| `resetRowHeights()`, `onRowHeightChanged()` | After `getRowHeight` would answer differently |

### Selection

| Method | |
|---|---|
| `getSelectedRows()`, `getSelectedNodes()` | |
| `selectAll(scope?)` | `'all' \| 'filtered' \| 'currentPage'` |
| `deselectAll()` | |
| `setNodesSelected({ nodes, newValue })` | |
| `getCellRanges()` | `{ startRow, endRow, columns }[]` |
| `addCellRange({ rowStartIndex, rowEndIndex, columnStart, columnEnd })` | |
| `clearCellSelection()` | |

### Columns

| Method | |
|---|---|
| `getColumn(key)`, `getColumns()`, `getAllDisplayedColumns()`, `getAllGridColumns()` | |
| `getColumnDefs()` | |
| `getColumnState()`, `applyColumnState({ state, applyOrder?, defaultState? })`, `resetColumnState()` | |
| `setColumnsVisible(keys, visible)` | |
| `setColumnsPinned(keys, pinned)` | |
| `setColumnWidths([{ key, newWidth }])` | |
| `moveColumns(keys, toIndex)` | |
| `autoSizeColumns(keys, skipHeader?)`, `autoSizeAllColumns(skipHeader?)`, `sizeColumnsToFit()` | |
| `setRowGroupColumns(keys)`, `getRowGroupColumns()` | |
| `showColumnChooser()` | |

### Filter

| Method | |
|---|---|
| `getFilterModel()`, `setFilterModel(model \| null)` | |
| `getColumnFilterModel(key)`, `setColumnFilterModel(key, model \| null)` | |
| `isAnyFilterPresent()`, `isColumnFilterPresent()` | |
| `onFilterChanged()` | Run the filters again |
| `showColumnFilter(key)` | Open a column's filter panel |

### Editing

| Method | |
|---|---|
| `startEditingCell({ rowIndex, colKey, key? })` | |
| `stopEditing(cancel?)` | |
| `getEditingCells()` | |
| `undoCellEditing()`, `redoCellEditing()`, `getCurrentUndoSize()`, `getCurrentRedoSize()` | |

### Focus and scrolling

| Method | |
|---|---|
| `getFocusedCell()`, `setFocusedCell(rowIndex, colKey)`, `clearFocusedCell()` | |
| `ensureIndexVisible(index, position?)` | `'top' \| 'middle' \| 'bottom'` |
| `ensureNodeVisible(node, position?)` | |
| `ensureColumnVisible(key)` | |

### Groups and master-detail

| Method | |
|---|---|
| `expandAll()`, `collapseAll()` | |
| `setRowNodeExpanded(node, expanded)` | |
| `getDetailGridInfo(id)`, `forEachDetailGridInfo(cb)` | `{ id, api }` of nested grids; ids are `'detail\|' + masterRowId` |

### Pagination

`paginationGetCurrentPage()`, `paginationGetTotalPages()`, `paginationGetPageSize()`,
`paginationGetRowCount()`, `paginationGoToPage(n)`, `paginationGoToNextPage()`,
`paginationGoToPreviousPage()`, `paginationGoToFirstPage()`, `paginationGoToLastPage()`.

### Overlays, clipboard, export

| Method | |
|---|---|
| `showLoadingOverlay()`, `showNoRowsOverlay()`, `hideOverlay()` | |
| `copyToClipboard({ includeHeaders? })`, `copySelectedRowsToClipboard({ includeHeaders? })` | |
| `getDataAsCsv(params?)` | Returns a string |
| `exportDataAsCsv(params?)` | Downloads a file |
| `getDataAsExcel(params?)` | Returns `Promise<Blob>` |
| `exportDataAsExcel(params?)` | Downloads a file; returns a promise |
| `hidePopupMenu()` | Close any open menu or panel |

## Events

Use `on` + the name with a capital letter as an option (`onCellClicked`), or the name itself
with `addEventListener` (`'cellClicked'`). Every event has `type`, `api` and `context`.

| Event | Extra fields |
|---|---|
| `gridReady` | |
| `firstDataRendered` | |
| `gridPreDestroyed` | |
| `modelUpdated` | After filtering, sorting or grouping ran |
| `rowDataUpdated` | After new `rowData` or a transaction |
| `gridSizeChanged` | `clientWidth`, `clientHeight` |
| `bodyScroll` | `top`, `left`, `direction` |
| `cellClicked`, `cellDoubleClicked`, `cellContextMenu` | `node`, `data`, `column`, `colDef`, `value`, `rowIndex`, `event` |
| `cellKeyDown` | same, with the `KeyboardEvent` |
| `cellFocused` | `rowIndex`, `column` |
| `cellValueChanged` | `oldValue`, `newValue`, `source` (`'edit'`, `'paste'`, `'delete'`, `'undo'`, `'redo'`, `'api'`, `'renderer'`) |
| `cellEditingStarted`, `cellEditingStopped` | `cellEditingStopped` has `valueChanged` |
| `rowClicked`, `rowDoubleClicked` | `node`, `data`, `rowIndex`, `event` |
| `rowSelected` | One per row whose selection changed |
| `selectionChanged` | `source` |
| `cellSelectionChanged` | (`rangeSelectionChanged` is an alias) |
| `sortChanged` | `columns`, `source` |
| `filterChanged` | `columns`, `source` |
| `columnResized` | `column`, `columns`, `finished`, `source` |
| `columnMoved`, `columnPinned`, `columnVisible` | `column`, `columns`, `source` |
| `columnRowGroupChanged` | `columns` |
| `displayedColumnsChanged` | |
| `paginationChanged` | `newPage`, `newPageSize` |
| `rowGroupOpened` | `node`, `expanded` |

## RowNode

| Property | |
|---|---|
| `id` | From `getRowId`, or the row's index |
| `data` | The row object; `undefined` for groups |
| `rowIndex` | Position among displayed rows, or `null` |
| `level` | Depth in groups or tree |
| `group`, `key`, `field` | Group rows: the value and column it groups |
| `childrenAfterGroup`, `childrenAfterSort`, `allLeafChildren` | |
| `aggData` | Totals of a group, by column id |
| `expanded`, `master`, `detail`, `footer` | |
| `rowPinned` | `'top' \| 'bottom' \| null` |
| `rowHeight`, `rowTop` | |
| `parent` | |

| Method | |
|---|---|
| `isSelected()` | `true`, `false`, or `undefined` for a partly selected group |
| `setSelected(selected, clearOthers?)` | |
| `setExpanded(expanded)`, `isExpandable()` | |
| `setData(data)` | Replace the row object |
| `setDataValue(colKey, value)` | Set one cell; returns `true` if it changed |

## Column

`getColId()`, `getColDef()`, `getUserProvidedColDef()`, `getActualWidth()`, `getMinWidth()`,
`getMaxWidth()`, `getFlex()`, `getLeft()`, `isVisible()`, `getPinned()`, `isPinned()`,
`isPinnedLeft()`, `isPinnedRight()`, `getSort()`, `getSortIndex()`, `isRowGroupActive()`, `getAggFunc()`.

## Component interfaces

```ts
interface ICellRendererComp {
  init?(params: CellRendererParams): void;
  getGui(): HTMLElement;
  refresh?(params: CellRendererParams): boolean; // true = updated in place
  destroy?(): void;
}

interface ICellEditorComp {
  init?(params: CellEditorParams): void;
  getGui(): HTMLElement;
  afterGuiAttached?(): void;       // focus your input here
  getValue(): any;
  isPopup?(): boolean;
  isCancelBeforeStart?(): boolean;
  isCancelAfterEnd?(): boolean;
  destroy?(): void;
}
```

`CellRendererParams`: `value`, `valueFormatted`, `data`, `node`, `colDef`, `column`, `rowIndex`,
`eGridCell`, `api`, `context`, `setValue(v)`, `refreshCell()`, plus your `cellRendererParams`.

`CellEditorParams`: `value`, `data`, `node`, `colDef`, `column`, `rowIndex`, `eventKey`, `eGridCell`,
`api`, `context`, `stopEditing(cancel?)`, `parseValue(v)`, `formatValue(v)`, plus your `cellEditorParams`.
