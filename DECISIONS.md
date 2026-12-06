# Architecture & Engineering Decisions

This document records key architectural, schema, security, and real-time synchronization decisions for the Real-Time Collaborative Task Board.

---

## 1. Database Design (MongoDB + Mongoose)
- **Normalized References over Unbounded Embedding**: `Workspace`, `Board`, `Task`, `Comment`, and `Activity` are separate collections linked by `ObjectId` references. Embedding tasks inside boards or activities inside workspaces would risk hitting MongoDB's 16MB document limit and cause write contention during concurrent updates.
- **Workspace Membership**: Stored as an array of `{ user: ObjectId, role: 'owner' | 'admin' | 'member', joinedAt: Date }` on `Workspace` (bounded by team size) with a multikey index on `members.user` for fast user-workspace lookups.
- **Task Ordering (`position`)**: Tasks store a numeric `position` (floating-point / gap-indexed integer) per `(board, status)` column, plus a `version` (`__v` / optimistic concurrency) field. Reordering updates the moved task's `status` and `position` and rebalances column positions atomically when gaps collapse, preventing duplicate or negative orderings.
- **Indexes**: Compound indexes on `{ board: 1, status: 1, position: 1 }`, `{ workspace: 1, createdAt: -1 }`, `{ assignee: 1, status: 1 }`, and text/regex-friendly indexes for search and filtering.

## 2. Authentication & Authorization Strategy
- **JWT Bearer Tokens**: Stateless access tokens signed with HS256 (`JWT_SECRET`) and verified on both HTTP routes (`Authorization: Bearer <token>`) and Socket.IO handshakes (`socket.handshake.auth.token`).
- **Password Hashing**: `bcryptjs` with cost factor 12; `passwordHash` has `select: false` on the Mongoose schema so it is never leaked in queries.
- **Resource-Level Authorization**: Every workspace, board, task, comment, and activity endpoint verifies workspace membership (and role where required, e.g., workspace deletion/member management) on the server using `req.user._id`. Client-provided user IDs or roles are never trusted.

## 3. Real-Time Synchronization (Socket.IO)
- **MongoDB as Source of Truth**: Clients mutate state via REST APIs (`POST/PATCH/DELETE`). Only after Express validates, authorizes, and commits to MongoDB does the server emit the committed event to `board:<boardId>`.
- **Room Authorization**: On `board:join`, the server re-verifies that `socket.user` is a member of the board's parent workspace before calling `socket.join('board:' + boardId)`.
- **Duplicate-Event & Conflict Handling**: Each emitted event carries a unique `eventId` and `updatedAt` / `version`. Clients deduplicate by `eventId` and reconcile task updates by `version` / `updatedAt`.

## 4. Security & Input Validation
- **Zod Validation**: Strict schema validation on all request bodies, query params, and route ObjectIds.
- **NoSQL Injection Prevention**: Reject/strip `$`-prefixed keys and validate MongoDB ObjectIds (`mongoose.Types.ObjectId.isValid`) before querying.
- **HTTP Hardening**: `helmet`, strict `cors` origin, and `express-rate-limit` on API and auth routes.
