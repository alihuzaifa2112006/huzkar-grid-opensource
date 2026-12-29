import type { Grid } from './grid';
import type { MenuItemDef } from './types';
import { h, icon } from './utils';
import { ICONS } from './icons';

/** Theme variables copied onto popups, which are attached to <body> and so sit outside the grid element. */
export const CSS_VARS = [
  '--hz-accent',
  '--hz-accent-fg',
  '--hz-bg',
  '--hz-fg',
  '--hz-muted',
  '--hz-border',
  '--hz-row-border',
  '--hz-header-bg',
  '--hz-header-fg',
  '--hz-row-hover',
  '--hz-row-selected',
  '--hz-odd-row-bg',
  '--hz-popup-bg',
  '--hz-popup-shadow',
  '--hz-input-bg',
  '--hz-input-border',
  '--hz-control-hover',
  '--hz-range-bg',
  '--hz-radius',
  '--hz-control-radius',
  '--hz-small-radius',
  '--hz-popup-radius',
  '--hz-control-h',
  '--hz-font-family',
  '--hz-font-size',
  '--hz-small-font-size',
  '--hz-tiny-font-size',
];

export interface PopupOptions {
  anchor?: Element | null;
  x?: number;
  y?: number;
  /** Where to place the popup relative to the anchor. */
  side?: 'below' | 'right' | 'cover';
  onClose?: () => void;
  /** Keep the popups that are already open (used for sub menus). */
  child?: boolean;
  className?: string;
  label?: string;
}

export interface PopupHandle {
  el: HTMLElement;
  close(): void;
}

interface Entry {
  el: HTMLElement;
  anchor: Element | null;
  onClose?: () => void;
}

export class PopupService {
  private stack: Entry[] = [];
  private bound = false;
  private closedAnchor: Element | null = null;
  private closedAt = 0;

  constructor(private grid: Grid) {}

  isOpen(): boolean {
    return this.stack.length > 0;
  }

  /** True right after a click on `anchor` closed its own popup, so the click can act as a toggle. */
  wasJustClosed(anchor: Element): boolean {
    return this.closedAnchor === anchor && Date.now() - this.closedAt < 400;
  }

  /** Give an element outside the grid the grid's current theme variables. */
  adopt(el: HTMLElement): void {
    const cs = getComputedStyle(this.grid.eRoot);
    for (const v of CSS_VARS) {
      const val = cs.getPropertyValue(v);
      if (val) el.style.setProperty(v, val);
    }
  }

  show(content: HTMLElement, opts: PopupOptions = {}): PopupHandle {
    if (!opts.child) this.closeAll();
    const g = this.grid;
    const wrap = h('div', 'hz-popup ' + g.themeClasses() + (opts.className ? ' ' + opts.className : ''));
    if (opts.label) {
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-label', opts.label);
    }
    this.adopt(wrap);
    wrap.appendChild(content);
    g.popupParent().appendChild(wrap);
    this.position(wrap, opts);
    const entry: Entry = { el: wrap, anchor: opts.anchor ?? null, onClose: opts.onClose };
    this.stack.push(entry);
    this.bind();
    return { el: wrap, close: () => this.close(entry) };
  }

  private position(wrap: HTMLElement, opts: PopupOptions): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const r = wrap.getBoundingClientRect();
    let x = opts.x ?? 0;
    let y = opts.y ?? 0;
    if (opts.anchor) {
      const a = opts.anchor.getBoundingClientRect();
      if (opts.side === 'right') {
        x = a.right - 2;
        y = a.top - 5;
        if (x + r.width > vw - 4) x = a.left - r.width + 2;
      } else if (opts.side === 'cover') {
        x = a.left;
        y = a.top;
      } else {
        x = a.left;
        y = a.bottom + 4;
        if (y + r.height > vh - 4 && a.top - r.height - 4 > 0) y = a.top - r.height - 4;
      }
    }
    x = Math.max(4, Math.min(x, vw - r.width - 4));
    y = Math.max(4, Math.min(y, vh - r.height - 4));
    wrap.style.left = `${Math.round(x)}px`;
    wrap.style.top = `${Math.round(y)}px`;
  }

  private onPointerDown = (e: Event): void => {
    const t = e.target as Node;
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (this.stack[i].el.contains(t)) {
        while (this.stack.length > i + 1) this.close(this.stack[this.stack.length - 1]);
        return;
      }
    }
    const first = this.stack[0];
    if (first?.anchor && first.anchor.contains(t)) {
      this.closedAnchor = first.anchor;
      this.closedAt = Date.now();
    }
    this.closeAll();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.stack.length) {
      e.stopPropagation();
      e.preventDefault();
      const top = this.stack[this.stack.length - 1];
      const anchor = top.anchor as HTMLElement | null;
      this.close(top);
      if (this.stack.length && anchor && typeof anchor.focus === 'function') anchor.focus();
    }
  };

  private onResize = (): void => this.closeAll();

  private bind(): void {
    if (this.bound) return;
    this.bound = true;
    document.addEventListener('pointerdown', this.onPointerDown, true);
    document.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('resize', this.onResize);
  }

  private unbind(): void {
    if (!this.bound) return;
    this.bound = false;
    document.removeEventListener('pointerdown', this.onPointerDown, true);
    document.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('resize', this.onResize);
  }

  close(entry: Entry): void {
    const i = this.stack.indexOf(entry);
    if (i < 0) return;
    const removed = this.stack.splice(i);
    let hadFocus = false;
    for (const e of removed.reverse()) {
      if (e.el.contains(document.activeElement)) hadFocus = true;
      e.el.remove();
      e.onClose?.();
    }
    if (!this.stack.length) {
      this.unbind();
      if (hadFocus && !this.grid.destroyed) this.grid.focusRoot();
    }
  }

  closeAll(): void {
    if (this.stack.length) this.close(this.stack[0]);
  }

  // ------------------------------------------------------------ menus

  showMenu(items: (MenuItemDef | 'separator')[], opts: PopupOptions): PopupHandle {
    const menu = h('div', 'hz-menu');
    menu.setAttribute('role', 'menu');
    menu.tabIndex = -1;
    let handle: PopupHandle | null = null;
    let subTimer: any = null;
    let openSub: { item: HTMLElement; handle: PopupHandle } | null = null;

    const closeSub = (): void => {
      if (openSub) {
        openSub.handle.close();
        openSub = null;
      }
    };
    const openSubMenu = (btn: HTMLElement, def: MenuItemDef, focus: boolean): void => {
      if (openSub?.item === btn) return;
      closeSub();
      const sub = this.showMenu(def.subMenu as (MenuItemDef | 'separator')[], {
        anchor: btn,
        side: 'right',
        child: true,
        onClose: () => {
          if (openSub?.item === btn) openSub = null;
        },
      });
      openSub = { item: btn, handle: sub };
      if (focus) (sub.el.querySelector('.hz-menu-item:not([disabled])') as HTMLElement | null)?.focus();
    };

    let lastWasSep = true;
    items.forEach((def, idx) => {
      if (def === 'separator') {
        if (!lastWasSep && idx < items.length - 1) menu.appendChild(h('div', 'hz-menu-sep')).setAttribute('role', 'separator');
        lastWasSep = true;
        return;
      }
      lastWasSep = false;
      const btn = h('button', 'hz-menu-item' + (def.cssClasses ? ' ' + def.cssClasses.join(' ') : ''));
      btn.type = 'button';
      if (def.checked !== undefined) {
        btn.setAttribute('role', 'menuitemcheckbox');
        btn.setAttribute('aria-checked', String(!!def.checked));
      } else btn.setAttribute('role', 'menuitem');
      if (def.disabled) btn.disabled = true;
      if (def.tooltip) btn.title = def.tooltip;
      const iconSlot = h('span', 'hz-menu-icon');
      if (def.checked) iconSlot.appendChild(icon(ICONS.check));
      else if (def.icon instanceof HTMLElement) iconSlot.appendChild(def.icon);
      else if (def.icon) iconSlot.innerHTML = def.icon;
      btn.appendChild(iconSlot);
      btn.appendChild(h('span', 'hz-menu-text', def.name));
      if (def.subMenu) {
        btn.setAttribute('aria-haspopup', 'menu');
        btn.appendChild(icon(ICONS.chevronRight, 'hz-menu-chevron'));
      } else if (def.shortcut) {
        btn.appendChild(h('span', 'hz-menu-shortcut', def.shortcut));
      }
      btn.addEventListener('click', () => {
        if (def.subMenu) {
          openSubMenu(btn, def, false);
          return;
        }
        this.closeAll();
        def.action?.();
      });
      btn.addEventListener('pointerenter', () => {
        clearTimeout(subTimer);
        subTimer = setTimeout(() => {
          if (def.subMenu && !def.disabled) openSubMenu(btn, def, false);
          else closeSub();
        }, 140);
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' && def.subMenu) {
          e.preventDefault();
          e.stopPropagation();
          openSubMenu(btn, def, true);
        }
      });
      menu.appendChild(btn);
    });

    menu.addEventListener('keydown', (e) => {
      const list = Array.from(menu.querySelectorAll<HTMLElement>('.hz-menu-item:not([disabled])'));
      if (!list.length) return;
      const cur = list.indexOf(document.activeElement as HTMLElement);
      let next = -1;
      if (e.key === 'ArrowDown') next = cur < 0 ? 0 : (cur + 1) % list.length;
      else if (e.key === 'ArrowUp') next = cur < 0 ? list.length - 1 : (cur - 1 + list.length) % list.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = list.length - 1;
      else if (e.key === 'ArrowLeft' && opts.child) {
        e.preventDefault();
        e.stopPropagation();
        const anchor = opts.anchor as HTMLElement | null;
        handle?.close();
        anchor?.focus();
        return;
      }
      if (next >= 0) {
        e.preventDefault();
        e.stopPropagation();
        list[next].focus();
      }
    });

    handle = this.show(menu, {
      ...opts,
      onClose: () => {
        clearTimeout(subTimer);
        opts.onClose?.();
      },
    });
    if (!opts.child) menu.focus({ preventScroll: true });
    return handle;
  }
}
