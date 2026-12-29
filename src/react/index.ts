import {
  Fragment,
  createElement,
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactElement,
  type Ref,
} from 'react';
import { createPortal } from 'react-dom';
import { createGrid } from '../core/grid';
import type { FrameworkOverrides, GridApi, GridOptions } from '../core/types';

export * from '../index';

interface PortalEntry {
  key: number;
  comp: any;
  props: any;
  container: HTMLElement;
}

/**
 * Cell renderers, editors and detail rows written as React components are rendered through portals,
 * so they stay inside your React tree: context, themes and routers keep working inside cells.
 */
class PortalStore implements FrameworkOverrides {
  private entries = new Map<number, PortalEntry>();
  private snapshot: PortalEntry[] = [];
  private listeners = new Set<() => void>();
  private seq = 0;
  private pending = false;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getSnapshot = (): PortalEntry[] => this.snapshot;

  /** Many cells change in one go (a scroll, a refresh): tell React once, before the next paint. */
  private changed(): void {
    if (this.pending) return;
    this.pending = true;
    queueMicrotask(() => {
      this.pending = false;
      this.snapshot = Array.from(this.entries.values());
      for (const l of Array.from(this.listeners)) l();
    });
  }

  isFrameworkComponent(comp: any): boolean {
    if (!comp) return false;
    if (typeof comp === 'function') return !(comp.prototype && typeof comp.prototype.getGui === 'function');
    return typeof comp === 'object' && !!comp.$$typeof; // memo(), forwardRef(), lazy()
  }

  mount(comp: any, props: any, container: HTMLElement): { update(props: any): void; destroy(): void } {
    const key = ++this.seq;
    this.entries.set(key, { key, comp, props, container });
    this.changed();
    return {
      update: (next: any) => {
        const cur = this.entries.get(key);
        if (!cur) return;
        this.entries.set(key, { ...cur, props: next });
        this.changed();
      },
      destroy: () => {
        if (this.entries.delete(key)) this.changed();
      },
    };
  }
}

const PortalItem = memo(function PortalItem({ entry }: { entry: PortalEntry }) {
  return createPortal(createElement(entry.comp, entry.props), entry.container, String(entry.key));
});

function PortalHost({ store }: { store: PortalStore }): ReactElement {
  const entries = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return createElement(
    Fragment,
    null,
    entries.map((e) => createElement(PortalItem, { key: e.key, entry: e }))
  );
}

export interface HuzkarGridReactProps<TData = any> extends GridOptions<TData> {
  /** Class of the element that wraps the grid. */
  className?: string;
  /** Style of the element that wraps the grid. By default it fills its parent. */
  style?: CSSProperties;
  /** Alias of `style`. */
  containerStyle?: CSSProperties;
}

export interface HuzkarGridReactRef<TData = any> {
  /** The grid's API, or null before the grid exists and after it is destroyed. */
  readonly api: GridApi<TData> | null;
}

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function HuzkarGridReactInner<TData>(props: HuzkarGridReactProps<TData>, ref: Ref<HuzkarGridReactRef<TData>>): ReactElement {
  const { className, style, containerStyle, ...options } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<GridApi<TData> | null>(null);
  const prevRef = useRef<Record<string, any>>(options);
  const [store] = useState(() => new PortalStore());

  useImperativeHandle(
    ref,
    () => ({
      get api() {
        return apiRef.current;
      },
    }),
    []
  );

  // create once; later renders only send the options that changed
  useIsoLayoutEffect(() => {
    const initial = prevRef.current;
    const api = createGrid<TData>(hostRef.current!, { ...initial, frameworkOverrides: store } as GridOptions<TData>);
    apiRef.current = api;
    return () => {
      apiRef.current = null;
      api.destroy();
    };
  }, [store]);

  useIsoLayoutEffect(() => {
    const api = apiRef.current;
    const prev = prevRef.current;
    const next = options as Record<string, any>;
    prevRef.current = next;
    if (!api || prev === next) return;
    const changes: Record<string, any> = {};
    let any = false;
    for (const k in next) {
      if (prev[k] !== next[k]) {
        changes[k] = next[k];
        any = true;
      }
    }
    for (const k in prev) {
      if (!(k in next)) {
        changes[k] = undefined;
        any = true;
      }
    }
    if (any) api.updateGridOptions(changes as Partial<GridOptions<TData>>);
  });

  const autoHeight = options.domLayout === 'autoHeight';
  return createElement(
    Fragment,
    null,
    createElement('div', {
      ref: hostRef,
      className,
      style: { width: '100%', height: autoHeight ? undefined : '100%', ...containerStyle, ...style },
    }),
    createElement(PortalHost, { store })
  );
}

/**
 * The grid as a React component. Every grid option is a prop.
 *
 * ```tsx
 * const gridRef = useRef<HuzkarGridReactRef>(null);
 * <div style={{ height: 500 }}>
 *   <HuzkarGridReact ref={gridRef} rowData={rows} columnDefs={columns} />
 * </div>
 * // later: gridRef.current?.api?.exportDataAsExcel()
 * ```
 */
export const HuzkarGridReact = forwardRef(HuzkarGridReactInner) as <TData = any>(
  props: HuzkarGridReactProps<TData> & { ref?: Ref<HuzkarGridReactRef<TData>> }
) => ReactElement;

(HuzkarGridReact as any).displayName = 'HuzkarGridReact';

/** Short alias of HuzkarGridReact. */
export const HuzkarGrid = HuzkarGridReact;
