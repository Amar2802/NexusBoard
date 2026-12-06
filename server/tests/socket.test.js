import http from 'http';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { io as ioc } from 'socket.io-client';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';
import { initSocketIO } from '../src/sockets/index.js';

const app = createApp();
let httpServer;
let port;

async function createUser(name, email) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123',
  });
  return res.body.data;
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const client = ioc(`http://localhost:${port}`, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      reconnection: false,
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', (err) => reject(err));
  });
}

describe('Socket.IO Real-Time Collaboration & Security', () => {
  beforeAll(async () => {
    await setupTestDB();
    httpServer = http.createServer(app);
    initSocketIO(httpServer);
    await new Promise((resolve) => {
      httpServer.listen(0, () => {
        port = httpServer.address().port;
        resolve();
      });
    });
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await new Promise((resolve) => httpServer.close(resolve));
    await teardownTestDB();
  });

  it('rejects unauthenticated socket connections', async () => {
    await expect(connectSocket(null)).rejects.toThrow(/UNAUTHORIZED/);
    await expect(connectSocket('bad.jwt.token')).rejects.toThrow(/UNAUTHORIZED/);
  });

  it('authorizes board rooms and broadcasts committed task events to connected members', async () => {
    const owner = await createUser('Socket Owner', 'sowner@example.com');
    const member = await createUser('Socket Member', 'smember@example.com');
    const outsider = await createUser('Socket Outsider', 'soutsider@example.com');

    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Realtime Team' });
    const workspaceId = wsRes.body.data.workspace._id;

    await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: member.user.email, role: 'member' });

    const boardRes = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ workspaceId, title: 'Live Board' });
    const boardId = boardRes.body.data.board._id;

    const memberSocket = await connectSocket(member.token);
    const outsiderSocket = await connectSocket(outsider.token);

    try {
      // Member joins board room and receives presence
      const joinMember = await new Promise((resolve) => {
        memberSocket.emit('board:join', boardId, resolve);
      });
      expect(joinMember.ok).toBe(true);
      expect(joinMember.users).toHaveLength(1);
      expect(joinMember.users[0]._id).toBe(member.user._id);

      // Outsider is rejected from joining board room
      const joinOutsider = await new Promise((resolve) => {
        outsiderSocket.emit('board:join', boardId, resolve);
      });
      expect(joinOutsider.ok).toBe(false);

      // Listen for task:created on memberSocket
      const eventPromise = new Promise((resolve) => {
        memberSocket.once('task:created', resolve);
      });

      let outsiderReceived = false;
      outsiderSocket.on('task:created', () => {
        outsiderReceived = true;
      });

      const createRes = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ boardId, title: 'Sync across sockets', priority: 'high' });
      expect(createRes.status).toBe(201);

      const received = await eventPromise;
      expect(received.eventId).toBeTruthy();
      expect(received.task.title).toBe('Sync across sockets');
      expect(outsiderReceived).toBe(false);

      // Verify reconnection & second connected user both receive task:deleted
      const ownerSocket = await connectSocket(owner.token);
      try {
        const presenceOnMember = new Promise((resolve) => memberSocket.once('board:presence', resolve));
        await new Promise((resolve) => ownerSocket.emit('board:join', boardId, resolve));
        const presencePayload = await presenceOnMember;
        expect(presencePayload.users).toHaveLength(2);

        const taskId = createRes.body.data.task._id;

        const typingPromise = new Promise((resolve) => ownerSocket.once('task:typing', resolve));
        memberSocket.emit('task:typing', { boardId, taskId, isTyping: true });
        const typingEvent = await typingPromise;
        expect(typingEvent.isTyping).toBe(true);
        expect(typingEvent.user._id).toBe(member.user._id);

        const memberDelPromise = new Promise((resolve) => memberSocket.once('task:deleted', resolve));
        const ownerDelPromise = new Promise((resolve) => ownerSocket.once('task:deleted', resolve));

        await request(app)
          .delete(`/api/tasks/${taskId}`)
          .set('Authorization', `Bearer ${owner.token}`);

        const [mDel, oDel] = await Promise.all([memberDelPromise, ownerDelPromise]);
        expect(mDel.taskId).toBe(taskId);
        expect(oDel.taskId).toBe(taskId);
      } finally {
        ownerSocket.disconnect();
      }
    } finally {
      memberSocket.disconnect();
      outsiderSocket.disconnect();
    }
  });
});
