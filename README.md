# NexusBoard — Real-Time Collaborative Task Board

A production-oriented MERN + Socket.IO collaborative task management platform featuring workspaces, role-based access control, Kanban boards with `@dnd-kit` drag-and-drop, real-time multi-user synchronization, activity history, and a persistent Light/Dark Neumorphic design system.

---

## Architecture

- **Frontend (`client/`)**: React 18, Vite, JavaScript (ES Modules), Tailwind CSS with centralized CSS variables, React Router DOM, Axios, Context API, `@dnd-kit`, `socket.io-client`, Lucide React.
- **Backend (`server/`)**: Node.js, Express 4, MongoDB + Mongoose 8, Socket.IO 4, JWT (`jsonwebtoken`), `bcryptjs`, Zod validation, Helmet, CORS, `express-rate-limit`, and NoSQL injection sanitization.
- **Real-Time Source of Truth**: All mutations go through authenticated & authorized REST endpoints, commit to MongoDB first, and only then broadcast committed events (`eventId` + `version`) to authorized `board:<boardId>` Socket.IO rooms.

---

## Folder Structure

```
.
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── board/       # KanbanColumn
│   │   │   ├── common/      # Button, Card, Modal, Badge, FormControls, Feedback, ProtectedRoute
│   │   │   ├── layout/      # AppLayout, Sidebar, Navbar
│   │   │   └── tasks/       # TaskCard, TaskModal
│   │   ├── context/         # AuthContext, ThemeContext, ToastContext
│   │   ├── pages/           # Login, Register, ForgotPassword, Dashboard, Workspaces, WorkspaceDetail, Board, MyTasks, Settings
│   │   ├── services/        # Centralized Axios instance & error helper
│   │   ├── socket/          # Socket.IO client & duplicate event guard
│   │   ├── styles/          # Centralized Light/Dark Neumorphic CSS variables
│   │   └── tests/           # Vitest + React Testing Library suites
├── server/
│   ├── src/
│   │   ├── config/          # env.js, db.js
│   │   ├── controllers/     # auth, workspace, board, task
│   │   ├── middleware/      # auth, authorize, validate, sanitize, errorHandler
│   │   ├── models/          # User, Workspace, Board, Task, Comment, Activity
│   │   ├── routes/          # auth, workspace, board, task
│   │   ├── services/        # Business logic & MongoDB operations
│   │   ├── sockets/         # Socket.IO JWT auth, room authorization, emitter
│   │   ├── utils/           # ApiError, apiResponse, asyncHandler
│   │   └── validators/      # Zod schemas
│   └── tests/               # Vitest + Supertest + mongodb-memory-server + Socket.IO tests
├── API.md
├── DECISIONS.md
├── AI_USAGE.md
└── .env.example
```

---

## Environment Variables

Copy `.env.example` to `server/.env` (and `client/.env` if overriding Vite proxy URLs):

- `PORT` (default `5000`)
- `NODE_ENV` (`development` | `test` | `production`)
- `MONGODB_URI` (MongoDB connection string)
- `JWT_SECRET` (strong random secret; required in production)
- `JWT_EXPIRES_IN` (default `7d`)
- `CLIENT_URL` (CORS origin, e.g. `http://localhost:5173`)
- `RATE_LIMIT_WINDOW_MS` (default `900000`)
- `RATE_LIMIT_MAX` (default `200`)
- `VITE_API_URL` (default `/api` via Vite proxy)
- `VITE_SOCKET_URL` (default `/` via Vite proxy)

---

## Setup & Development

1. Install dependencies:
   ```bash
   npm run install:all
   ```
2. Start MongoDB locally or configure `MONGODB_URI` in `server/.env`.
3. Run backend & frontend in separate terminals:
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
- **Linting & Production Build**:
  ```bash
  npm run lint
  npm run build
  ```
# NexusBoard
