# Contributing to Huzkar Grid

Thank you for helping. Bug reports, ideas and pull requests are all welcome.

## Set up

```bash
git clone https://github.com/alihuzaifa2112006/huzkar-grid-opensource-.git
cd huzkar-grid-opensource-
npm install
npm run dev
```

`npm run dev` opens the demo site at http://localhost:5173 with live reload. The demos are
the playground: change the library in `src/`, and see it in the browser.

## Where things are

| Path | What |
|---|---|
| `src/core/grid.ts` | The grid: options, events and the public API |
| `src/core/columns.ts` | Columns and their state (width, order, pinning, sort) |
| `src/core/rowModel.ts` | Filter, group, aggregate, sort, paginate |
| `src/core/rowRenderer.ts`, `header.ts` | Drawing rows, cells and the header |
| `src/core/filters.ts`, `filterUi.ts` | Filter logic and filter panels |
| `src/core/selection.ts`, `interaction.ts` | Selection, keyboard, editing, clipboard |
| `src/core/exporter.ts` | CSV and Excel export |
| `src/core/types.ts` | The public types |
| `src/styles.css` | All styles. Colours and sizes are the variables at the top |
| `src/react/index.ts` | The React wrapper |
| `demo/` | The demo site |
| `tests/` | Unit tests |
| `docs/` | Documentation |

`src/core/cssText.ts` is generated from `src/styles.css`; do not edit it by hand.

## Before you open a pull request

```bash
npm run typecheck
npm test
npm run build
```

- Add or update a test for what you changed.
- New colours and sizes go in the token block at the top of `src/styles.css`, never as literals in a rule.
- Text the user reads goes through `grid.t('key', 'English text')` so it can be translated, and the key goes in the table in `docs/guide.md`.
- Buttons are `<button type="button">`, inputs have a label or an `aria-label`.
- Update `docs/` when an option, method or behaviour changes, and add a line to `CHANGELOG.md`.

## Code of the project only

Huzkar Grid is written from scratch. Do not copy code from other grid libraries into a pull
request, whatever their licence says about use; describe the behaviour you want and implement
it here.

## Reporting a bug

Please include what you did, what you expected, what happened, the browser, and if you can a
small example that shows it.
