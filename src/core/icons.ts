// Inline SVG icons (16px, stroke = currentColor). Drawn for this project.
const s = (body: string): string =>
  `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">${body}</svg>`;

export const ICONS = {
  asc: s('<path d="M8 13V3M4 7l4-4 4 4"/>'),
  desc: s('<path d="M8 3v10M4 9l4 4 4-4"/>'),
  filter: s('<path d="M2.5 3.5h11L9.5 8.6v3.6l-3 1.3V8.6z"/>'),
  menu: s('<path d="M8 3.4v.01M8 8v.01M8 12.6v.01" stroke-width="2.4"/>'),
  chevronRight: s('<path d="M6 3.5 10.5 8 6 12.5"/>'),
  chevronDown: s('<path d="M3.5 6 8 10.5 12.5 6"/>'),
  chevronLeft: s('<path d="M10 3.5 5.5 8 10 12.5"/>'),
  first: s('<path d="M11.5 3.5 7 8l4.5 4.5M4.5 3.5v9"/>'),
  last: s('<path d="M4.5 3.5 9 8l-4.5 4.5M11.5 3.5v9"/>'),
  check: s('<path d="M3.5 8.5l3 3 6-7"/>'),
  minus: s('<path d="M4 8h8"/>'),
  close: s('<path d="M4 4l8 8M12 4l-8 8"/>'),
  pin: s('<path d="M9.5 2.5l4 4-2 .6-2.2 2.2.4 3L8.5 13.5l-6-6L3.7 6.3l3 .4L8.9 4.5z"/><path d="M5.5 10.5 2.5 13.5"/>'),
  columns: s('<path d="M2.5 3h11v10h-11zM6.2 3v10M9.8 3v10"/>'),
  download: s('<path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10"/>'),
  copy: s('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>'),
  group: s('<path d="M2.5 4h11M5 8h8.5M7.5 12h6"/>'),
  reset: s('<path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5M3 2.5v3h3"/>'),
  autosize: s('<path d="M2.5 8h11M5 5.5 2.5 8 5 10.5M11 5.5 13.5 8 11 10.5"/>'),
  expand: s('<path d="M4 6l4 4 4-4M4 2.5h8M4 13.5h8"/>'),
  collapse: s('<path d="M4 10l4-4 4 4M4 2.5h8M4 13.5h8"/>'),
  search: s('<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2 13.5 13.5"/>'),
};
