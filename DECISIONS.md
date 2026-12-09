# Five Key Technical Decisions

This document outlines the five most important architectural decisions made in **NexusBoard**, the alternatives considered and rejected, and the rationale behind each choice.

---

## 1. Custom Sync Engine (MongoDB Source of Truth + Socket.IO) vs. Hosted Sync Products / CRDTs
- **Decision**: Built a custom server-authoritative synchronization pipeline where all mutations execute over authenticated REST endpoints, commit to MongoDB first, and then emit committed events (`eventId`, `version`) to authorized `board:<boardId>` Socket.IO rooms.
- **Rejected Options**:
  - *Hosted sync engines (Liveblocks / Firebase Realtime)*: Prohibited by assignment rules and hides synchronization/conflict logic.
  - *Client-side CRDTs (Yjs / Automerge)*: Overkill for structured Kanban card/list state where server-enforced RBAC (`Owner`, `Admin`, `Member`, `Viewer`) and atomic list ordering are required.
- **Why**: Guarantees MongoDB remains the single source of truth, enforces role permissions before any state change or broadcast, and ensures zero uncommitted broadcasts.

## 2. Atomic Optimistic Concurrency (`version`) + Per-Board Move Lock
- **Decision**: Every `Task` carries an integer `version` field. `updateTask` uses an atomic MongoDB `findOneAndUpdate({ _id, version: expectedVersion }, { $inc: { version: 1 } })` check, returning `409 VERSION_CONFLICT` with the latest server task on mismatch. `moveTask` serializes position calculation per board via an in-process async mutex (`withBoardLock`).
- **Rejected Options**:
  - *Read-then-save (`task.save()`) without atomic filter*: Our own concurrency test proved two simultaneous `Promise.all` edits could both read `version: 1` before either saved.
  - *Last-write-wins without version checks*: Silently overwrites a teammate's offline or concurrent edits.
- **Why**: Prevents silent data loss on simultaneous card edits and guarantees deterministic, duplicate-free card ordering when multiple users drag cards into the same list at once.

## 3. Midpoint Fractional Indexing with Automatic Rebalancing
- **Decision**: `moveTask` computes `(prevPos + nextPos) / 2` so 99% of drags update a single `Task` document in MongoDB, falling back to `(idx + 1) * 1000` `bulkWrite` rebalancing only when neighbor gaps drop below `0.001`.
- **Rejected Options**:
  - *Full-column re-indexing on every drag*: Causes unnecessary `O(N)` writes and write contention on busy boards.
  - *LexoRank strings*: Adds string-padding complexity without measurable benefit over IEEE-754 doubles + `0.001` threshold rebalancing for Kanban list sizes.
- **Why**: Minimizes database writes per drag while guaranteeing strict, identical ordering across all connected clients.

## 4. Normalized Collections (`Workspace`, `Board`, `Task`, `Comment`, `Activity`, `Notification`, `Invite`)
- **Decision**: Kept `Task`, `Comment`, `Activity`, `Notification`, and `Invite` as separate indexed collections referencing `Workspace` and `Board`, while embedding `columns` (lists) inside `Board` and `subtasks` inside `Task`.
- **Rejected Options**:
  - *Embedding tasks/activities inside `Board`*: Risks hitting MongoDB's 16MB document limit and causes whole-board lock contention during concurrent card edits.
- **Why**: Enables efficient compound indexes (`{ board: 1, status: 1, position: 1 }`, `{ user: 1, read: 1, createdAt: -1 }`), fast card history queries, and independent growth of comments and activity logs.

## 5. Offline Mutation Queue in `localStorage` with Predictable Reconnect Sync
- **Decision**: When offline or encountering a network error (`!err.response`), card edits and moves are queued in `localStorage` (`offlineQueue.js`) and flushed sequentially upon `online` / Socket.IO `connect`. Any `409 VERSION_CONFLICT` during flush is surfaced to the user via toast and reconciled against the authoritative server board state.
- **Rejected Options**:
  - *Blocking all UI interactions offline*: Fails the requirement that users can keep working offline and sync on reconnect.
  - *IndexedDB + Service Worker background sync*: Unnecessary complexity for JSON mutation queues.
- **Why**: Simple, transparent, testable offline resilience with clear connection states (`Online`, `Reconnecting`, `Syncing`, `Offline`).
