import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ColDef, ICellRendererComp } from 'huzkar-grid';
import { HuzkarGridReact, type HuzkarGridReactRef } from 'huzkar-grid/react';
import { collectExport, toXlsx } from '../src/core/exporter';
import { parseTsv } from '../src/core/interaction';
import type { Grid } from '../src/core/grid';
import { cleanup, make, people, shown, unzip, type Person } from './helpers';

afterEach(cleanup);

const cols: ColDef<Person>[] = [
  { field: 'id', width: 80 },
  { field: 'name', width: 150 },
  { field: 'country' },
  { field: 'salary', valueFormatter: (p) => (p.value == null ? '' : `$${p.value}`) },
];

const cellText = (root: Element, rowId: string, colId: string): string | null =>
  root.querySelector(`.hz-row[row-id="${rowId}"] [col-id="${colId}"]`)?.textContent ?? null;

describe('rendering', () => {
  it('draws headers, rows and formatted values', () => {
    const api = make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id) });
    const root = document.querySelector('.hz-grid')!;
    expect(root.getAttribute('role')).toBe('grid');
    const headers = Array.from(root.querySelectorAll('.hz-header-cell .hz-header-text')).map((e) => e.textContent);
    expect(headers).toEqual(['Id', 'Name', 'Country', 'Salary']);
    expect(root.querySelectorAll('.hz-rows > .hz-row').length).toBe(6);
    expect(cellText(root, '2', 'salary')).toBe('$900');
    expect(cellText(root, '4', 'salary')).toBe('');
    expect(api.getDisplayedRowCount()).toBe(6);
  });

  it('only keeps rows near the viewport in the DOM', () => {
    const rows = Array.from({ length: 5000 }, (_, i) => ({ id: i }));
    make<{ id: number }>({ columnDefs: [{ field: 'id' }], rowData: rows });
    // jsdom has no layout, so the viewport is empty: only the buffer rows are drawn
    expect(document.querySelectorAll('.hz-rows > .hz-row').length).toBeLessThan(30);
  });

  it('renders functions, HTML strings and class components', () => {
    class Badge implements ICellRendererComp {
      private el = document.createElement('b');
      init(p: any): void {
        this.el.textContent = `#${p.value}`;
      }
      getGui(): HTMLElement {
        return this.el;
      }
    }
    make({
      columnDefs: [
        { field: 'id', cellRenderer: Badge },
        { field: 'name', cellRenderer: (p: any) => `<i>${p.value}</i>` },
        {
          field: 'country',
          cellRenderer: (p: any) => {
            const s = document.createElement('span');
            s.className = 'flag';
            s.textContent = p.value;
            return s;
          },
        },
        { field: 'active', cellRenderer: 'named' },
      ],
      components: { named: (p: any) => (p.value ? 'yes' : 'no') },
      rowData: people(),
      getRowId: (p) => String(p.data.id),
    });
    const root = document.querySelector('.hz-grid')!;
    expect(root.querySelector('.hz-row[row-id="1"] [col-id="id"] b')!.textContent).toBe('#1');
    expect(root.querySelector('.hz-row[row-id="1"] [col-id="name"] i')!.textContent).toBe('Ali Khan');
    expect(root.querySelector('.hz-row[row-id="2"] [col-id="country"] .flag')!.textContent).toBe('Germany');
    expect(cellText(root, '2', 'active')).toBe('no');
  });

  it('applies cell and row classes and styles', () => {
    make({
      columnDefs: [
        {
          field: 'salary',
          cellClass: 'money',
          cellClassRules: { high: (p) => p.value > 1000 },
          cellStyle: (p) => (p.value == null ? { color: 'red' } : null),
        },
      ],
      rowData: people(),
      getRowId: (p) => String(p.data.id),
      getRowClass: (p) => (p.data?.active ? 'is-active' : undefined),
      rowClassRules: { german: (p) => p.data?.country === 'Germany' },
    });
    const root = document.querySelector('.hz-grid')!;
    const cell5 = root.querySelector('.hz-row[row-id="5"] [col-id="salary"]') as HTMLElement;
    expect(cell5.classList.contains('money')).toBe(true);
    expect(cell5.classList.contains('high')).toBe(true);
    expect((root.querySelector('.hz-row[row-id="4"] [col-id="salary"]') as HTMLElement).style.color).toBe('red');
    expect(root.querySelector('.hz-row[row-id="1"]')!.classList.contains('is-active')).toBe(true);
    expect(root.querySelector('.hz-row[row-id="5"]')!.classList.contains('german')).toBe(true);
  });

  it('shows the loading and the no-rows overlays', () => {
    const api = make({ columnDefs: cols });
    const overlay = document.querySelector('.hz-overlay') as HTMLElement;
    expect(overlay.textContent).toContain('Loading');
    api.setGridOption('rowData', []);
    expect(overlay.textContent).toContain('No rows');
    api.setGridOption('rowData', people());
    expect(overlay.style.display).toBe('none');
    api.setGridOption('quickFilterText', 'zzzz');
    expect(overlay.textContent).toContain('No rows match');
  });

  it('draws column groups and pinned rows', () => {
    make({
      columnDefs: [
        { headerName: 'Who', children: [{ field: 'id' }, { field: 'name' }] },
        { field: 'salary' },
      ],
      rowData: people(),
      pinnedBottomRowData: [{ name: 'Total', salary: 4400 }],
    });
    const root = document.querySelector('.hz-grid')!;
    const groups = Array.from(root.querySelectorAll('.hz-header-group')).map((e) => e.textContent);
    expect(groups).toEqual(['Who', '']);
    expect(root.querySelector('.hz-pinned-bottom [col-id="name"]')!.textContent).toBe('Total');
  });
});

describe('selection', () => {
  it('selects with checkboxes and reports the rows', () => {
    const onSelectionChanged = vi.fn();
    const api = make({
      columnDefs: cols,
      rowData: people(),
      getRowId: (p) => String(p.data.id),
      rowSelection: { mode: 'multiRow' },
      onSelectionChanged,
    });
    const root = document.querySelector('.hz-grid')!;
    (root.querySelector('.hz-row[row-id="2"] input.hz-row-checkbox') as HTMLInputElement).click();
    (root.querySelector('.hz-row[row-id="5"] input.hz-row-checkbox') as HTMLInputElement).click();
    expect(api.getSelectedRows().map((r) => r.id)).toEqual([2, 5]);
    expect(root.querySelector('.hz-row[row-id="2"]')!.classList.contains('hz-row-selected')).toBe(true);
    expect(onSelectionChanged).toHaveBeenCalledTimes(2);
    const all = root.querySelector('.hz-header-checkbox') as HTMLInputElement;
    expect(all.indeterminate).toBe(true);
    all.click();
    expect(api.getSelectedRows().length).toBe(6);
    api.deselectAll();
    expect(api.getSelectedNodes().length).toBe(0);
  });

  it('single mode keeps one row; clicks select when enabled', () => {
    const api = make({
      columnDefs: cols,
      rowData: people(),
      getRowId: (p) => String(p.data.id),
      rowSelection: { mode: 'singleRow', checkboxes: false, enableClickSelection: true },
    });
    const root = document.querySelector('.hz-grid')!;
    (root.querySelector('.hz-row[row-id="1"] [col-id="name"]') as HTMLElement).click();
    (root.querySelector('.hz-row[row-id="3"] [col-id="name"]') as HTMLElement).click();
    expect(api.getSelectedRows().map((r) => r.id)).toEqual([3]);
  });

  it('respects isRowSelectable and the legacy string option', () => {
    const api = make({
      columnDefs: [{ field: 'name', checkboxSelection: true, headerCheckboxSelection: true }],
      rowData: people(),
      getRowId: (p) => String(p.data.id),
      rowSelection: 'multiple',
      isRowSelectable: (node) => node.data!.country !== 'Japan',
    });
    api.selectAll();
    expect(api.getSelectedRows().length).toBe(5);
    expect((document.querySelector('.hz-row[row-id="4"] input.hz-row-checkbox') as HTMLInputElement).disabled).toBe(true);
  });
});

describe('editing', () => {
  it('writes values through parser and setter and fires the event', () => {
    const changed = vi.fn();
    const api = make({
      columnDefs: [
        { field: 'name', editable: true },
        { field: 'salary', editable: true, valueParser: (p) => Number(String(p.newValue).replace(/[^0-9.-]/g, '')) },
        {
          field: 'country',
          editable: (p) => p.data?.country !== 'Japan',
          valueSetter: (p) => {
            if (!p.newValue) return false;
            p.data.country = String(p.newValue).toUpperCase();
            return true;
          },
        },
      ],
      rowData: people(),
      getRowId: (p) => String(p.data.id),
      onCellValueChanged: changed,
    });
    const node = api.getRowNode('1')!;
    expect(node.setDataValue('salary', '$1,250', 'edit')).toBe(true);
    expect(node.data!.salary).toBe(1250);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0][0].oldValue).toBe(500);
    expect(node.setDataValue('salary', 1250)).toBe(false); // unchanged
    expect(node.setDataValue('country', '')).toBe(false); // refused by the setter
    expect(node.setDataValue('country', 'spain')).toBe(true);
    expect(node.data!.country).toBe('SPAIN');
    expect(cellText(document.querySelector('.hz-grid')!, '1', 'country')).toBe('SPAIN');
  });

  it('edits in place with the keyboard', () => {
    const api = make({
      columnDefs: [{ field: 'name', editable: true }, { field: 'salary', editable: true, cellDataType: 'number' }],
      rowData: people(),
      getRowId: (p) => String(p.data.id),
    });
    api.startEditingCell({ rowIndex: 0, colKey: 'name' });
    const input = document.querySelector('.hz-cell-editing input') as HTMLInputElement;
    expect(input.value).toBe('Ali Khan');
    input.value = 'Ali K.';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(api.getRowNode('1')!.data!.name).toBe('Ali K.');
    expect(api.getEditingCells().length).toBe(0);

    api.startEditingCell({ rowIndex: 1, colKey: 'salary' });
    const num = document.querySelector('.hz-cell-editing input') as HTMLInputElement;
    expect(num.type).toBe('number');
    num.value = '42';
    num.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(api.getRowNode('2')!.data!.salary).toBe(900); // Escape cancels
  });

  it('undoes and redoes', () => {
    const api = make({
      columnDefs: [{ field: 'name', editable: true }],
      rowData: people(),
      getRowId: (p) => String(p.data.id),
      undoRedoCellEditing: true,
    });
    const node = api.getRowNode('1')!;
    node.setDataValue('name', 'First', 'edit');
    node.setDataValue('name', 'Second', 'edit');
    expect(api.getCurrentUndoSize()).toBe(2);
    api.undoCellEditing();
    expect(node.data!.name).toBe('First');
    api.undoCellEditing();
    expect(node.data!.name).toBe('Ali Khan');
    api.redoCellEditing();
    expect(node.data!.name).toBe('First');
  });

  it('parses text copied from a spreadsheet', () => {
    expect(parseTsv('a\tb\n1\t2\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
    expect(parseTsv('"line one\nline two"\t"say ""hi"""')).toEqual([['line one\nline two', 'say "hi"']]);
  });
});

describe('columns', () => {
  it('reads, applies and resets column state', () => {
    const api = make({ columnDefs: cols, rowData: people() });
    api.setColumnWidths([{ key: 'name', newWidth: 300 }]);
    api.setColumnsPinned(['salary'], 'left');
    api.setColumnsVisible(['country'], false);
    api.moveColumns(['id'], 3);
    const state = api.getColumnState();
    expect(state.map((s) => s.colId)).toEqual(['name', 'country', 'salary', 'id']);
    expect(state.find((s) => s.colId === 'name')!.width).toBe(300);
    expect(api.getAllDisplayedColumns().map((c) => c.getColId())).toEqual(['salary', 'name', 'id']);

    api.resetColumnState();
    expect(api.getAllDisplayedColumns().map((c) => c.getColId())).toEqual(['id', 'name', 'country', 'salary']);
    api.applyColumnState({ state, applyOrder: true });
    expect(api.getAllDisplayedColumns().map((c) => c.getColId())).toEqual(['salary', 'name', 'id']);
    expect(api.getColumn('name')!.getActualWidth()).toBe(300);
  });

  it('keeps what the user did when the same definitions are set again', () => {
    const api = make({ columnDefs: cols, rowData: people() });
    api.setColumnWidths([{ key: 'name', newWidth: 222 }]);
    api.moveColumns(['salary'], 0);
    api.setGridOption('columnDefs', cols.map((c) => ({ ...c })));
    expect(api.getColumn('name')!.getActualWidth()).toBe(222);
    expect(api.getAllDisplayedColumns()[0].getColId()).toBe('salary');
    // a changed definition does win
    api.setGridOption('columnDefs', cols.map((c) => (c.field === 'name' ? { ...c, width: 99 } : { ...c })));
    expect(api.getColumn('name')!.getActualWidth()).toBe(99);
  });

  it('respects min and max widths', () => {
    const api = make({ columnDefs: [{ field: 'name', minWidth: 100, maxWidth: 200 }], rowData: people() });
    api.setColumnWidths([{ key: 'name', newWidth: 20 }]);
    expect(api.getColumn('name')!.getActualWidth()).toBe(100);
    api.setColumnWidths([{ key: 'name', newWidth: 900 }]);
    expect(api.getColumn('name')!.getActualWidth()).toBe(200);
  });

  it('sorts from a header click and cycles asc, desc, none', () => {
    const onSortChanged = vi.fn();
    const api = make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id), onSortChanged });
    const header = document.querySelector('.hz-header-cell[col-id="salary"]') as HTMLElement;
    header.click();
    expect(header.getAttribute('aria-sort')).toBe('ascending');
    expect(shown(api)[0]).toBe('4');
    header.click();
    expect(header.getAttribute('aria-sort')).toBe('descending');
    expect(shown(api)[0]).toBe('5');
    header.click();
    expect(header.getAttribute('aria-sort')).toBe('none');
    expect(onSortChanged).toHaveBeenCalledTimes(3);
  });
});

describe('export', () => {
  it('writes CSV with quoting and raw numbers', () => {
    const api = make({
      columnDefs: cols,
      rowData: [{ id: 1, name: 'Khan, "Ali"', country: 'Pakistan', dept: 'x', salary: 500, joined: '2020-01-01', active: true }],
    });
    expect(api.getDataAsCsv()).toBe('Id,Name,Country,Salary\r\n1,"Khan, ""Ali""",Pakistan,500');
    expect(api.getDataAsCsv({ columnKeys: ['name'], skipColumnHeaders: true })).toBe('"Khan, ""Ali"""');
  });

  it('exports the filtered and sorted rows, or only the selected ones', () => {
    const api = make({ columnDefs: cols, rowData: people(), getRowId: (p) => String(p.data.id), rowSelection: { mode: 'multiRow' } });
    api.applyColumnState({ state: [{ colId: 'salary', sort: 'desc' }] });
    api.setGridOption('quickFilterText', 'pakistan');
    const lines = api.getDataAsCsv({ columnKeys: ['id'] }).split('\r\n');
    expect(lines).toEqual(['Id', '6', '3', '1']);
    api.getRowNode('3')!.setSelected(true);
    expect(api.getDataAsCsv({ columnKeys: ['id'], onlySelected: true }).split('\r\n')).toEqual(['Id', '3']);
  });

  it('builds a valid xlsx file', async () => {
    const api = make({
      columnDefs: [
        { field: 'name' },
        { field: 'salary' },
        { field: 'active' },
        { colId: 'when', headerName: 'When', valueGetter: () => new Date(2024, 0, 15) },
      ],
      rowData: [{ id: 1, name: 'A & B <c>', country: 'x', dept: 'x', salary: 12.5, joined: '', active: true }],
    });
    const bytes = await toXlsx(collectExport(api as unknown as Grid, {}), { sheetName: 'People' });
    expect(Array.from(bytes.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const files = await unzip(bytes);
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ]);
    expect(files['xl/workbook.xml']).toContain('name="People"');
    const sheet = files['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain('<t xml:space="preserve">Name</t>');
    expect(sheet).toContain('A &amp; B &lt;c&gt;');
    expect(sheet).toContain('<c r="B2"><v>12.5</v></c>');
    expect(sheet).toContain('<c r="C2" t="b"><v>1</v></c>');
    expect(sheet).toContain('<c r="D2" s="3"><v>45306</v></c>'); // 15 Jan 2024 as an Excel date
    expect(sheet).toContain('<autoFilter ref="A1:D2"/>');
  });

  it('includes groups and totals in the export', () => {
    const api = make({
      columnDefs: [{ field: 'country', rowGroup: true, hide: true }, { field: 'name' }, { field: 'salary', aggFunc: 'sum' }],
      rowData: people(),
      grandTotalRow: 'bottom',
    });
    const lines = api.getDataAsCsv().split('\r\n');
    expect(lines[0]).toBe('Group,Name,sum(Salary)');
    expect(lines[1]).toBe('Pakistan,,2300');
    expect(lines[2]).toBe(',Ali Khan,500');
    expect(lines[lines.length - 1]).toBe('Total,,4400');
  });
});

describe('master-detail', () => {
  it('opens a detail grid under a master row', () => {
    const api = make<any>({
      columnDefs: [{ field: 'order', cellRenderer: 'hzGroupCellRenderer' }],
      rowData: [
        { order: 'A', lines: [{ sku: 'x' }, { sku: 'y' }] },
        { order: 'B', lines: [] },
      ],
      getRowId: (p) => p.data.order,
      masterDetail: true,
      isRowMaster: (d) => d.lines.length > 0,
      detailRowHeight: 200,
      detailCellRendererParams: {
        detailGridOptions: { columnDefs: [{ field: 'sku' }] },
        getDetailRowData: (p: any) => p.successCallback(p.data.lines),
      },
    });
    const root = document.querySelector('.hz-grid')!;
    expect(root.querySelectorAll('.hz-expander').length).toBe(1); // only A has lines
    api.getRowNode('A')!.setExpanded(true);
    expect(api.getDisplayedRowCount()).toBe(3);
    expect(api.getDisplayedRowAtIndex(1)!.detail).toBe(true);
    expect(api.getDisplayedRowAtIndex(1)!.rowHeight).toBe(200);
    const info = api.getDetailGridInfo('detail|A')!;
    expect(info.api.getDisplayedRowCount()).toBe(2);
    api.getRowNode('A')!.setExpanded(false);
    expect(api.getDisplayedRowCount()).toBe(2);
    expect(info.api.isDestroyed()).toBe(true);
  });
});

describe('events and lifecycle', () => {
  it('fires gridReady, firstDataRendered and custom listeners, then cleans up', () => {
    const ready = vi.fn();
    const first = vi.fn();
    const api = make({ columnDefs: cols, rowData: people(), onGridReady: ready, onFirstDataRendered: first });
    expect(ready).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledTimes(1);
    const filterListener = vi.fn();
    api.addEventListener('filterChanged', filterListener);
    api.setFilterModel({ name: { filterType: 'text', type: 'contains', filter: 'a' } });
    expect(filterListener).toHaveBeenCalledTimes(1);
    api.removeEventListener('filterChanged', filterListener);
    api.setFilterModel(null);
    expect(filterListener).toHaveBeenCalledTimes(1);
    api.destroy();
    expect(api.isDestroyed()).toBe(true);
    expect(document.querySelector('.hz-grid')).toBeNull();
  });

  it('adds its stylesheet once', () => {
    make({ columnDefs: cols, rowData: people() });
    make({ columnDefs: cols, rowData: people() });
    expect(document.querySelectorAll('style[data-huzkar-grid]').length).toBe(1);
  });
});

describe('react wrapper', () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  it('renders, shows React cell renderers and follows prop changes', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const ref: { current: HuzkarGridReactRef<Person> | null } = { current: null };
    let setRows: (rows: Person[]) => void = () => undefined;

    const Tag = (p: { value: string }) => createElement('em', { className: 'tag' }, p.value);
    const columns: ColDef<Person>[] = [{ field: 'id' }, { field: 'name', cellRenderer: Tag }];

    function App() {
      const [rows, set] = useState(people());
      setRows = set;
      return createElement(HuzkarGridReact<Person>, {
        ref: (r: HuzkarGridReactRef<Person> | null) => (ref.current = r),
        rowData: rows,
        columnDefs: columns,
        getRowId: (p: any) => String(p.data.id),
      } as any);
    }

    await act(async () => {
      root.render(createElement(App));
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(ref.current!.api!.getDisplayedRowCount()).toBe(6);
    expect(host.querySelector('.hz-row[row-id="1"] .tag')!.textContent).toBe('Ali Khan');

    await act(async () => {
      setRows(people().slice(0, 2).map((p) => (p.id === 1 ? { ...p, name: 'Renamed' } : p)));
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(ref.current!.api!.getDisplayedRowCount()).toBe(2);
    expect(host.querySelector('.hz-row[row-id="1"] .tag')!.textContent).toBe('Renamed');

    await act(async () => {
      root.unmount();
    });
    expect(host.querySelector('.hz-grid')).toBeNull();
  });
});
