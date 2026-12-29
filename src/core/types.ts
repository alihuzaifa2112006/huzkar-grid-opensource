import type { Column } from './columns';
import type { RowNode } from './rowModel';

export type { Column, RowNode };

export type SortDirection = 'asc' | 'desc' | null;
export type PinnedSide = 'left' | 'right' | null;
export type RowPinned = 'top' | 'bottom' | null;
export type DomLayout = 'normal' | 'autoHeight';
export type CellDataType = 'text' | 'number' | 'boolean' | 'date' | 'dateString' | 'object';
export type AggFuncName = 'sum' | 'avg' | 'min' | 'max' | 'count' | 'first' | 'last';
export type AggFunc<TData = any> = AggFuncName | ((params: AggFuncParams<TData>) => any);

// ---------------------------------------------------------------- params

export interface BaseParams<TData = any> {
  api: GridApi<TData>;
  context: any;
}

export interface ColumnParams<TData = any> extends BaseParams<TData> {
  colDef: ColDef<TData>;
  column: Column;
}

export interface CellParams<TData = any, TValue = any> extends ColumnParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
  value: TValue;
}

export interface ValueGetterParams<TData = any> extends ColumnParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
  /** Read the value of another column for the same row. */
  getValue: (colKey: string) => any;
}

export interface ValueFormatterParams<TData = any, TValue = any> extends ColumnParams<TData> {
  node: RowNode<TData> | null;
  data: TData | undefined;
  value: TValue;
}

export interface ValueSetterParams<TData = any, TValue = any> extends CellParams<TData, TValue> {
  /** The row's data object: always present when a value is set. */
  data: TData;
  oldValue: TValue;
  newValue: TValue;
}

export type ValueParserParams<TData = any, TValue = any> = ValueSetterParams<TData, TValue>;

export interface CellRendererParams<TData = any, TValue = any> extends CellParams<TData, TValue> {
  valueFormatted: string | null;
  rowIndex: number;
  eGridCell: HTMLElement;
  /** Set a new value for this cell (runs valueSetter / fires cellValueChanged). */
  setValue: (value: any) => void;
  /** Re-render this cell. */
  refreshCell: () => void;
  [extra: string]: any;
}

export interface CellClassParams<TData = any, TValue = any> extends CellParams<TData, TValue> {
  rowIndex: number;
}

export interface RowClassParams<TData = any> extends BaseParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
  rowIndex: number;
}

export interface RowHeightParams<TData = any> extends BaseParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
}

export interface EditableCallbackParams<TData = any> extends ColumnParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
}

export interface CellEditorParams<TData = any, TValue = any> extends CellParams<TData, TValue> {
  rowIndex: number;
  /** The key that started the edit (a printable character, 'Enter', 'F2', 'Backspace'...) or null. */
  eventKey: string | null;
  cellStartedEdit: boolean;
  eGridCell: HTMLElement;
  stopEditing: (cancel?: boolean) => void;
  parseValue: (value: any) => any;
  formatValue: (value: any) => string;
  /** Framework editors call this each time the edited value changes. */
  onValueChange?: (value: any) => void;
  [extra: string]: any;
}

export interface AggFuncParams<TData = any> extends BaseParams<TData> {
  values: any[];
  column: Column;
  colDef: ColDef<TData>;
  rowNode: RowNode<TData>;
}

export interface ColSpanParams<TData = any> extends ColumnParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
}

export interface TooltipParams<TData = any> extends ColumnParams<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
  value: any;
  valueFormatted: string | null;
}

export interface GetRowIdParams<TData = any> extends BaseParams<TData> {
  data: TData;
  level: number;
}

export interface IsRowSelectableParams<TData = any> {
  node: RowNode<TData>;
  data: TData | undefined;
}

export interface KeyboardEventParams<TData = any> extends CellParams<TData> {
  event: KeyboardEvent;
  editing: boolean;
}

// ---------------------------------------------------------------- components

export interface ICellRendererComp<TData = any> {
  init?(params: CellRendererParams<TData>): void;
  getGui(): HTMLElement;
  /** Return true if the component updated itself, false to have it re-created. */
  refresh?(params: CellRendererParams<TData>): boolean;
  destroy?(): void;
}

export type CellRendererFunc<TData = any> = (
  params: CellRendererParams<TData>
) => string | number | Node | null | undefined | void;

export interface ICellEditorComp<TData = any> {
  init?(params: CellEditorParams<TData>): void;
  getGui(): HTMLElement;
  afterGuiAttached?(): void;
  getValue(): any;
  isPopup?(): boolean;
  isCancelBeforeStart?(): boolean;
  isCancelAfterEnd?(): boolean;
  destroy?(): void;
}

/** A renderer/editor reference: a registered name, a function, a class, or a framework component. */
export type ComponentRef = string | Function | { new (): any } | object;

/**
 * Lets a framework wrapper (React, ...) render its own components inside grid cells.
 * Set internally by `huzkar-grid/react`; you do not normally provide this yourself.
 */
export interface FrameworkOverrides {
  isFrameworkComponent(comp: any): boolean;
  mount(comp: any, props: any, container: HTMLElement): { update(props: any): void; destroy(): void };
}

// ---------------------------------------------------------------- columns

export interface ColDef<TData = any, TValue = any> {
  /** Property of the row object to read the value from. Dot paths are supported: `address.city`. */
  field?: string;
  /** Unique id. Defaults to `field`. */
  colId?: string;
  headerName?: string;
  headerValueGetter?: (params: ColumnParams<TData>) => string;
  headerTooltip?: string;
  headerClass?: string | string[];
  /** One or more keys of `columnTypes` (plus the built-ins `numericColumn` and `rightAligned`). */
  type?: string | string[];
  cellDataType?: CellDataType | boolean;

  // sizing
  width?: number;
  initialWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  flex?: number;
  initialFlex?: number;
  resizable?: boolean;
  suppressSizeToFit?: boolean;
  suppressAutoSize?: boolean;

  // visibility / position
  hide?: boolean;
  initialHide?: boolean;
  lockVisible?: boolean;
  pinned?: boolean | 'left' | 'right' | null;
  initialPinned?: boolean | 'left' | 'right' | null;
  lockPinned?: boolean;
  lockPosition?: boolean | 'left' | 'right';
  suppressMovable?: boolean;

  // sorting
  sortable?: boolean;
  sort?: SortDirection;
  initialSort?: SortDirection;
  sortIndex?: number | null;
  initialSortIndex?: number | null;
  sortingOrder?: SortDirection[];
  comparator?: (a: any, b: any, nodeA: RowNode<TData>, nodeB: RowNode<TData>, isDescending: boolean) => number;

  // filtering
  /** `true`, or one of `'text' | 'number' | 'date' | 'set'` (the `hz…ColumnFilter` / `ag…ColumnFilter` names also work). */
  filter?: boolean | string;
  filterParams?: FilterParams;
  floatingFilter?: boolean;
  filterValueGetter?: (params: ValueGetterParams<TData>) => any;
  getQuickFilterText?: (params: CellParams<TData>) => string;
  suppressHeaderMenuButton?: boolean;
  suppressHeaderFilterButton?: boolean;

  // values
  valueGetter?: (params: ValueGetterParams<TData>) => any;
  valueFormatter?: (params: ValueFormatterParams<TData, TValue>) => string;
  valueSetter?: (params: ValueSetterParams<TData, TValue>) => boolean | void;
  valueParser?: (params: ValueParserParams<TData, TValue>) => any;
  equals?: (a: any, b: any) => boolean;

  // rendering
  cellRenderer?: ComponentRef | CellRendererFunc<TData>;
  cellRendererParams?: any;
  cellRendererSelector?: (params: CellRendererParams<TData>) => { component?: ComponentRef; params?: any } | undefined;
  cellStyle?: Record<string, any> | ((params: CellClassParams<TData>) => Record<string, any> | null | undefined);
  cellClass?: string | string[] | ((params: CellClassParams<TData>) => string | string[] | null | undefined);
  cellClassRules?: Record<string, (params: CellClassParams<TData>) => boolean>;
  autoHeight?: boolean;
  wrapText?: boolean;
  wrapHeaderText?: boolean;
  colSpan?: (params: ColSpanParams<TData>) => number;
  tooltipField?: string;
  tooltipValueGetter?: (params: TooltipParams<TData>) => string | null | undefined;

  // editing
  editable?: boolean | ((params: EditableCallbackParams<TData>) => boolean);
  cellEditor?: ComponentRef;
  cellEditorParams?: any;
  cellEditorPopup?: boolean;
  singleClickEdit?: boolean;

  // selection
  checkboxSelection?: boolean | ((params: CellParams<TData>) => boolean);
  headerCheckboxSelection?: boolean;
  headerCheckboxSelectionFilteredOnly?: boolean;
  headerCheckboxSelectionCurrentPageOnly?: boolean;

  // grouping / aggregation
  rowGroup?: boolean;
  initialRowGroup?: boolean;
  rowGroupIndex?: number | null;
  enableRowGroup?: boolean;
  aggFunc?: AggFunc<TData> | null;
  initialAggFunc?: AggFunc<TData> | null;

  // keyboard
  suppressNavigable?: boolean | ((params: CellParams<TData>) => boolean);
  suppressKeyboardEvent?: (params: KeyboardEventParams<TData>) => boolean;
  suppressPaste?: boolean;

  // per-column events
  onCellClicked?: (event: CellClickedEvent<TData>) => void;
  onCellDoubleClicked?: (event: CellClickedEvent<TData>) => void;
  onCellContextMenu?: (event: CellClickedEvent<TData>) => void;
  onCellValueChanged?: (event: CellValueChangedEvent<TData>) => void;
}

export interface ColGroupDef<TData = any> {
  headerName?: string;
  groupId?: string;
  headerClass?: string | string[];
  headerTooltip?: string;
  children: (ColDef<TData> | ColGroupDef<TData>)[];
}

export interface ColumnState {
  colId: string;
  width?: number;
  hide?: boolean | null;
  pinned?: boolean | 'left' | 'right' | null;
  sort?: SortDirection;
  sortIndex?: number | null;
  flex?: number | null;
  rowGroup?: boolean | null;
  rowGroupIndex?: number | null;
  aggFunc?: AggFunc | null;
}

export interface ApplyColumnStateParams {
  state?: ColumnState[];
  /** Also apply the order of `state`. */
  applyOrder?: boolean;
  /** Applied to every column that is not listed in `state`. */
  defaultState?: Omit<ColumnState, 'colId'>;
}

// ---------------------------------------------------------------- filters

export interface FilterParams {
  /** Custom date comparator: return 0 if equal, <0 if the cell is before the filter date, >0 if after. */
  comparator?: (filterDate: Date, cellValue: any) => number;
  caseSensitive?: boolean;
  textFormatter?: (value: string) => string;
  /** Operators offered in the filter panel. */
  filterOptions?: string[];
  defaultOption?: string;
  /** Debounce of the filter inputs in ms (default 250). */
  debounceMs?: number;
  /** Set filter: fixed list of values, instead of the values found in the data. */
  values?: any[];
  /** Maximum number of conditions in the panel: 1 or 2 (default 2). */
  maxNumConditions?: number;
  [extra: string]: any;
}

export interface SimpleFilterCondition {
  filterType?: 'text' | 'number' | 'date';
  type: string;
  filter?: any;
  filterTo?: any;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface CombinedFilterModel {
  filterType?: 'text' | 'number' | 'date';
  operator: 'AND' | 'OR';
  conditions: SimpleFilterCondition[];
}

export interface SetFilterModel {
  filterType: 'set';
  values: (string | null)[];
}

export type ColumnFilterModel = SimpleFilterCondition | CombinedFilterModel | SetFilterModel;
export type FilterModel = Record<string, ColumnFilterModel>;

// ---------------------------------------------------------------- selection

export interface RowSelectionOptions<TData = any> {
  mode: 'singleRow' | 'multiRow';
  /** Show a checkbox column (default true). */
  checkboxes?: boolean;
  /** Show the select-all checkbox in the header (default true for multiRow). */
  headerCheckbox?: boolean;
  /** Select a row by clicking it (default false). */
  enableClickSelection?: boolean;
  /** Plain clicks toggle rows without holding Ctrl (multiRow). */
  enableSelectionWithoutKeys?: boolean;
  isRowSelectable?: (node: RowNode<TData>) => boolean;
  /** What the header checkbox selects (default 'all'). */
  selectAll?: 'all' | 'filtered' | 'currentPage';
}

export interface CellRange {
  startRow: number;
  endRow: number;
  columns: Column[];
}

// ---------------------------------------------------------------- menus / export

export interface MenuItemDef {
  name: string;
  action?: () => void;
  /** HTML string or element for the icon slot. */
  icon?: string | HTMLElement;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  subMenu?: (MenuItemDef | string)[];
  cssClasses?: string[];
  tooltip?: string;
}

export interface GetContextMenuItemsParams<TData = any> extends BaseParams<TData> {
  node: RowNode<TData> | null;
  column: Column | null;
  value: any;
  defaultItems: string[];
}

export interface GetMainMenuItemsParams<TData = any> extends BaseParams<TData> {
  column: Column;
  defaultItems: string[];
}

export interface ExportParams<TData = any> {
  fileName?: string;
  /** Ids of the columns to export. Default: the displayed columns. */
  columnKeys?: string[];
  /** Export every column, including hidden ones. */
  allColumns?: boolean;
  onlySelected?: boolean;
  skipColumnHeaders?: boolean;
  skipRowGroups?: boolean;
  skipPinnedTop?: boolean;
  skipPinnedBottom?: boolean;
  processCellCallback?: (params: {
    value: any;
    node: RowNode<TData>;
    column: Column;
    api: GridApi<TData>;
    context: any;
  }) => any;
  processHeaderCallback?: (params: { column: Column; api: GridApi<TData>; context: any }) => string;
}

export interface CsvExportParams<TData = any> extends ExportParams<TData> {
  columnSeparator?: string;
  /** Do not write the UTF-8 byte order mark (it makes Excel read accents correctly). */
  suppressBom?: boolean;
}

export interface ExcelExportParams<TData = any> extends ExportParams<TData> {
  sheetName?: string;
  /** Freeze the header row (default true). */
  freezeHeader?: boolean;
  /** Add Excel's filter buttons to the header row (default true). */
  autoFilter?: boolean;
}

// ---------------------------------------------------------------- events

export interface GridEvent<TData = any> extends BaseParams<TData> {
  type: string;
}

export interface RowEvent<TData = any> extends GridEvent<TData> {
  node: RowNode<TData>;
  data: TData | undefined;
  rowIndex: number | null;
  rowPinned: RowPinned;
  event?: Event | null;
}

export interface CellClickedEvent<TData = any> extends RowEvent<TData> {
  column: Column;
  colDef: ColDef<TData>;
  value: any;
}

export interface CellValueChangedEvent<TData = any> extends CellClickedEvent<TData> {
  oldValue: any;
  newValue: any;
  source: string;
}

export interface CellKeyDownEvent<TData = any> extends CellClickedEvent<TData> {
  event: KeyboardEvent;
}

export interface ColumnEvent<TData = any> extends GridEvent<TData> {
  column: Column | null;
  columns: Column[];
  source: string;
  finished?: boolean;
}

export interface SelectionChangedEvent<TData = any> extends GridEvent<TData> {
  source: string;
}

export interface FilterChangedEvent<TData = any> extends GridEvent<TData> {
  source: string;
  columns: Column[];
}

export interface PaginationChangedEvent<TData = any> extends GridEvent<TData> {
  newPage: boolean;
  newPageSize: boolean;
}

export interface RowGroupOpenedEvent<TData = any> extends RowEvent<TData> {
  expanded: boolean;
}

export interface GetDetailRowDataParams<TData = any> {
  node: RowNode<TData>;
  data: TData;
  successCallback: (rows: any[]) => void;
}

export interface DetailCellRendererParams<TData = any> {
  detailGridOptions?: GridOptions<any>;
  getDetailRowData?: (params: GetDetailRowDataParams<TData>) => void;
  [extra: string]: any;
}

export interface RowTransaction<TData = any> {
  add?: TData[];
  addIndex?: number;
  update?: TData[];
  remove?: TData[];
}

export interface RowTransactionResult<TData = any> {
  add: RowNode<TData>[];
  update: RowNode<TData>[];
  remove: RowNode<TData>[];
}

// ---------------------------------------------------------------- grid options

export interface GridOptions<TData = any> {
  // columns
  columnDefs?: (ColDef<TData> | ColGroupDef<TData>)[] | null;
  defaultColDef?: ColDef<TData>;
  columnTypes?: Record<string, ColDef<TData>>;
  autoGroupColumnDef?: ColDef<TData>;
  /** Keep the user's column order when `columnDefs` is set again. */
  maintainColumnOrder?: boolean;
  suppressMovableColumns?: boolean;

  // data
  rowData?: TData[] | null;
  getRowId?: (params: GetRowIdParams<TData>) => string | number;
  pinnedTopRowData?: any[];
  pinnedBottomRowData?: any[];
  /** Passed to every callback as `params.context`. */
  context?: any;

  // look
  /** `'light'` (default), `'dark'`, `'auto'` (follows the OS), or your own class name. */
  theme?: string | object;
  /** `'standard'` (default) or `'compact'`. */
  density?: 'standard' | 'compact';
  /** Draw vertical lines between cells. */
  columnBorders?: boolean;
  rowHeight?: number;
  getRowHeight?: (params: RowHeightParams<TData>) => number | undefined | null;
  headerHeight?: number;
  groupHeaderHeight?: number;
  floatingFiltersHeight?: number;
  domLayout?: DomLayout;
  animateRows?: boolean;
  rowClass?: string | string[];
  getRowClass?: (params: RowClassParams<TData>) => string | string[] | undefined | null;
  rowClassRules?: Record<string, (params: RowClassParams<TData>) => boolean>;
  rowStyle?: Record<string, any>;
  getRowStyle?: (params: RowClassParams<TData>) => Record<string, any> | undefined | null;
  /** Inject the stylesheet automatically (default true). Set false if you import `huzkar-grid/styles.css` yourself. */
  injectStyles?: boolean;
  /** Name of the grid for screen readers (default "Data grid"). */
  ariaLabel?: string;
  /** Translate or replace the grid's own texts. */
  localeText?: Record<string, string>;
  tooltipShowDelay?: number;

  // virtualisation
  rowBuffer?: number;
  suppressRowVirtualisation?: boolean;
  suppressColumnVirtualisation?: boolean;

  // sorting
  multiSortKey?: 'ctrl' | 'shift';
  suppressMultiSort?: boolean;
  alwaysMultiSort?: boolean;

  // filtering
  quickFilterText?: string;
  isExternalFilterPresent?: () => boolean;
  doesExternalFilterPass?: (node: RowNode<TData>) => boolean;

  // pagination
  pagination?: boolean;
  paginationPageSize?: number;
  /** Page sizes offered in the pagination bar, or false to hide the selector. */
  paginationPageSizeSelector?: number[] | boolean;
  suppressPaginationPanel?: boolean;

  // selection
  rowSelection?: 'single' | 'multiple' | RowSelectionOptions<TData>;
  suppressRowClickSelection?: boolean;
  rowMultiSelectWithClick?: boolean;
  isRowSelectable?: (node: RowNode<TData>) => boolean;
  /** Select ranges of cells with the mouse or Shift+arrows. */
  cellSelection?: boolean;
  /** Alias of `cellSelection`. */
  enableRangeSelection?: boolean;
  suppressCellFocus?: boolean;
  enableCellTextSelection?: boolean;

  // editing
  singleClickEdit?: boolean;
  stopEditingWhenCellsLoseFocus?: boolean;
  undoRedoCellEditing?: boolean;
  undoRedoCellEditingLimit?: number;
  enterNavigatesVerticallyAfterEdit?: boolean;

  // clipboard
  copyHeadersToClipboard?: boolean;
  suppressClipboardPaste?: boolean;

  // grouping / tree / master-detail
  groupDisplayType?: 'singleColumn' | 'groupRows';
  /** How many levels are open at the start: 0 (default) none, -1 all. */
  groupDefaultExpanded?: number;
  isGroupOpenByDefault?: (params: { rowNode: RowNode<TData>; key: any; level: number; field: string | null }) => boolean;
  /** Show a totals row for each group. */
  groupTotalRow?: 'top' | 'bottom';
  /** Show a totals row for the whole grid. */
  grandTotalRow?: 'top' | 'bottom' | 'pinnedTop' | 'pinnedBottom';
  suppressAggFuncInHeader?: boolean;
  treeData?: boolean;
  getDataPath?: (data: TData) => string[];
  masterDetail?: boolean;
  isRowMaster?: (data: TData) => boolean;
  detailCellRenderer?: ComponentRef;
  detailCellRendererParams?: DetailCellRendererParams<TData> | ((params: any) => DetailCellRendererParams<TData>);
  detailRowHeight?: number;
  detailRowAutoHeight?: boolean;
  isFullWidthRow?: (params: { rowNode: RowNode<TData> }) => boolean;
  fullWidthCellRenderer?: ComponentRef;
  fullWidthCellRendererParams?: any;

  // overlays
  loading?: boolean;
  overlayLoadingTemplate?: string;
  overlayNoRowsTemplate?: string;
  loadingOverlayComponent?: ComponentRef;
  noRowsOverlayComponent?: ComponentRef;
  suppressNoRowsOverlay?: boolean;

  // menus / status bar
  suppressContextMenu?: boolean;
  allowContextMenuWithControlKey?: boolean;
  getContextMenuItems?: (params: GetContextMenuItemsParams<TData>) => (string | MenuItemDef)[];
  getMainMenuItems?: (params: GetMainMenuItemsParams<TData>) => (string | MenuItemDef)[];
  /** Show row counts and range aggregation under the grid. */
  statusBar?: boolean | object;

  // export
  defaultCsvExportParams?: CsvExportParams<TData>;
  defaultExcelExportParams?: ExcelExportParams<TData>;

  /** Named renderers and editors that column definitions can refer to by string. */
  components?: Record<string, any>;
  /** @internal set by framework wrappers */
  frameworkOverrides?: FrameworkOverrides;

  // events
  onGridReady?: (event: GridEvent<TData>) => void;
  onFirstDataRendered?: (event: GridEvent<TData>) => void;
  onGridPreDestroyed?: (event: GridEvent<TData>) => void;
  onModelUpdated?: (event: GridEvent<TData>) => void;
  onRowDataUpdated?: (event: GridEvent<TData>) => void;
  onGridSizeChanged?: (event: GridEvent<TData>) => void;
  onBodyScroll?: (event: GridEvent<TData> & { top: number; left: number; direction: 'vertical' | 'horizontal' }) => void;
  onCellClicked?: (event: CellClickedEvent<TData>) => void;
  onCellDoubleClicked?: (event: CellClickedEvent<TData>) => void;
  onCellContextMenu?: (event: CellClickedEvent<TData>) => void;
  onCellKeyDown?: (event: CellKeyDownEvent<TData>) => void;
  onCellFocused?: (event: GridEvent<TData> & { rowIndex: number | null; column: Column | null }) => void;
  onCellValueChanged?: (event: CellValueChangedEvent<TData>) => void;
  onCellEditingStarted?: (event: CellClickedEvent<TData>) => void;
  onCellEditingStopped?: (event: CellValueChangedEvent<TData> & { valueChanged: boolean }) => void;
  onRowClicked?: (event: RowEvent<TData>) => void;
  onRowDoubleClicked?: (event: RowEvent<TData>) => void;
  onRowSelected?: (event: RowEvent<TData>) => void;
  onSelectionChanged?: (event: SelectionChangedEvent<TData>) => void;
  onCellSelectionChanged?: (event: GridEvent<TData>) => void;
  onRangeSelectionChanged?: (event: GridEvent<TData>) => void;
  onSortChanged?: (event: ColumnEvent<TData>) => void;
  onFilterChanged?: (event: FilterChangedEvent<TData>) => void;
  onColumnResized?: (event: ColumnEvent<TData>) => void;
  onColumnMoved?: (event: ColumnEvent<TData>) => void;
  onColumnPinned?: (event: ColumnEvent<TData>) => void;
  onColumnVisible?: (event: ColumnEvent<TData>) => void;
  onColumnRowGroupChanged?: (event: ColumnEvent<TData>) => void;
  onDisplayedColumnsChanged?: (event: GridEvent<TData>) => void;
  onPaginationChanged?: (event: PaginationChangedEvent<TData>) => void;
  onRowGroupOpened?: (event: RowGroupOpenedEvent<TData>) => void;

  /** Options this version does not know are stored and ignored, so migrating code keeps working. */
  [unknownOption: string]: any;
}

// ---------------------------------------------------------------- api

export interface GridApi<TData = any> {
  // options
  getGridOption<K extends keyof GridOptions<TData>>(key: K): GridOptions<TData>[K];
  setGridOption<K extends keyof GridOptions<TData>>(key: K, value: GridOptions<TData>[K]): void;
  updateGridOptions(options: Partial<GridOptions<TData>>): void;

  // events
  addEventListener(type: string, listener: (event: any) => void): void;
  removeEventListener(type: string, listener: (event: any) => void): void;

  // rows
  getRowNode(id: string | number): RowNode<TData> | undefined;
  forEachNode(callback: (node: RowNode<TData>, index: number) => void): void;
  forEachLeafNode(callback: (node: RowNode<TData>, index: number) => void): void;
  forEachNodeAfterFilter(callback: (node: RowNode<TData>, index: number) => void): void;
  forEachNodeAfterFilterAndSort(callback: (node: RowNode<TData>, index: number) => void): void;
  getDisplayedRowCount(): number;
  getDisplayedRowAtIndex(index: number): RowNode<TData> | undefined;
  getPinnedTopRow(index: number): RowNode<TData> | undefined;
  getPinnedBottomRow(index: number): RowNode<TData> | undefined;
  getPinnedTopRowCount(): number;
  getPinnedBottomRowCount(): number;
  applyTransaction(transaction: RowTransaction<TData>): RowTransactionResult<TData>;
  refreshCells(params?: { rowNodes?: RowNode<TData>[]; columns?: (string | Column)[]; force?: boolean }): void;
  redrawRows(params?: { rowNodes?: RowNode<TData>[] }): void;
  refreshClientSideRowModel(step?: 'group' | 'filter' | 'aggregate' | 'sort' | 'map'): void;
  getCellValue(params: { rowNode: RowNode<TData>; colKey: string | Column; useFormatter?: boolean }): any;
  resetRowHeights(): void;
  onRowHeightChanged(): void;

  // selection
  getSelectedRows(): TData[];
  getSelectedNodes(): RowNode<TData>[];
  selectAll(source?: 'all' | 'filtered' | 'currentPage'): void;
  deselectAll(): void;
  setNodesSelected(params: { nodes: RowNode<TData>[]; newValue: boolean }): void;

  // cell ranges
  getCellRanges(): CellRange[];
  addCellRange(params: { rowStartIndex: number; rowEndIndex: number; columnStart?: string | Column; columnEnd?: string | Column; columns?: (string | Column)[] }): void;
  clearCellSelection(): void;
  clearRangeSelection(): void;

  // columns
  getColumn(key: string | Column): Column | null;
  getColumns(): Column[];
  getColumnDefs(): (ColDef<TData> | ColGroupDef<TData>)[];
  getAllDisplayedColumns(): Column[];
  getAllGridColumns(): Column[];
  getColumnState(): ColumnState[];
  applyColumnState(params: ApplyColumnStateParams): boolean;
  resetColumnState(): void;
  setColumnsVisible(keys: (string | Column)[], visible: boolean): void;
  setColumnsPinned(keys: (string | Column)[], pinned: boolean | 'left' | 'right' | null): void;
  setColumnWidths(widths: { key: string | Column; newWidth: number }[], finished?: boolean): void;
  moveColumns(keys: (string | Column)[], toIndex: number): void;
  autoSizeColumns(keys: (string | Column)[], skipHeader?: boolean): void;
  autoSizeAllColumns(skipHeader?: boolean): void;
  sizeColumnsToFit(): void;
  setRowGroupColumns(keys: (string | Column)[]): void;
  getRowGroupColumns(): Column[];
  showColumnChooser(): void;

  // filter
  getFilterModel(): FilterModel;
  setFilterModel(model: FilterModel | null): void;
  getColumnFilterModel(key: string | Column): ColumnFilterModel | null;
  setColumnFilterModel(key: string | Column, model: ColumnFilterModel | null): void;
  isAnyFilterPresent(): boolean;
  isColumnFilterPresent(): boolean;
  onFilterChanged(): void;
  showColumnFilter(key: string | Column): void;

  // editing
  startEditingCell(params: { rowIndex: number; colKey: string | Column; key?: string }): void;
  stopEditing(cancel?: boolean): void;
  getEditingCells(): { rowIndex: number; column: Column }[];
  undoCellEditing(): void;
  redoCellEditing(): void;
  getCurrentUndoSize(): number;
  getCurrentRedoSize(): number;

  // focus / scrolling
  getFocusedCell(): { rowIndex: number; column: Column } | null;
  setFocusedCell(rowIndex: number, colKey: string | Column): void;
  clearFocusedCell(): void;
  ensureIndexVisible(index: number, position?: 'top' | 'middle' | 'bottom' | null): void;
  ensureNodeVisible(node: RowNode<TData>, position?: 'top' | 'middle' | 'bottom' | null): void;
  ensureColumnVisible(key: string | Column): void;

  // groups / master-detail
  expandAll(): void;
  collapseAll(): void;
  setRowNodeExpanded(node: RowNode<TData>, expanded: boolean): void;
  getDetailGridInfo(id: string): { id: string; api: GridApi<any> } | undefined;
  forEachDetailGridInfo(callback: (info: { id: string; api: GridApi<any> }, index: number) => void): void;

  // pagination
  paginationGetCurrentPage(): number;
  paginationGetTotalPages(): number;
  paginationGetPageSize(): number;
  paginationGetRowCount(): number;
  paginationGoToPage(page: number): void;
  paginationGoToNextPage(): void;
  paginationGoToPreviousPage(): void;
  paginationGoToFirstPage(): void;
  paginationGoToLastPage(): void;

  // overlays
  showLoadingOverlay(): void;
  showNoRowsOverlay(): void;
  hideOverlay(): void;

  // clipboard / export
  copyToClipboard(params?: { includeHeaders?: boolean }): void;
  copySelectedRowsToClipboard(params?: { includeHeaders?: boolean }): void;
  getDataAsCsv(params?: CsvExportParams<TData>): string;
  exportDataAsCsv(params?: CsvExportParams<TData>): void;
  getDataAsExcel(params?: ExcelExportParams<TData>): Promise<Blob>;
  exportDataAsExcel(params?: ExcelExportParams<TData>): Promise<void>;

  hidePopupMenu(): void;
  isDestroyed(): boolean;
  destroy(): void;
}
