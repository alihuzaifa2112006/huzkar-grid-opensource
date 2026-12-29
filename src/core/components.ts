import type { Grid } from './grid';
import type { CellEditorParams, CellRendererParams, ColDef, ICellEditorComp, ICellRendererComp } from './types';
import type { RowNode } from './rowModel';
import { dateToIso, h, icon, toDate } from './utils';
import { ICONS } from './icons';

export interface ComponentHandle {
  /** Returns true when the component updated itself in place. */
  refresh(params: any): boolean;
  destroy(): void;
}

export const isClassComponent = (c: any): boolean =>
  typeof c === 'function' && !!c.prototype && typeof c.prototype.getGui === 'function';

/** `hzTextCellEditor`, `agTextCellEditor` and `textCellEditor` all mean the same built-in. */
export function canonicalName(name: string): string {
  const n = name.replace(/^(huzkar|hz|ag)(?=[A-Z])/, '');
  return n.charAt(0).toLowerCase() + n.slice(1);
}

// ---------------------------------------------------------------- cell renderers

/** Expand/collapse chevron, indentation and label for groups, tree nodes and master rows. */
export class GroupCellRenderer implements ICellRendererComp {
  private el!: HTMLElement;
  private inner: ComponentHandle | null = null;

  init(params: CellRendererParams): void {
    this.el = h('span', 'hz-group-cell');
    this.build(params);
  }

  getGui(): HTMLElement {
    return this.el;
  }

  refresh(params: CellRendererParams): boolean {
    this.inner?.destroy();
    this.inner = null;
    this.el.textContent = '';
    this.build(params);
    return true;
  }

  destroy(): void {
    this.inner?.destroy();
  }

  private build(p: CellRendererParams): void {
    const grid = p.api as unknown as Grid;
    const node = p.node;
    const o = grid.options;
    const isAuto = p.column.auto === 'group';
    const hierarchical = isAuto || !!o.treeData;
    let showChevron = false;
    if (!node.footer && !node.detail) {
      // a group or tree parent opens its children; a master row opens its detail
      if (node.group && hierarchical) showChevron = node.isExpandable();
      else if (node.master && !node.group) showChevron = !isAuto || !grid.hasExplicitMasterColumn();
    }

    this.el.style.paddingLeft = hierarchical ? `${node.level * 18}px` : '';
    if (showChevron) {
      this.el.appendChild(createExpander(grid, node));
    } else {
      this.el.appendChild(h('span', 'hz-expander-gap'));
    }
    if (p.checkbox && grid.selection.cfg.mode) this.el.appendChild(grid.selection.createCheckbox(node));

    const value = h('span', 'hz-group-value');
    this.el.appendChild(value);

    if (node.footer) {
      const label = node.sibling === grid.rowModel.root ? '' : ' ' + grid.groupKeyText(node);
      value.textContent = grid.t('total', 'Total') + label;
      value.classList.add('hz-group-total');
      return;
    }
    const pureGroup = node.group && isAuto && !o.treeData;
    if (pureGroup) {
      value.textContent = grid.groupKeyText(node);
    } else if (p.innerRenderer) {
      const comp = resolveComponent(grid, p.innerRenderer, 'renderer');
      if (comp) this.inner = mountComponent(grid, comp, { ...p, ...(p.innerRendererParams || {}) }, value);
    } else {
      value.textContent = p.valueFormatted ?? (p.value === null || p.value === undefined ? '' : String(p.value));
    }
    if (node.group && hierarchical && !p.suppressCount && node.allLeafChildren && node.allLeafChildren.length) {
      this.el.appendChild(h('span', 'hz-group-count', `(${node.allLeafChildren.length})`));
    }
  }
}

/** The button that opens and closes a group, a tree parent or a master row. */
export function createExpander(grid: Grid, node: RowNode): HTMLButtonElement {
  const btn = h('button', 'hz-expander');
  btn.type = 'button';
  btn.setAttribute('aria-expanded', String(node.expanded));
  btn.setAttribute('aria-label', node.expanded ? grid.t('collapseRow', 'Collapse row') : grid.t('expandRow', 'Expand row'));
  btn.appendChild(icon(node.expanded ? ICONS.chevronDown : ICONS.chevronRight));
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    node.setExpanded(!node.expanded);
  });
  btn.addEventListener('dblclick', (e) => e.stopPropagation());
  return btn;
}

/** Shows a boolean as a checkbox; when the cell is editable the checkbox edits it. */
export class CheckboxCellRenderer implements ICellRendererComp {
  private box!: HTMLInputElement;
  private params!: CellRendererParams;

  init(params: CellRendererParams): void {
    this.box = h('input', 'hz-checkbox hz-cell-checkbox');
    this.box.type = 'checkbox';
    this.box.addEventListener('change', () => this.params.setValue(this.box.checked));
    this.box.addEventListener('dblclick', (e) => e.stopPropagation());
    this.apply(params);
  }

  private apply(params: CellRendererParams): void {
    this.params = params;
    const grid = params.api as unknown as Grid;
    this.box.checked = !!params.value;
    this.box.disabled = !grid.isCellEditable(params.column, params.node);
    this.box.setAttribute('aria-label', grid.columns.getHeaderName(params.column) || grid.t('cellValue', 'Value'));
  }

  getGui(): HTMLElement {
    return this.box;
  }

  refresh(params: CellRendererParams): boolean {
    this.apply(params);
    return true;
  }
}

const RENDERERS: Record<string, any> = {
  groupCellRenderer: GroupCellRenderer,
  checkboxCellRenderer: CheckboxCellRenderer,
};

// ---------------------------------------------------------------- cell editors

abstract class InputEditor implements ICellEditorComp {
  protected input!: HTMLInputElement;
  protected params!: CellEditorParams;
  protected selectAll = true;

  protected abstract inputType(): string;
  protected abstract startValue(params: CellEditorParams): string;

  init(params: CellEditorParams): void {
    this.params = params;
    const input = (this.input = h('input', 'hz-cell-input'));
    input.type = this.inputType();
    const grid = params.api as unknown as Grid;
    input.setAttribute('aria-label', grid.columns.getHeaderName(params.column) || grid.t('editCell', 'Edit'));
    const key = params.eventKey;
    if (key && key.length === 1 && this.acceptsTyping()) {
      input.value = key;
      this.selectAll = false;
    } else if (key === 'Backspace' || key === 'Delete') {
      input.value = '';
    } else {
      input.value = this.startValue(params);
    }
    if (params.maxLength) input.maxLength = params.maxLength;
  }

  protected acceptsTyping(): boolean {
    return true;
  }

  getGui(): HTMLElement {
    return this.input;
  }

  afterGuiAttached(): void {
    this.input.focus({ preventScroll: true });
    if (this.selectAll) this.input.select?.();
    else {
      try {
        const n = this.input.value.length;
        this.input.setSelectionRange(n, n);
      } catch {
        /* number/date inputs have no caret api */
      }
    }
  }

  abstract getValue(): any;
}

export class TextCellEditor extends InputEditor {
  protected inputType(): string {
    return 'text';
  }
  protected startValue(p: CellEditorParams): string {
    return p.value === null || p.value === undefined ? '' : p.useFormatter ? p.formatValue(p.value) : String(p.value);
  }
  getValue(): any {
    const text = this.input.value;
    // keep numbers as numbers when a numeric cell is edited with the text editor
    if (typeof this.params.value === 'number' && !this.params.colDef.valueParser) {
      if (text.trim() === '') return null;
      const n = Number(text);
      return isNaN(n) ? text : n;
    }
    return text;
  }
}

export class NumberCellEditor extends InputEditor {
  protected inputType(): string {
    return 'number';
  }
  override init(params: CellEditorParams): void {
    super.init(params);
    this.input.step = params.step != null ? String(params.step) : 'any';
    if (params.min != null) this.input.min = String(params.min);
    if (params.max != null) this.input.max = String(params.max);
  }
  protected override acceptsTyping(): boolean {
    return /[0-9.\-]/.test(this.params.eventKey || '');
  }
  protected startValue(p: CellEditorParams): string {
    return p.value === null || p.value === undefined || isNaN(Number(p.value)) ? '' : String(p.value);
  }
  getValue(): any {
    const text = this.input.value;
    if (text === '') return null;
    let n = Number(text);
    if (isNaN(n)) return null;
    if (typeof this.params.precision === 'number') n = Number(n.toFixed(this.params.precision));
    return n;
  }
}

export class DateCellEditor extends InputEditor {
  protected inputType(): string {
    return 'date';
  }
  protected override acceptsTyping(): boolean {
    return false;
  }
  protected startValue(p: CellEditorParams): string {
    const d = toDate(p.value);
    return d ? dateToIso(d) : '';
  }
  protected asString(): boolean {
    return typeof this.params.value === 'string' || this.params.colDef.cellDataType === 'dateString';
  }
  getValue(): any {
    const text = this.input.value;
    if (!text) return null;
    return this.asString() ? text : toDate(text);
  }
}

export class DateStringCellEditor extends DateCellEditor {
  protected override asString(): boolean {
    return true;
  }
}

export class SelectCellEditor implements ICellEditorComp {
  private select!: HTMLSelectElement;
  private values: any[] = [];

  init(params: CellEditorParams): void {
    const grid = params.api as unknown as Grid;
    const select = (this.select = h('select', 'hz-cell-input hz-cell-select'));
    select.setAttribute('aria-label', grid.columns.getHeaderName(params.column) || grid.t('editCell', 'Edit'));
    const raw = typeof params.values === 'function' ? params.values(params) : params.values;
    this.values = Array.isArray(raw) ? raw : [];
    let found = false;
    this.values.forEach((v, i) => {
      const label = params.formatValue ? params.formatValue(v) : v === null || v === undefined ? '' : String(v);
      const opt = h('option', null, label === '' || label == null ? String(v ?? '') : label);
      opt.value = String(i);
      if (v === params.value || (v != null && params.value != null && String(v) === String(params.value))) {
        if (!found) opt.selected = true;
        found = true;
      }
      select.appendChild(opt);
    });
    if (!found) {
      const blank = h('option', null, '');
      blank.value = '-1';
      blank.selected = true;
      select.insertBefore(blank, select.firstChild);
    }
    // picking a value with the mouse commits straight away
    select.addEventListener('change', () => {
      if (!this.keyboard) params.stopEditing();
    });
    select.addEventListener('keydown', () => (this.keyboard = true));
    select.addEventListener('mousedown', () => (this.keyboard = false));
  }
  private keyboard = false;

  getGui(): HTMLElement {
    return this.select;
  }

  afterGuiAttached(): void {
    this.select.focus({ preventScroll: true });
  }

  getValue(): any {
    const i = Number(this.select.value);
    return i >= 0 ? this.values[i] : null;
  }
}

export class LargeTextCellEditor implements ICellEditorComp {
  private area!: HTMLTextAreaElement;

  init(params: CellEditorParams): void {
    const grid = params.api as unknown as Grid;
    const area = (this.area = h('textarea', 'hz-cell-input hz-cell-textarea'));
    area.rows = params.rows ?? 6;
    area.cols = params.cols ?? 44;
    if (params.maxLength) area.maxLength = params.maxLength;
    area.setAttribute('aria-label', grid.columns.getHeaderName(params.column) || grid.t('editCell', 'Edit'));
    const key = params.eventKey;
    area.value = key && key.length === 1 ? key : params.value === null || params.value === undefined ? '' : String(params.value);
  }

  getGui(): HTMLElement {
    return this.area;
  }

  afterGuiAttached(): void {
    this.area.focus({ preventScroll: true });
    const n = this.area.value.length;
    this.area.setSelectionRange(n, n);
  }

  getValue(): any {
    return this.area.value;
  }

  isPopup(): boolean {
    return true;
  }
}

const EDITORS: Record<string, any> = {
  textCellEditor: TextCellEditor,
  numberCellEditor: NumberCellEditor,
  dateCellEditor: DateCellEditor,
  dateStringCellEditor: DateStringCellEditor,
  selectCellEditor: SelectCellEditor,
  richSelectCellEditor: SelectCellEditor,
  largeTextCellEditor: LargeTextCellEditor,
};

export function defaultEditorFor(def: ColDef): any {
  switch (def.cellDataType) {
    case 'number':
      return NumberCellEditor;
    case 'date':
      return DateCellEditor;
    case 'dateString':
      return DateStringCellEditor;
    default:
      return TextCellEditor;
  }
}

// ---------------------------------------------------------------- resolution / mounting

const warned = new Set<string>();

export function resolveComponent(grid: Grid, ref: any, kind: 'renderer' | 'editor'): any {
  if (ref == null) return null;
  if (typeof ref !== 'string') return ref;
  const user = grid.options.components?.[ref];
  if (user) return user;
  const builtIn = (kind === 'renderer' ? RENDERERS : EDITORS)[canonicalName(ref)];
  if (builtIn) return builtIn;
  if (!warned.has(ref)) {
    warned.add(ref);
    console.warn(`[huzkar-grid] Unknown ${kind} "${ref}". Register it in gridOptions.components.`);
  }
  return null;
}

/** Put a renderer (framework component, class, or plain function) into `container`. */
export function mountComponent(grid: Grid, comp: any, params: any, container: HTMLElement): ComponentHandle {
  const fw = grid.fw;
  if (isClassComponent(comp)) {
    const inst: ICellRendererComp = new comp();
    inst.init?.(params);
    const gui = inst.getGui();
    if (gui) container.appendChild(gui);
    return {
      refresh: (p) => (inst.refresh ? !!inst.refresh(p) : false),
      destroy: () => inst.destroy?.(),
    };
  }
  if (fw && fw.isFrameworkComponent(comp)) {
    const mounted = fw.mount(comp, params, container);
    return {
      refresh: (p) => {
        mounted.update(p);
        return true;
      },
      destroy: () => mounted.destroy(),
    };
  }
  if (typeof comp === 'function') {
    const out = comp(params);
    if (out !== null && out !== undefined && out !== false) {
      if (typeof out === 'string') container.insertAdjacentHTML('beforeend', out);
      else if (typeof Node !== 'undefined' && out instanceof Node) container.appendChild(out);
      else container.appendChild(document.createTextNode(String(out)));
    }
  }
  return { refresh: () => false, destroy: () => undefined };
}

/** An editor written as a framework component: it reports its value through `onValueChange`. */
export class FrameworkEditor implements ICellEditorComp {
  private gui = h('div', 'hz-fw-editor');
  private value: any;
  private mounted: { update(props: any): void; destroy(): void } | null = null;

  constructor(private grid: Grid, private comp: any, private popup: boolean) {}

  init(params: CellEditorParams): void {
    this.value = params.value;
    const props = (): any => ({
      ...params,
      value: this.value,
      onValueChange: (v: any) => {
        this.value = v;
        this.mounted?.update(props());
      },
    });
    this.mounted = this.grid.fw!.mount(this.comp, props(), this.gui);
  }

  getGui(): HTMLElement {
    return this.gui;
  }

  afterGuiAttached(): void {
    // the component renders a moment later; focus its first control then
    setTimeout(() => {
      const el = this.gui.querySelector<HTMLElement>('input,select,textarea,button,[tabindex]');
      el?.focus({ preventScroll: true });
    }, 0);
  }

  getValue(): any {
    return this.value;
  }

  isPopup(): boolean {
    return this.popup;
  }

  destroy(): void {
    this.mounted?.destroy();
  }
}

export function createEditor(grid: Grid, def: ColDef): ICellEditorComp | null {
  const comp = def.cellEditor != null ? resolveComponent(grid, def.cellEditor, 'editor') : defaultEditorFor(def);
  if (!comp) return null;
  if (isClassComponent(comp)) return new comp();
  if (grid.fw && grid.fw.isFrameworkComponent(comp)) return new FrameworkEditor(grid, comp, !!def.cellEditorPopup);
  return null;
}
