# Merged frontend — Checkpoint 006
The original frontend root (package/lockfile/build config/public assets) was not provided. Prefer copying this merged `src/` into the original frontend host after backing it up. A provisional CRA root is included to provide a starting point for local validation; its package versions are inferred, not original or verified. No dependency installation or build was executed. Restore original public assets (especially the login/signup banner), resolve compatibility, generate a lockfile, and verify the browser build before release.

For a disposable test environment set `REACT_APP_API_BASE` to the isolated backend, then run `npm install` and `npm run build` (or `npm start`). Never enable preview/mock flags during acceptance. The backend is an unverified source integration candidate; no production deployment.

Source-only tests (Node 22 and TypeScript globally installed):
```
NODE_PATH=$(npm root -g) node tests/check-local-imports.cjs
NODE_PATH=$(npm root -g) node --test tests/phase1.test.cjs
```
See ../../_development/RELEASE_STATUS.md and TESTING_REPORT.md. STORE_BRANCH_README.md is historical.
