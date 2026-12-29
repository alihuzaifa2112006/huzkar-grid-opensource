import type { Grid } from './grid';
import type { Column } from './columns';
import { FILTER_OPTIONS, type FilterKind } from './filters';
import { debounce, h, isBlank } from './utils';

const OPTION_LABELS: Record<string, [string, string]> = {
  contains: ['contains', 'Contains'],
  notContains: ['notContains', 'Does not contain'],
  equals: ['equals', 'Equals'],
  notEqual: ['notEqual', 'Does not equal'],
  startsWith: ['startsWith', 'Begins with'],
  endsWith: ['endsWith', 'Ends with'],
  blank: ['blank', 'Blank'],
  notBlank: ['notBlank', 'Not blank'],
  greaterThan: ['greaterThan', 'Greater than'],
  greaterThanOrEqual: ['greaterThanOrEqual', 'Greater than or equal to'],
  lessThan: ['lessThan', 'Less than'],
  lessThanOrEqual: ['lessThanOrEqual', 'Less than or equal to'],
  inRange: ['inRange', 'Between'],
};

function optionLabel(grid: Grid, kind: FilterKind, type: string): string {
  if (kind === 'date' && type === 'lessThan') return grid.t('before', 'Before');
  if (kind === 'date' && type === 'greaterThan') return grid.t('after', 'After');
  const l = OPTION_LABELS[type];
  return l ? grid.t(l[0], l[1]) : type;
}

/** Build the filter panel of a column. The panel applies its changes to the grid as the user types. */
export function buildFilterPanel(grid: Grid, col: Column, close: () => void): HTMLElement {
  const kind = grid.filters.kind(col) ?? 'text';
  const panel = h('div', 'hz-filter-panel');
  panel.appendChild(h('div', 'hz-filter-title', grid.columns.getHeaderName(col) || grid.t('filter', 'Filter')));
  if (kind === 'set') buildSetFilter(grid, col, panel);
  else buildSimpleFilter(grid, col, kind, panel);

  const actions = h('div', 'hz-filter-actions');
  const reset = h('button', 'hz-btn', grid.t('resetFilter', 'Reset'));
  reset.type = 'button';
  reset.addEventListener('click', () => {
    grid.filters.setColumnModel(col, null, 'ui');
    close();
  });
  const done = h('button', 'hz-btn hz-btn-primary', grid.t('done', 'Done'));
  done.type = 'button';
  done.addEventListener('click', close);
  actions.append(reset, done);
  panel.appendChild(actions);
  return panel;
}

interface ConditionRow {
  el: HTMLElement;
  read(): any | null;
  focus(): void;
}

function buildSimpleFilter(grid: Grid, col: Column, kind: Exclude<FilterKind, 'set'>, panel: HTMLElement): void {
  const params = col.colDef.filterParams || {};
  const options: string[] = (params.filterOptions as string[] | undefined)?.filter((o) => typeof o === 'string') ?? FILTER_OPTIONS[kind];
  const defaultOption = params.defaultOption ?? options[0];
  const model = grid.filters.model[col.colId];
  const initial: any[] = model?.conditions ?? (model ? [model] : []);
  let operator: 'AND' | 'OR' = model?.operator === 'OR' ? 'OR' : 'AND';
  const maxConditions = Math.min(2, params.maxNumConditions ?? 2);
  const inputType = kind === 'number' ? 'number' : kind === 'date' ? 'date' : 'text';
  const name = grid.columns.getHeaderName(col);

  const apply = debounce(() => {
    const conds = rows.map((r) => r.read()).filter(Boolean);
    let next: any = null;
    if (conds.length === 1) next = { filterType: kind, ...conds[0] };
    else if (conds.length > 1) next = { filterType: kind, operator, conditions: conds.map((c) => ({ filterType: kind, ...c })) };
    grid.filters.setColumnModel(col, next, 'ui');
  }, params.debounceMs ?? 250);

  const makeRow = (index: number): ConditionRow => {
    const init = initial[index] || {};
    const el = h('div', 'hz-filter-cond');
    const select = h('select', 'hz-input');
    select.setAttribute('aria-label', `${name}: ${grid.t('filterOperator', 'condition')} ${index + 1}`);
    for (const o of options) {
      const opt = h('option', null, optionLabel(grid, kind, o));
      opt.value = o;
      select.appendChild(opt);
    }
    select.value = init.type && options.indexOf(init.type) >= 0 ? init.type : defaultOption;
    const from = h('input', 'hz-input');
    from.type = inputType;
    if (kind === 'number') from.step = 'any';
    from.setAttribute('aria-label', `${name}: ${grid.t('filterValue', 'value')} ${index + 1}`);
    from.placeholder = grid.t('filterPlaceholder', 'Filter...');
    const to = h('input', 'hz-input');
    to.type = inputType;
    if (kind === 'number') to.step = 'any';
    to.setAttribute('aria-label', `${name}: ${grid.t('filterValueTo', 'to value')} ${index + 1}`);
    to.placeholder = grid.t('filterTo', 'To');
    if (kind === 'date') {
      from.value = String(init.dateFrom ?? '').slice(0, 10);
      to.value = String(init.dateTo ?? '').slice(0, 10);
    } else {
      from.value = init.filter == null ? '' : String(init.filter);
      to.value = init.filterTo == null ? '' : String(init.filterTo);
    }
    const sync = (): void => {
      const t = select.value;
      const noValue = t === 'blank' || t === 'notBlank';
      from.style.display = noValue ? 'none' : '';
      to.style.display = t === 'inRange' ? '' : 'none';
    };
    const onChange = (): void => {
      sync();
      syncRows();
      apply();
    };
    select.addEventListener('change', onChange);
    from.addEventListener('input', onChange);
    to.addEventListener('input', onChange);
    const onEnter = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') apply.flush();
    };
    from.addEventListener('keydown', onEnter);
    to.addEventListener('keydown', onEnter);
    sync();
    el.append(select, from, to);
    return {
      el,
      focus: () => from.focus(),
      read() {
        const type = select.value;
        if (type === 'blank' || type === 'notBlank') return { type };
        if (isBlank(from.value)) return null;
        if (type === 'inRange' && isBlank(to.value)) return null;
        if (kind === 'date') return { type, dateFrom: from.value, dateTo: type === 'inRange' ? to.value : null };
        if (kind === 'number') {
          const out: any = { type, filter: Number(from.value) };
          if (type === 'inRange') out.filterTo = Number(to.value);
          return out;
        }
        return { type, filter: from.value };
      },
    };
  };

  const rows: ConditionRow[] = [];
  for (let i = 0; i < maxConditions; i++) rows.push(makeRow(i));

  const join = h('div', 'hz-filter-join');
  join.setAttribute('role', 'radiogroup');
  join.setAttribute('aria-label', grid.t('joinConditions', 'Combine conditions'));
  const radioName = `hz-join-${col.colId}-${Math.random().toString(36).slice(2, 8)}`;
  for (const op of ['AND', 'OR'] as const) {
    const label = h('label', 'hz-radio');
    const radio = h('input');
    radio.type = 'radio';
    radio.name = radioName;
    radio.checked = operator === op;
    radio.addEventListener('change', () => {
      operator = op;
      apply();
    });
    label.append(radio, h('span', null, op === 'AND' ? grid.t('and', 'AND') : grid.t('or', 'OR')));
    join.appendChild(label);
  }

  // The second condition appears once the first one is filled in.
  const syncRows = (): void => {
    const firstDone = !!rows[0].read();
    const show = rows.length > 1 && (firstDone || !!rows[1].read());
    join.style.display = show ? '' : 'none';
    if (rows[1]) rows[1].el.style.display = show ? '' : 'none';
  };

  panel.appendChild(rows[0].el);
  if (rows[1]) {
    panel.appendChild(join);
    panel.appendChild(rows[1].el);
  }
  syncRows();
  setTimeout(() => rows[0].focus(), 0);
}

const SET_ROW = 28;

function buildSetFilter(grid: Grid, col: Column, panel: HTMLElement): void {
  const values = grid.filters.uniqueValues(col);
  const model = grid.filters.model[col.colId];
  const selected = new Set<string | null>(model?.values ? model.values.map((v: any) => (v === null ? null : String(v))) : values.map((v) => v.key));
  let visible = values;
  const name = grid.columns.getHeaderName(col);

  const search = h('input', 'hz-input');
  search.type = 'search';
  search.placeholder = grid.t('searchValues', 'Search...');
  search.setAttribute('aria-label', `${name}: ${grid.t('searchValues', 'Search...')}`);

  const allLabel = h('label', 'hz-set-item hz-set-all');
  const allBox = h('input');
  allBox.type = 'checkbox';
  const allText = h('span', null, grid.t('selectAll', '(Select all)'));
  allLabel.append(allBox, allText);

  const list = h('div', 'hz-set-list');
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', name);
  const spacer = h('div', 'hz-set-spacer');
  list.appendChild(spacer);
  const empty = h('div', 'hz-set-empty', grid.t('noMatches', 'No matches'));

  const apply = (): void => {
    const all = values.every((v) => selected.has(v.key));
    grid.filters.setColumnModel(col, all ? null : { filterType: 'set', values: values.filter((v) => selected.has(v.key)).map((v) => v.key) }, 'ui');
  };

  const syncAll = (): void => {
    const count = visible.reduce((n, v) => n + (selected.has(v.key) ? 1 : 0), 0);
    allBox.checked = visible.length > 0 && count === visible.length;
    allBox.indeterminate = count > 0 && count < visible.length;
    allText.textContent = search.value ? grid.t('selectAllResults', '(Select all search results)') : grid.t('selectAll', '(Select all)');
  };

  // Only the rows in view are in the DOM, so a column with thousands of values stays fast.
  const render = (): void => {
    spacer.style.height = `${visible.length * SET_ROW}px`;
    const first = Math.max(0, Math.floor(list.scrollTop / SET_ROW) - 3);
    const last = Math.min(visible.length - 1, first + Math.ceil(260 / SET_ROW) + 6);
    list.querySelectorAll('.hz-set-item').forEach((n) => n.remove());
    for (let i = first; i <= last; i++) {
      const v = visible[i];
      const label = h('label', 'hz-set-item');
      label.style.top = `${i * SET_ROW}px`;
      const box = h('input');
      box.type = 'checkbox';
      box.checked = selected.has(v.key);
      box.addEventListener('change', () => {
        if (box.checked) selected.add(v.key);
        else selected.delete(v.key);
        syncAll();
        apply();
      });
      const text = h('span', null, v.label);
      text.title = v.label;
      label.append(box, text);
      list.appendChild(label);
    }
    empty.style.display = visible.length ? 'none' : '';
  };

  list.addEventListener('scroll', render);
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    visible = q ? values.filter((v) => v.label.toLowerCase().indexOf(q) >= 0) : values;
    list.scrollTop = 0;
    syncAll();
    render();
  });
  allBox.addEventListener('change', () => {
    if (search.value && allBox.checked) {
      // with a search, "select all" keeps only the search results
      selected.clear();
    }
    for (const v of visible) {
      if (allBox.checked) selected.add(v.key);
      else selected.delete(v.key);
    }
    syncAll();
    render();
    apply();
  });

  panel.append(search, allLabel, list, empty);
  syncAll();
  render();
  setTimeout(() => search.focus(), 0);
}
