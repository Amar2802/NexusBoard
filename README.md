# NexusBoard — Real-Time Collaborative Task Board

A production-oriented MERN + Socket.IO collaborative task management platform built for concurrent multi-user collaboration, role-based security, offline resilience, and deterministic state convergence.

---

## Architecture Diagram

```mermaid
flowchart LR
  Client["React + Vite + dnd-kit + Offline Queue"] -->|REST + JWT Bearer| API["Express API + Zod + RBAC"]
  Client <-->|WebSocket + JWT Auth| WS["Socket.IO Server (Rooms + Presence)"]
  API -->|Atomic Writes + Version Checks| DB["MongoDB (Source of Truth)"]
  API -->|Post-Commit Events| WS
```

---

## How Syncing & Conflict Handling Work

1. **Server-Authoritative Sync**: Clients mutate state via authenticated REST endpoints (`POST`, `PATCH`, `DELETE`). Express validates inputs (Zod), enforces workspace role permissions (`Owner`, `Admin`, `Member`, `Viewer`), and commits to MongoDB **before** broadcasting via Socket.IO to `board:<boardId>`.
2. **Simultaneous Card Edits**: Every card carries an integer `version`. `PATCH /api/tasks/:taskId` uses an atomic MongoDB `findOneAndUpdate({ _id, version: expectedVersion }, { $inc: { version: 1 } })` check. If two users edit the same card simultaneously, the first succeeds and the second receives `409 VERSION_CONFLICT` with the latest server task so the UI reconciles cleanly.
3. **Concurrent Card Reordering**: `PATCH /api/tasks/:taskId/move` uses a per-board async mutex (`withBoardLock`) combined with midpoint fractional indexing (`(prevPos + nextPos) / 2`), rebalancing the column only when neighbor gaps drop below `0.001`.
4. **Offline Queue & Reconnection**: When offline or on network failure, card edits and moves are persisted in `localStorage` (`client/src/services/offlineQueue.js`) and flushed sequentially upon reconnect. Connection state is always visible (`Online`, `Reconnecting`, `Syncing`, `Offline`), and any `409` conflict during flush notifies the user and syncs to the authoritative board state.
5. **Live Access Revocation**: Removing a workspace member immediately emits `workspace:access_revoked` to `user:<id>` and evicts their sockets from all workspace board rooms.

---

## 50-User Concurrent Load Test Results

Executed via `server/scripts/load-test.js` (`$env:NODE_ENV='test'; npm --prefix server run load-test`) against `mongodb-memory-server`:

- **Users simulated**: `50` concurrent Socket.IO clients on the same board
- **Operations executed**: `100` concurrent mutations (`50` card creates + `50` concurrent moves across lists)
- **Elapsed time**: `2,692 ms` (including `1,200 ms` frame settle window)
- **Final DB card count**: `50`
- **Clients matching canonical DB state**: **`50 / 50` (100% convergence)**

---

## Setup & Running Locally

1. **Install dependencies**:
   ```bash
   npm run install:all
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `server/.env` and set `MONGODB_URI` and `JWT_SECRET`.
3. **Start backend & frontend**:
   ```bash
   npm run dev:server
   npm run dev:client
   ```

---

## Testing & Verification

- **Backend tests** (Vitest + Supertest + `mongodb-memory-server` + `socket.io-client`):
  ```bash
  npm run test:server
  ```
- **Frontend tests** (Vitest + React Testing Library):
  ```bash
  npm run test:client
  ```
- **50-User Load Test**:
  ```powershell
  $env:NODE_ENV='test'; npm --prefix server run load-test
  ```
- **Lint & Production Build**:
  ```bash
  npm run lint
  npm run build
  ```

---

## Assumptions & Known Limitations

- **Per-Board Move Lock Scope**: `withBoardLock` serializes concurrent moves within a single Node.js process. For horizontal multi-instance scaling, pairing Socket.IO with `@socket.io/redis-adapter` and a Redis distributed lock is recommended.
- **Email Delivery**: `forgot-password` generates a SHA-256 hashed 30-minute reset token; in non-production environments the raw token is returned in the response for local testing rather than sent via SMTP.
- **JavaScript Stack**: Implemented in modern ES Module JavaScript per workspace configuration.
