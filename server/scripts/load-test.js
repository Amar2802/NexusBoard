import http from 'http';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { initSocketIO } from '../src/sockets/index.js';

const USER_COUNT = 50;

async function runLoadTest() {
  process.env.NODE_ENV = 'test';
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketIO(httpServer);

  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();

  try {
    // 1. Create workspace owner & board
    const ownerRes = await request(app).post('/api/auth/register').send({
      name: 'Load Owner',
      email: 'load_owner@example.com',
      password: 'Password123',
    });
    const owner = ownerRes.body.data;

    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Load Test Workspace' });
    const workspaceId = wsRes.body.data.workspace._id;

    const boardRes = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ workspaceId, title: '50-User Concurrent Board' });
    const boardId = boardRes.body.data.board._id;

    // 2. Register 50 users and add them to the workspace
    const users = [];
    for (let i = 0; i < USER_COUNT; i += 1) {
      const uRes = await request(app).post('/api/auth/register').send({
        name: `User ${i}`,
        email: `load_user_${i}@example.com`,
        password: 'Password123',
      });
      const userData = uRes.body.data;
      await request(app)
        .post(`/api/workspaces/${workspaceId}/members`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ email: userData.user.email, role: 'member' });
      users.push(userData);
    }

    // 3. Connect all 50 Socket.IO clients and join the board room
    const clientStates = new Map();
    const sockets = await Promise.all(
      users.map(
        (u, idx) =>
          new Promise((resolve, reject) => {
            const state = new Map();
            clientStates.set(idx, state);
            const sock = ioc(`http://localhost:${port}`, {
              auth: { token: u.token },
              transports: ['websocket'],
              reconnection: false,
            });
            sock.on('task:created', ({ task }) => state.set(task._id, task));
            sock.on('task:updated', ({ task }) => state.set(task._id, task));
            sock.on('task:moved', ({ task, columnPositions }) => {
              state.set(task._id, task);
              for (const p of columnPositions || []) {
                const existing = state.get(p._id);
                if (existing && p._id !== task._id) {
                  state.set(p._id, { ...existing, position: p.position });
                }
              }
            });
            sock.on('connect', () => {
              sock.emit('board:join', boardId, (ack) => {
                if (ack?.ok) resolve(sock);
                else reject(new Error(ack?.error || 'Failed to join'));
              });
            });
            sock.on('connect_error', reject);
          })
      )
    );

    // 4. All 50 users concurrently create a task, then concurrently move tasks
    const start = Date.now();
    const createResponses = await Promise.all(
      users.map((u, idx) =>
        request(app)
          .post('/api/tasks')
          .set('Authorization', `Bearer ${u.token}`)
          .send({
            boardId,
            title: `Concurrent Card ${idx}`,
            status: 'todo',
            priority: idx % 2 === 0 ? 'high' : 'medium',
          })
      )
    );

    const createdTasks = createResponses.map((r) => r.body.data.task);

    await Promise.all(
      users.map((u, idx) =>
        request(app)
          .patch(`/api/tasks/${createdTasks[idx]._id}/move`)
          .set('Authorization', `Bearer ${u.token}`)
          .send({ status: idx % 3 === 0 ? 'done' : 'in_progress', position: idx % 5 })
      )
    );

    // Wait briefly for in-flight Socket.IO frames to settle
    await new Promise((r) => setTimeout(r, 1200));
    const elapsedMs = Date.now() - start;

    // 5. Fetch authoritative MongoDB state
    const dbRes = await request(app)
      .get(`/api/tasks/board/${boardId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    const dbTasks = dbRes.body.data.tasks;
    const canonicalSignature = dbTasks
      .map((t) => `${t._id}:${t.status}:${t.position}`)
      .sort()
      .join('|');

    let matchedClients = 0;
    for (let i = 0; i < USER_COUNT; i += 1) {
      const state = Array.from(clientStates.get(i).values());
      const sig = state
        .map((t) => `${t._id}:${t.status}:${t.position}`)
        .sort()
        .join('|');
      if (sig === canonicalSignature) {
        matchedClients += 1;
      }
    }

    sockets.forEach((s) => s.disconnect());

    console.warn(
      JSON.stringify({
        usersSimulated: USER_COUNT,
        totalOperations: USER_COUNT * 2,
        elapsedMs,
        dbTaskCount: dbTasks.length,
        clientsMatchingCanonicalState: matchedClients,
      })
    );

    if (matchedClients !== USER_COUNT) {
      throw new Error(
        `Convergence mismatch: ${matchedClients}/${USER_COUNT} clients matched canonical DB state`
      );
    }
  } finally {
    await new Promise((resolve) => httpServer.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runLoadTest().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
