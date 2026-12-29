import type { Grid } from './grid';
import type { Column } from './columns';
import type { RowNode } from './rowModel';
import type { CellEditorParams, ICellEditorComp } from './types';
import type { PopupHandle } from './popups';
import { createEditor } from './components';
import { clamp, dateToIso, h, isInteractive } from './utils';

export interface CellPos {
  /** Index among the displayed rows; -1 means the header. */
  rowIndex: number;
  col: Column;
}

// ---------------------------------------------------------------- keyboard navigation

export class NavService {
  focus: CellPos | null = null;

  constructor(private grid: Grid) {}

  setFocus(rowIndex: number, col: Column, opts: { scroll?: boolean } = {}): void {
    const g = this.grid;
    if (g.options.suppressCellFocus) return;
    const prev = this.focus;
    const same = !!prev && prev.rowIndex === rowIndex && prev.col === col;
    this.focus = { rowIndex, col };
    if (opts.scroll) {
      if (rowIndex >= 0) g.ensureIndexVisible(rowIndex);
      g.ensureColumnVisible(col);
    }
    if (same) return;
    g.rows.updateFocus();
    g.header.updateFocus();
    g.emit('cellFocused', { rowIndex: rowIndex < 0 ? null : rowIndex, column: col });
  }

  clear(): void {
    if (!this.focus) return;
    this.focus = null;
    this.grid.rows.updateFocus();
    this.grid.header.updateFocus();
  }

  isFocused(node: RowNode, col: Column): boolean {
    const f = this.focus;
    return !!f && f.col === col && node.rowPinned === null && node.rowIndex === f.rowIndex;
  }

  /** Keep the focus on an existing cell after rows or columns changed. */
  validate(): void {
    const f = this.focus;
    if (!f) return;
    const g = this.grid;
    const n = g.rowModel.displayed.length;
    if (g.columns.displayed.indexOf(f.col) < 0 || (n === 0 && f.rowIndex >= 0)) {
      this.focus = null;
      return;
    }
    if (f.rowIndex >= n) f.rowIndex = n - 1;
  }

  onKeyDown(e: KeyboardEvent): void {
    const g = this.grid;
    const o = g.options;
    if (e.defaultPrevented || g.edit.active) return;
    const target = e.target as HTMLElement;
    // keys typed in a nested grid or in a control (filter input, button in a cell...) are not ours
    if (target.closest && target.closest('.hz-grid') !== g.eRoot) return;
    if (target !== g.eRoot && isInteractive(target)) return;
    const key = e.key;
    const ctrl = e.ctrlKey || e.metaKey;

    if (ctrl && !e.altKey) {
      const k = key.toLowerCase();
      if (k === 'c') {
        g.clipboard.copy();
        e.preventDefault();
        return;
      }
      if (k === 'a') {
        if (g.ranges.enabled()) g.clipboard.selectAllCells();
        else if (g.selection.cfg.mode === 'multi') g.selection.selectAll(undefined, 'keyboard');
        else return;
        e.preventDefault();
        return;
      }
      if (o.undoRedoCellEditing && (k === 'z' || k === 'y')) {
        if (k === 'y' || e.shiftKey) g.edit.redo();
        else g.edit.undo();
        e.preventDefault();
        return;
      }
    }

    const cols = g.columns.displayed;
    const rows = g.rowModel.displayed;
    if (!cols.length || o.suppressCellFocus) return;
    const f = this.focus;
    if (!f) {
      const navKey = key.indexOf('Arrow') === 0 || key === 'Home' || key === 'End' || key === 'PageDown' || key === 'PageUp';
      if (!navKey) return;
      this.setFocus(rows.length ? 0 : -1, cols[0], { scroll: true });
      this.afterMove(false, null);
      e.preventDefault();
      return;
    }
    if (f.rowIndex < 0) {
      this.headerKey(e, f);
      return;
    }
    const node = rows[f.rowIndex];
    if (!node) return;
    const col = f.col;
    const def = col.colDef;
    if (def.suppressKeyboardEvent && def.suppressKeyboardEvent({ ...g.cellParams(col, node), event: e, editing: false })) return;
    g.emitCell('cellKeyDown', node, col, e);
    const ci = Math.max(0, cols.indexOf(col));

    switch (key) {
      case 'ArrowDown':
        this.move(1, 0, e.shiftKey, ctrl);
        break;
      case 'ArrowUp':
        this.move(-1, 0, e.shiftKey, ctrl);
        break;
      case 'ArrowLeft':
        this.move(0, -1, e.shiftKey, ctrl);
        break;
      case 'ArrowRight':
        this.move(0, 1, e.shiftKey, ctrl);
        break;
      case 'Home':
        this.moveTo(ctrl ? 0 : f.rowIndex, 0, e.shiftKey);
        break;
      case 'End':
        this.moveTo(ctrl ? rows.length - 1 : f.rowIndex, cols.length - 1, e.shiftKey);
        break;
      case 'PageDown':
        this.moveTo(f.rowIndex + g.visibleRowCount(), ci, e.shiftKey);
        break;
      case 'PageUp':
        this.moveTo(f.rowIndex - g.visibleRowCount(), ci, e.shiftKey);
        break;
      case 'Tab': {
        const next = this.tabTarget(f, e.shiftKey ? -1 : 1);
        if (!next) return; // leave the grid
        this.setFocus(next.rowIndex, next.col, { scroll: true });
        this.afterMove(false, null);
        break;
      }
      case 'Enter':
        if (g.edit.start(node, col, 'Enter')) break;
        if (node.isExpandable()) {
          node.setExpanded(!node.expanded);
          break;
        }
        return;
      case 'F2':
        if (!g.edit.start(node, col, 'F2')) return;
        break;
      case ' ':
        if (g.selection.cfg.mode && !node.footer && !node.detail) {
          g.selection.setNodes([node], g.selection.stateOf(node) !== true, { source: 'keyboard' });
          break;
        }
        if (node.isExpandable()) {
          node.setExpanded(!node.expanded);
          break;
        }
        return;
      case 'Escape':
        if (g.ranges.isEmpty()) return;
        g.ranges.clear();
        break;
      case 'Delete':
        if (!g.clipboard.clearCells()) return;
        break;
      case 'Backspace':
        if (!g.edit.start(node, col, 'Backspace')) return;
        break;
      default:
        if (key.length === 1 && !ctrl && !e.altKey && g.edit.start(node, col, key)) break;
        return;
    }
    e.preventDefault();
  }

  private headerKey(e: KeyboardEvent, f: CellPos): void {
    const g = this.grid;
    const cols = g.columns.displayed;
    const ci = Math.max(0, cols.indexOf(f.col));
    switch (e.key) {
      case 'ArrowLeft':
        this.setFocus(-1, cols[clamp(ci - 1, 0, cols.length - 1)], { scroll: true });
        break;
      case 'ArrowRight':
        this.setFocus(-1, cols[clamp(ci + 1, 0, cols.length - 1)], { scroll: true });
        break;
      case 'ArrowDown':
        if (!g.rowModel.displayed.length) return;
        this.setFocus(0, f.col, { scroll: true });
        this.afterMove(false, null);
        break;
      case 'Enter':
      case ' ':
        if (e.ctrlKey || e.metaKey || e.altKey) g.menus.showColumnMenu(f.col, g.header.cellElement(f.col));
        else g.sortFromHeader(f.col, e.shiftKey);
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  move(dr: number, dc: number, extend = false, jump = false): void {
    const g = this.grid;
    const f = this.focus;
    if (!f) return;
    const cols = g.columns.displayed;
    const rows = g.rowModel.displayed;
    const n = rows.length;
    let r = f.rowIndex;
    let ci = Math.max(0, cols.indexOf(f.col));
    if (dr) {
      if (jump) r = dr > 0 ? n - 1 : 0;
      else {
        r += dr;
        while (r >= 0 && r < n && rows[r].detail) r += dr; // detail rows are not cells
      }
      if (r < 0) {
        if (!extend) {
          g.ranges.clear();
          this.setFocus(-1, cols[ci], { scroll: true });
        }
        return;
      }
      if (r >= n) return;
    }
    if (dc) ci = jump ? (dc > 0 ? cols.length - 1 : 0) : clamp(ci + dc, 0, cols.length - 1);
    this.moveTo(r, ci, extend);
  }

  moveTo(rowIndex: number, colIndex: number, extend = false): void {
    const g = this.grid;
    const cols = g.columns.displayed;
    const n = g.rowModel.displayed.length;
    if (!n || !cols.length) return;
    const from = this.focus;
    this.setFocus(clamp(rowIndex, 0, n - 1), cols[clamp(colIndex, 0, cols.length - 1)], { scroll: true });
    this.afterMove(extend, from);
  }

  private afterMove(extend: boolean, from: CellPos | null): void {
    const g = this.grid;
    const f = this.focus;
    if (!f || f.rowIndex < 0 || !g.ranges.enabled()) return;
    if (extend) {
      if (g.ranges.isEmpty() && from && from.rowIndex >= 0) g.ranges.start(from.rowIndex, from.col);
      g.ranges.extendTo(f.rowIndex, f.col);
    } else {
      g.ranges.start(f.rowIndex, f.col);
    }
  }

  private tabTarget(f: CellPos, dir: number): CellPos | null {
    const g = this.grid;
    const cols = g.columns.displayed;
    const rows = g.rowModel.displayed;
    let r = f.rowIndex;
    let ci = cols.indexOf(f.col) + dir;
    if (ci < 0) {
      r -= 1;
      ci = cols.length - 1;
    } else if (ci >= cols.length) {
      r += 1;
      ci = 0;
    }
    while (r >= 0 && r < rows.length && rows[r].detail) r += dir;
    if (r < 0 || r >= rows.length) return null;
    return { rowIndex: r, col: cols[ci] };
  }
}

// ---------------------------------------------------------------- editing

interface ActiveEdit {
  node: RowNode;
  col: Column;
  editor: ICellEditorComp;
  gui: HTMLElement;
  popup: PopupHandle | null;
  oldValue: any;
}

interface Change {
  node: RowNode;
  col: Column;
  oldValue: any;
  newValue: any;
}

export class EditService {
  active: ActiveEdit | null = null;
  private undoStack: Change[][] = [];
  private redoStack: Change[][] = [];
  private batchBuf: Change[] | null = null;
  private replaying = false;
  private escapePressed = false;

  constructor(private grid: Grid) {}

  isInlineEditing(node: RowNode, col: Column): boolean {
    const a = this.active;
    return !!a && !a.popup && a.node === node && a.col === col;
  }

  start(node: RowNode, col: Column, key: string | null = null): boolean {
    const g = this.grid;
    if (this.active) this.stop(false);
    if (node.footer || node.detail || (node.group && (node.data === undefined || node.data === null))) return false;
    if (!g.isCellEditable(col, node)) return false;
    const def = col.colDef;

    // booleans have no editor: the key or click toggles them
    if (g.isBooleanColumn(col) && def.cellEditor == null) {
      if (key !== null && key !== 'Enter' && key !== 'F2' && key !== ' ') return false;
      g.setCellValue(node, col, !g.getValue(col, node), 'edit');
      return true;
    }

    if (node.rowPinned === null && node.rowIndex !== null) {
      g.ensureIndexVisible(node.rowIndex);
      g.ensureColumnVisible(col);
    }
    const cc = g.rows.getCell(node, col);
    if (!cc) return false;
    const editor = createEditor(g, def);
    if (!editor) return false;

    const value = g.getValue(col, node);
    const params: CellEditorParams = {
      ...g.cellParams(col, node),
      rowIndex: node.rowIndex ?? -1,
      eventKey: key,
      cellStartedEdit: true,
      eGridCell: cc.el,
      stopEditing: (cancel?: boolean) => {
        this.stop(!!cancel);
        g.focusRoot();
      },
      parseValue: (v: any) => (def.valueParser ? def.valueParser({ ...g.cellParams(col, node), oldValue: value, newValue: v }) : v),
      formatValue: (v: any) => g.formatValue(col, node, v) ?? (v === null || v === undefined ? '' : String(v)),
      ...(typeof def.cellEditorParams === 'function' ? def.cellEditorParams(g.cellParams(col, node)) : def.cellEditorParams || {}),
    };
    editor.init?.(params);
    if (editor.isCancelBeforeStart?.()) {
      editor.destroy?.();
      return false;
    }
    const gui = editor.getGui();
    const isPopup = !!def.cellEditorPopup || !!editor.isPopup?.();
    const active: ActiveEdit = { node, col, editor, gui, popup: null, oldValue: value };
    this.active = active;
    this.escapePressed = false;
    document.addEventListener('keydown', this.trackEscape, true);

    if (isPopup) {
      const box = h('div', 'hz-editor-popup');
      box.appendChild(gui);
      active.popup = g.popups.show(box, {
        anchor: cc.el,
        side: 'cover',
        label: g.columns.getHeaderName(col),
        onClose: () => {
          if (this.active === active && active.popup) {
            active.popup = null;
            this.stop(this.escapePressed);
          }
        },
      });
    } else {
      g.rows.emptyCell(cc);
      cc.el.classList.add('hz-cell-editing');
      cc.el.appendChild(gui);
    }
    gui.addEventListener('keydown', this.onEditorKey);
    gui.addEventListener('focusout', this.onFocusOut);
    editor.afterGuiAttached?.();
    g.emitCell('cellEditingStarted', node, col, null);
    return true;
  }

  private trackEscape = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') this.escapePressed = true;
  };

  private onEditorKey = (e: KeyboardEvent): void => {
    const g = this.grid;
    const a = this.active;
    if (!a) return;
    const inTextArea = (e.target as HTMLElement).tagName === 'TEXTAREA';
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.stop(true);
      g.focusRoot();
    } else if (e.key === 'Enter' && !(inTextArea && e.shiftKey)) {
      e.preventDefault();
      e.stopPropagation();
      this.stop(false);
      g.focusRoot();
      if (g.options.enterNavigatesVerticallyAfterEdit) g.nav.move(e.shiftKey ? -1 : 1, 0);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      this.stop(false);
      g.focusRoot();
      this.editNext(a.node, a.col, e.shiftKey ? -1 : 1);
    }
  };

  private onFocusOut = (): void => {
    const a = this.active;
    if (!a || !this.grid.options.stopEditingWhenCellsLoseFocus) return;
    setTimeout(() => {
      if (this.active !== a) return;
      const el = document.activeElement;
      if (a.gui.contains(el) || (a.popup && a.popup.el.contains(el))) return;
      this.stop(false);
    }, 0);
  };

  /** After Tab: move to the next editable cell and edit it. */
  private editNext(node: RowNode, col: Column, dir: number): void {
    const g = this.grid;
    const cols = g.columns.displayed;
    const rows = g.rowModel.displayed;
    if (node.rowIndex === null) return;
    let r = node.rowIndex;
    let ci = cols.indexOf(col);
    for (let guard = 0; guard < 5000; guard++) {
      ci += dir;
      if (ci < 0) {
        r -= 1;
        ci = cols.length - 1;
      } else if (ci >= cols.length) {
        r += 1;
        ci = 0;
      }
      if (r < 0 || r >= rows.length) return;
      const n = rows[r];
      if (n.detail || n.footer) continue;
      if (g.isCellEditable(cols[ci], n) && !g.isBooleanColumn(cols[ci])) {
        g.nav.setFocus(r, cols[ci], { scroll: true });
        this.start(n, cols[ci], null);
        return;
      }
    }
  }

  stop(cancel = false): boolean {
    const g = this.grid;
    const a = this.active;
    if (!a) return false;
    this.active = null;
    document.removeEventListener('keydown', this.trackEscape, true);
    a.gui.removeEventListener('keydown', this.onEditorKey);
    a.gui.removeEventListener('focusout', this.onFocusOut);
    let changed = false;
    if (!cancel && !a.editor.isCancelAfterEnd?.()) {
      changed = g.setCellValue(a.node, a.col, a.editor.getValue(), 'edit');
    }
    a.editor.destroy?.();
    if (a.popup) {
      const p = a.popup;
      a.popup = null;
      p.close();
    }
    const cc = g.rows.getCell(a.node, a.col);
    if (cc) g.rows.fillCell(cc);
    const newValue = g.getValue(a.col, a.node);
    g.emit('cellEditingStopped', {
      node: a.node,
      data: a.node.data,
      column: a.col,
      colDef: a.col.colDef,
      rowIndex: a.node.rowIndex,
      rowPinned: a.node.rowPinned,
      value: newValue,
      oldValue: a.oldValue,
      newValue,
      valueChanged: changed,
    });
    return true;
  }

  // -------- undo / redo

  record(change: Change): void {
    const o = this.grid.options;
    if (!o.undoRedoCellEditing || this.replaying) return;
    if (this.batchBuf) {
      this.batchBuf.push(change);
      return;
    }
    this.push([change]);
  }

  private push(batch: Change[]): void {
    this.undoStack.push(batch);
    this.redoStack = [];
    const limit = this.grid.options.undoRedoCellEditingLimit ?? 50;
    while (this.undoStack.length > limit) this.undoStack.shift();
  }

  /** Group the value changes made inside `fn` into one undo step. */
  batch(fn: () => void): void {
    if (this.batchBuf) {
      fn();
      return;
    }
    this.batchBuf = [];
    try {
      fn();
    } finally {
      const b = this.batchBuf;
      this.batchBuf = null;
      if (b.length && this.grid.options.undoRedoCellEditing) this.push(b);
    }
  }

  undo(): void {
    const b = this.undoStack.pop();
    if (!b) return;
    this.replaying = true;
    for (let i = b.length - 1; i >= 0; i--) this.grid.setCellValue(b[i].node, b[i].col, b[i].oldValue, 'undo');
    this.replaying = false;
    this.redoStack.push(b);
  }

  redo(): void {
    const b = this.redoStack.pop();
    if (!b) return;
    this.replaying = true;
    for (const c of b) this.grid.setCellValue(c.node, c.col, c.newValue, 'redo');
    this.replaying = false;
    this.undoStack.push(b);
  }

  undoSize(): number {
    return this.undoStack.length;
  }

  redoSize(): number {
    return this.redoStack.length;
  }

  clearHistory(): void {
    this.undoStack = [];
    this.redoStack = [];
  }
}

// ---------------------------------------------------------------- clipboard

function clipText(v: any): string {
  if (v === null || v === undefined) return '';
  let s: string;
  if (v instanceof Date) {
    s = v.getHours() || v.getMinutes() || v.getSeconds() ? v.toISOString() : dateToIso(v);
  } else s = String(v);
  // a tab or a line break inside a cell would shift the columns when pasted
  if (/[\t\n\r"]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

/** Parse tab-separated text (as copied from Excel or from this grid) into rows of cells. */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === '\t') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export class ClipboardService {
  constructor(private grid: Grid) {}

  /** Copy the selected cell ranges, else the selected rows, else the focused cell. */
  copy(includeHeaders?: boolean): void {
    const g = this.grid;
    const headers = includeHeaders ?? !!g.options.copyHeadersToClipboard;
    const ranges = g.ranges.normalized();
    const rows = g.rowModel.displayed;
    let text = '';
    if (ranges.length && g.ranges.cellCount() > 1) {
      text = ranges
        .map((r) => {
          const lines: string[] = [];
          if (headers) lines.push(r.cols.map((c) => clipText(g.columns.getHeaderName(c))).join('\t'));
          for (let i = r.top; i <= r.bottom; i++) {
            const node = rows[i];
            if (!node || node.detail) continue;
            lines.push(r.cols.map((c) => clipText(g.exportValue(c, node))).join('\t'));
          }
          return lines.join('\n');
        })
        .join('\n');
    } else if (g.selection.count() > 0 && !(ranges.length && g.nav.focus)) {
      text = this.rowsText(g.selection.getSelectedNodes(), headers);
    } else {
      const f = g.nav.focus;
      const node = f && f.rowIndex >= 0 ? rows[f.rowIndex] : null;
      if (!f || !node) return;
      text = (headers ? clipText(g.columns.getHeaderName(f.col)) + '\n' : '') + clipText(g.exportValue(f.col, node));
    }
    this.write(text);
  }

  copySelectedRows(includeHeaders?: boolean): void {
    const g = this.grid;
    this.write(this.rowsText(g.selection.getSelectedNodes(), includeHeaders ?? !!g.options.copyHeadersToClipboard));
  }

  private rowsText(nodes: RowNode[], headers: boolean): string {
    const g = this.grid;
    const cols = g.columns.displayed.filter((c) => c.auto !== 'selection');
    const lines: string[] = [];
    if (headers) lines.push(cols.map((c) => clipText(g.columns.getHeaderName(c))).join('\t'));
    for (const n of nodes) lines.push(cols.map((c) => clipText(g.exportValue(c, n))).join('\t'));
    return lines.join('\n');
  }

  private write(text: string): void {
    const fallback = (): void => {
      const ta = h('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        /* nothing more to try */
      }
      ta.remove();
      this.grid.focusRoot();
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(fallback);
    } else fallback();
  }

  selectAllCells(): void {
    const g = this.grid;
    const cols = g.columns.displayed.filter((c) => c.auto !== 'selection');
    const n = g.rowModel.displayed.length;
    if (!cols.length || !n) return;
    g.ranges.set([{ startRow: 0, endRow: n - 1, startCol: cols[0], endCol: cols[cols.length - 1] }]);
  }

  onPaste(e: ClipboardEvent): void {
    const g = this.grid;
    if (g.options.suppressClipboardPaste || g.edit.active) return;
    const target = e.target as HTMLElement;
    if (target !== g.eRoot && isInteractive(target)) return;
    if (target.closest && target.closest('.hz-grid') !== g.eRoot) return;
    const f = g.nav.focus;
    const text = e.clipboardData?.getData('text/plain');
    if (!f || f.rowIndex < 0 || !text) return;
    e.preventDefault();
    const data = parseTsv(text);
    if (!data.length) return;
    const cols = g.columns.displayed;
    const rows = g.rowModel.displayed;
    const ranges = g.ranges.normalized();
    g.edit.batch(() => {
      if (data.length === 1 && data[0].length === 1 && g.ranges.cellCount() > 1) {
        // one value pasted over a range fills the range
        for (const r of ranges) {
          for (let i = r.top; i <= r.bottom; i++) for (const c of r.cols) this.pasteCell(rows[i], c, data[0][0]);
        }
        return;
      }
      const startCol = cols.indexOf(f.col);
      data.forEach((line, i) => {
        const node = rows[f.rowIndex + i];
        if (!node) return;
        line.forEach((val, j) => {
          const col = cols[startCol + j];
          if (col) this.pasteCell(node, col, val);
        });
      });
    });
  }

  private pasteCell(node: RowNode | undefined, col: Column, text: string): void {
    const g = this.grid;
    if (!node || node.detail || node.footer || col.colDef.suppressPaste) return;
    if (!g.isCellEditable(col, node)) return;
    g.setCellValue(node, col, text, 'paste');
  }

  /** Delete key: empty the editable cells of the ranges (or the focused cell). */
  clearCells(): boolean {
    const g = this.grid;
    const rows = g.rowModel.displayed;
    const targets: [RowNode, Column][] = [];
    const ranges = g.ranges.normalized();
    if (ranges.length) {
      for (const r of ranges) for (let i = r.top; i <= r.bottom; i++) for (const c of r.cols) if (rows[i]) targets.push([rows[i], c]);
    } else {
      const f = g.nav.focus;
      if (f && f.rowIndex >= 0 && rows[f.rowIndex]) targets.push([rows[f.rowIndex], f.col]);
    }
    let any = false;
    g.edit.batch(() => {
      for (const [node, col] of targets) {
        if (node.detail || node.footer || !g.isCellEditable(col, node)) continue;
        if (g.setCellValue(node, col, null, 'delete')) any = true;
      }
    });
    return any;
  }
}
