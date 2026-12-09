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
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', reject);
  });
}

describe('Role Permissions, Invite Links, Concurrency, Undo & Live Revocation', () => {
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
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await teardownTestDB();
  });

  it('enforces Owner, Admin, Member, and Viewer permissions across all endpoints', async () => {
    const owner = await createUser('Owner', 'r_owner@example.com');
    const admin = await createUser('Admin', 'r_admin@example.com');
    const member = await createUser('Member', 'r_member@example.com');
    const viewer = await createUser('Viewer', 'r_viewer@example.com');

    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Roles WS' });
    const workspaceId = wsRes.body.data.workspace._id;

    await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: admin.user.email, role: 'admin' });
    await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: member.user.email, role: 'member' });

    // Invite link for Viewer
    const invRes = await request(app)
      .post(`/api/workspaces/${workspaceId}/invites`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'viewer', expiresInHours: 24 });
    expect(invRes.status).toBe(201);

    const acceptRes = await request(app)
      .post(`/api/workspaces/invites/${invRes.body.data.invite.token}/accept`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(acceptRes.status).toBe(200);

    const boardRes = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${member.token}`)
      .send({ workspaceId, title: 'Shared Board' });
    expect(boardRes.status).toBe(201);
    const boardId = boardRes.body.data.board._id;

    const taskRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${member.token}`)
      .send({ boardId, title: 'Member Task' });
    expect(taskRes.status).toBe(201);
    const taskId = taskRes.body.data.task._id;

    // Viewer can read board and tasks
    const vReadBoard = await request(app)
      .get(`/api/boards/${boardId}`)
      .set('Authorization', `Bearer ${viewer.token}`);
    expect(vReadBoard.status).toBe(200);

    // Viewer CANNOT create, update, move, archive, comment, or delete
    const vCreateTask = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ boardId, title: 'Viewer Hack' });
    expect(vCreateTask.status).toBe(403);

    const vUpdateTask = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ title: 'Viewer Edit' });
    expect(vUpdateTask.status).toBe(403);

    const vMoveTask = await request(app)
      .patch(`/api/tasks/${taskId}/move`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ status: 'done', position: 0 });
    expect(vMoveTask.status).toBe(403);

    const vComment = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ content: 'Viewer comment' });
    expect(vComment.status).toBe(403);

    // Member cannot delete board (requires Admin+)
    const mDeleteBoard = await request(app)
      .delete(`/api/boards/${boardId}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(mDeleteBoard.status).toBe(403);

    // Admin cannot delete workspace (requires Owner)
    const aDeleteWs = await request(app)
      .delete(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(aDeleteWs.status).toBe(403);
  });

  it('handles two users editing/moving concurrently, undo, and live member revocation', async () => {
    const owner = await createUser('User A', 'ua@example.com');
    const member = await createUser('User B', 'ub@example.com');

    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Concurrency WS' });
    const workspaceId = wsRes.body.data.workspace._id;

    await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: member.user.email, role: 'member' });

    const boardRes = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ workspaceId, title: 'Concurrent Board' });
    const boardId = boardRes.body.data.board._id;

    const t1 = (
      await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ boardId, title: 'Card One', assignee: member.user._id })
    ).body.data.task;

    // Member received assignment notification
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${member.token}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.data.notifications.some((n) => n.type === 'assigned')).toBe(true);

    // Two users edit the same card at once
    const [editA, editB] = await Promise.all([
      request(app)
        .patch(`/api/tasks/${t1._id}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ title: 'Edit A', expectedVersion: 1 }),
      request(app)
        .patch(`/api/tasks/${t1._id}`)
        .set('Authorization', `Bearer ${member.token}`)
        .send({ title: 'Edit B', expectedVersion: 1 }),
    ]);

    const statuses = [editA.status, editB.status].sort();
    expect(statuses).toEqual([200, 409]);

    // Undo works when no one else modified it since
    const undoRes = await request(app)
      .post(`/api/boards/${boardId}/undo`)
      .set('Authorization', `Bearer ${editA.status === 200 ? owner.token : member.token}`);
    expect(undoRes.status).toBe(200);
    expect(undoRes.body.data.task.title).toBe('Card One');

    // Two users moving cards in the same list concurrently
    const t2 = (
      await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ boardId, title: 'Card Two' })
    ).body.data.task;

    await Promise.all([
      request(app)
        .patch(`/api/tasks/${t1._id}/move`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'in_progress', position: 0 }),
      request(app)
        .patch(`/api/tasks/${t2._id}/move`)
        .set('Authorization', `Bearer ${member.token}`)
        .send({ status: 'in_progress', position: 0 }),
    ]);

    const listRes = await request(app)
      .get(`/api/tasks/board/${boardId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    const inProg = listRes.body.data.tasks.filter((t) => t.status === 'in_progress');
    expect(inProg).toHaveLength(2);
    expect(inProg[0].position).not.toBe(inProg[1].position);

    // Removing member revokes their live socket access immediately
    const memberSocket = await connectSocket(member.token);
    try {
      await new Promise((resolve) => memberSocket.emit('board:join', boardId, resolve));
      const revokedPromise = new Promise((resolve) =>
        memberSocket.once('workspace:access_revoked', resolve)
      );

      await request(app)
        .delete(`/api/workspaces/${workspaceId}/members/${member.user._id}`)
        .set('Authorization', `Bearer ${owner.token}`);

      const revokedEvent = await revokedPromise;
      expect(revokedEvent.workspaceId).toBe(workspaceId);
    } finally {
      memberSocket.disconnect();
    }
  });
});
