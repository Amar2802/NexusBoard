# AI Usage Log

## AI Tools Used
- **Antigravity AI Coding Assistant**: Used for scaffolding the Express/Mongoose/Socket.IO backend, React/Tailwind/dnd-kit frontend, Vitest test suites, and documentation drafts.

---

## Places Where AI Produced Wrong or Poor Code (And How We Found & Fixed It)

1. **Non-Atomic Optimistic Concurrency Check in `updateTask` (`server/src/services/task.service.js`)**:
   - *How it was found*: Our automated concurrency test (`permissions-sync.test.js`) fired two simultaneous `PATCH /api/tasks/:id` requests with `expectedVersion: 1` via `Promise.all` and failed because both returned `200` instead of `[200, 409]`.
   - *Root cause*: The initial implementation checked `task.version !== updates.expectedVersion` in JavaScript after `findById`, then called `task.save()`, allowing both concurrent requests to read `version: 1` before either wrote.
   - *Fix*: Replaced with an atomic MongoDB `Task.findOneAndUpdate({ _id: task._id, version: updates.expectedVersion }, { $set: setFields, $inc: { version: 1 } })` compare-and-swap query.

2. **Race Condition on Concurrent `moveTask` into an Empty List (`server/src/services/task.service.js`)**:
   - *How it was found*: The concurrent move test in `permissions-sync.test.js` caught both cards receiving `position: 1000` when moved simultaneously into `in_progress`.
   - *Root cause*: Both `moveTask` calls queried `targetColumnTasks` concurrently before either wrote its new position.
   - *Fix*: Added a per-board async mutex (`withBoardLock`) around `moveTask` so position calculation and writes for the same board execute sequentially.

3. **Duplicate `catch` Block in `TaskModal.jsx` & Environment Tooling Issues**:
   - *How it was found*: `vitest` failed to transform `TaskModal.jsx` after an edit left a duplicate `catch/finally` block; Windows Smart App Control blocked Rollup's native `.node` addon; and Node 26's global `localStorage` stub broke jsdom tests.
   - *Fix*: Cleaned up `TaskModal.jsx`, configured `@rollup/wasm-node` via npm `overrides`, and added an in-memory `localStorage` polyfill in `client/src/tests/setup.js`.

---

## Parts Designed / Redesigned Manually
- Role-based permission matrix (`Owner`, `Admin`, `Member`, `Viewer`) and immediate `revokeUserWorkspaceAccess` Socket.IO room eviction on member removal.
- Per-board `withBoardLock` serialization, undo snapshot conflict detection (`expectedNewVersion`), and the 50-user concurrent convergence load test (`server/scripts/load-test.js`).
