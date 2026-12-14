# Frontend verification scripts (not part of the CRA build)

These run the real Store components in a DOM (jsdom) against a mocked API. They check wiring and
behaviour, not pixel layout, and they do **not** replace a browser test.

| Script | What it renders |
|---|---|
| `page-smoke.jsx` | the whole Store page with the **real MUI DataGrid**: tabs, server paging/sorting, summary cards, filters, registration form, approvals panel, history, owed view, Supply link |
| `component-smoke.jsx` | import dialog, item details, admin dialog, consumable lines |
| `contrast.mjs` | WCAG contrast of the read-only serial field in light and dark mode |

Run (from a scratch folder placed next to `src/`):

    npm i react@18 react-dom@18 @mui/material@5 @mui/icons-material@5 @mui/x-data-grid@6 @emotion/react @emotion/styled react-router-dom@6 jsdom esbuild
    npx esbuild page-smoke.jsx --bundle --platform=node --format=esm --loader:.jsx=jsx --loader:.js=jsx --jsx=automatic --outfile=page.mjs --external:jsdom --banner:js="import{createRequire}from'module';const require=createRequire(import.meta.url);"
    node --import ./setup2.mjs page.mjs
    # component-smoke: same, with setup.mjs
    node contrast.mjs

`fakegrid.jsx` is an optional stand-in for the DataGrid (`--alias:@mui/x-data-grid=./fakegrid.jsx`); the real grid is used by default.
Lesson recorded here: a controlled `sortModel` must be memoised, or the real grid loops forever (a stand-in grid hides this).
