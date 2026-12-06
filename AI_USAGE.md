# AI Usage Log

## Tools Used
- Antigravity AI coding assistant (architecture design, backend & frontend implementation, automated testing, and documentation).

## Issues Discovered & Resolved During Verification
1. **Windows Smart App Control blocking Rollup native `.node` addon**:
   - *Symptom*: `vitest run` and `vite build` failed with `ERR_DLOPEN_FAILED` on `rollup.win32-x64-msvc.node`.
   - *Fix*: Added npm `overrides` in both `server/package.json` and `client/package.json` to map `rollup` to `@rollup/wasm-node@^4.24.0`, enabling pure-WASM Rollup execution without native binary loading.
2. **Node 26 global `localStorage` stub in Vitest/jsdom**:
   - *Symptom*: `localStorage.clear()` threw `TypeError: Cannot read properties of undefined` in `theme.test.jsx` and `auth-forms.test.jsx`.
   - *Fix*: Added an in-memory `localStorage` polyfill in `client/src/tests/setup.js`.
3. **ESLint 9 `no-unused-vars` false positives on JSX components**:
   - *Symptom*: ESLint flagged PascalCase JSX component imports as unused.
   - *Fix*: Configured `varsIgnorePattern: '^[A-Z_]'` and `argsIgnorePattern: '^[A-Z_]'` in `client/eslint.config.js` and fixed `useEffect` hook dependencies in `WorkspacesPage.jsx`.
