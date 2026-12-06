# API & Socket.IO Contract

All HTTP responses follow:
- Success: `{ "success": true, "message": "...", "data": { ... }, "meta": { ... } }`
- Error: `{ "success": false, "code": "ERROR_CODE", "message": "...", "details": [...] }`

## Authentication (`/api/auth`)
- `POST /register` — Register user (`name`, `email`, `password`) -> `{ user, token }`
- `POST /login` — Authenticate user (`email`, `password`) -> `{ user, token }`
- `POST /forgot-password` — Generate password reset token (`email`)
- `POST /reset-password` — Reset password (`token`, `password`)
- `POST /logout` — Authenticated logout confirmation
- `GET /me` — Get current user profile (Bearer JWT required)
- `PATCH /me` — Update `name` or `avatarColor` (Bearer JWT required)

## Workspaces (`/api/workspaces`)
- `GET /dashboard/overview` — Aggregated real MongoDB metrics, recent boards, upcoming deadlines, recent activity
- `GET /` — List workspaces for authenticated user
- `POST /` — Create workspace (`name`, `description`)
- `GET /:workspaceId` — Get workspace details (member+)
- `PATCH /:workspaceId` — Update workspace (admin+)
- `DELETE /:workspaceId` — Delete workspace & cascade (owner only)
- `POST /:workspaceId/members` — Add member by email (`email`, `role`) (admin+)
- `PATCH /:workspaceId/members/:memberId` — Update member role (owner only)
- `DELETE /:workspaceId/members/:memberId` — Remove member & unassign tasks (admin+)
- `GET /:workspaceId/activities` — Paginated workspace activity history (member+)

## Boards (`/api/boards`)
- `GET /workspace/:workspaceId` — List boards with task completion stats (member+)
- `POST /` — Create board (`workspaceId`, `title`, `description`) (member+)
- `GET /:boardId` — Get board + workspace members (member+)
- `PATCH /:boardId` — Update board title/description (member+)
- `DELETE /:boardId` — Delete board & cascade tasks/comments/activities (admin+)

## Tasks & Comments (`/api/tasks`)
- `GET /my` — List tasks assigned to current user (supports `search`, `status`, `priority`)
- `GET /board/:boardId` — List & filter board tasks (`search`, `status`, `priority`, `assignee`, `dueFilter`)
- `POST /` — Create task (`boardId`, `title`, `description`, `status`, `priority`, `assignee`, `dueDate`, `labels`)
- `GET /:taskId` — Get task details + comments
- `PATCH /:taskId` — Update task fields (supports optimistic `expectedVersion`)
- `PATCH /:taskId/move` — Move/reorder task (`status`, `position`, optional `expectedVersion`)
- `DELETE /:taskId` — Delete task & its comments
- `POST /:taskId/comments` — Add comment to task

## Socket.IO Events
- **Handshake**: `auth: { token: "<JWT>" }` (verified before connection is accepted)
- **Client -> Server**:
  - `board:join` (`boardId`, `ack`) — Verifies board & workspace membership before joining `board:<boardId>`
  - `board:leave` (`boardId`, `ack`) — Leaves `board:<boardId>`
- **Server -> Room (`board:<boardId>`)**:
  - `task:created`, `task:updated`, `task:moved`, `task:deleted`, `task:commented`, `board:updated`, `board:deleted` (all include `eventId` and `emittedAt`)
