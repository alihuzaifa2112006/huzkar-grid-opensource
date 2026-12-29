# Coming from AG Grid

Huzkar Grid uses the same names for the common options (`columnDefs`, `rowData`,
`defaultColDef`, `valueFormatter`, `cellRenderer`, `getRowId`, `pinned`, ...), so most grids
move over by changing the import and the component name.

Huzkar Grid is an independent project written from scratch. It is not affiliated with AG Grid,
contains none of its code, and does not promise to behave identically. Test each screen you move.

## 1. Imports

```diff
- import { AgGridReact } from 'ag-grid-react';
- import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community';
- ModuleRegistry.registerModules([AllCommunityModule]);
+ import { HuzkarGridReact } from 'huzkar-grid/react';
```

```diff
- <AgGridReact ref={gridRef} rowData={rows} columnDefs={columns} />
+ <HuzkarGridReact ref={gridRef} rowData={rows} columnDefs={columns} />
```

There are no modules to register and no licence key. Remove `LicenseManager.setLicenseKey(...)`.

Plain JavaScript:

```diff
- import { createGrid } from 'ag-grid-community';
+ import { createGrid } from 'huzkar-grid';
```

## 2. Themes

Themes are not objects. Delete the `theme={themeQuartz}` / `themeBalham` values and the
`ag-theme-*` class, and use:

```tsx
<HuzkarGridReact theme="light" />   // or "dark", "auto"
<HuzkarGridReact density="compact" columnBorders />  // close to the dense look of Balham
```

Colours and sizes are CSS variables; see [Themes](guide.md#15-themes-and-styling).
A theme value that is not a string is ignored, so a leftover theme object does no harm.

## 3. Names of built-in components

Both spellings work, so you do not have to change these:

| You have | Also accepted as |
|---|---|
| `agTextColumnFilter`, `agNumberColumnFilter`, `agDateColumnFilter`, `agSetColumnFilter` | `'text'`, `'number'`, `'date'`, `'set'` |
| `agGroupCellRenderer`, `agCheckboxCellRenderer` | `hzGroupCellRenderer`, `hzCheckboxCellRenderer` |
| `agTextCellEditor`, `agNumberCellEditor`, `agDateCellEditor`, `agDateStringCellEditor`, `agSelectCellEditor`, `agLargeTextCellEditor` | the same with `hz` |
| `agRichSelectCellEditor` | shown as the plain dropdown |
| `agMultiColumnFilter` | shown as the set filter |

## 4. What works the same

- Columns: `field`, `colId`, `headerName`, `width`, `minWidth`, `maxWidth`, `flex`, `hide`, `pinned`,
  `lockPinned`, `lockPosition`, `resizable`, `sortable`, `sort`, `comparator`, `type`, `children`.
- Values: `valueGetter`, `valueFormatter`, `valueSetter`, `valueParser`.
- Cells: `cellRenderer` (functions, classes, React components), `cellRendererParams`,
  `cellRendererSelector`, `cellStyle`, `cellClass`, `cellClassRules`, `autoHeight`, `wrapText`,
  `colSpan`, `tooltipField`, `tooltipValueGetter`.
- Rows: `getRowId`, `rowHeight`, `getRowHeight`, `getRowStyle`, `getRowClass`, `rowClassRules`,
  `pinnedTopRowData`, `pinnedBottomRowData`, `domLayout`, `animateRows`.
- Filtering: `filter`, `filterParams` (including the date `comparator`), `floatingFilter`,
  `quickFilterText`, `isExternalFilterPresent`, `doesExternalFilterPass`, and the filter model
  format of `getFilterModel` / `setFilterModel`.
- Selection: `rowSelection` as an object or as `'single'` / `'multiple'`, `checkboxSelection`,
  `headerCheckboxSelection`, `suppressRowClickSelection`, `isRowSelectable`,
  `cellSelection` / `enableRangeSelection`.
- Editing: `editable`, `cellEditor`, `cellEditorParams`, `singleClickEdit`,
  `stopEditingWhenCellsLoseFocus`, `undoRedoCellEditing`.
- Grouping: `rowGroup`, `aggFunc`, `autoGroupColumnDef`, `groupDefaultExpanded`, `groupDisplayType`,
  `groupTotalRow`, `grandTotalRow` (and the older `groupIncludeFooter` / `groupIncludeTotalFooter`).
- Tree data: `treeData`, `getDataPath`.
- Master-detail: `masterDetail`, `isRowMaster`, `detailCellRendererParams` with `detailGridOptions`
  and `getDetailRowData`, `detailCellRenderer`, `detailRowHeight`, `detailRowAutoHeight`.
- Pagination: `pagination`, `paginationPageSize`, `paginationPageSizeSelector`.
- Overlays: `loading`, `overlayNoRowsTemplate`, `overlayLoadingTemplate`.
- Menus: `getContextMenuItems`, `getMainMenuItems`.
- Export: `exportDataAsCsv`, `exportDataAsExcel`, `defaultCsvExportParams`, `defaultExcelExportParams`.
- API: `setGridOption`, `getRowNode`, `forEachNode`, `applyTransaction`, `getSelectedRows`,
  `getColumnState`, `applyColumnState`, `resetColumnState`, `sizeColumnsToFit`, `autoSizeAllColumns`,
  `refreshCells`, `ensureIndexVisible`, `startEditingCell`, `stopEditing`, and the others in the
  [API reference](api.md#grid-api).
- Events: `onGridReady`, `onFirstDataRendered`, `onCellClicked`, `onCellValueChanged`,
  `onSelectionChanged`, `onSortChanged`, `onFilterChanged`, `onColumnMoved`, `onColumnResized`,
  `onColumnVisible`, `onColumnPinned`, `onDisplayedColumnsChanged`, and the others in the
  [list of events](api.md#events).

## 5. What is different

| Topic | In Huzkar Grid |
|---|---|
| Text of group rows in columns that are not the group column | Blank unless the column has an `aggFunc`. Your cell renderers are not called for group and totals rows. |
| Excel export | Async: `exportDataAsExcel()` returns a promise. One sheet; no `excelStyles`. Numbers, dates and booleans are exported as such, other values as displayed. |
| Default sort of text | Case-insensitive and natural ("item 2" before "item 10"). Give a `comparator` for another order. |
| Setting `columnDefs` again | The user's widths, order and sort stay unless the value in the definition changed. |
| Date filter on text dates | `yyyy-mm-dd` and `dd/mm/yyyy` are understood without a comparator. |
| Popups | Attached to `document.body` with the grid's theme; there is no `popupParent` option. |
| Unknown options | Stored and ignored, so leftover options do no harm. |
| React cell editors | Use `value` + `onValueChange` props. `useImperativeHandle(getValue)` editors are not supported. |
| Header components | `headerComponent` is not supported yet. |

## 6. Not available yet

Pivoting, the server-side and infinite row models, integrated charts, sparklines, row dragging,
the fill handle, custom filter components, column groups that open and close, the side bar with
tool panels, full-row editing and right-to-left layout.

If a screen depends on one of these, keep it on its current grid for now.

## 7. A wrapper makes it a one-line change

If your project already wraps the grid component in one of its own, change the import inside
that wrapper and every screen follows. To move screen by screen instead, export both from the
wrapper under different names and switch each screen when you have tested it.
