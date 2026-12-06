import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { setupTestDB, clearTestDB, teardownTestDB } from './setup.js';
import { createApp } from '../src/app.js';

const app = createApp();

async function createUser(name, email) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password: 'Password123',
  });
  return res.body.data;
}

describe('Workspace & Board API', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  it('creates, updates, manages members, and enforces ownership/permissions', async () => {
    const owner = await createUser('Owner User', 'owner@example.com');
    const member = await createUser('Member User', 'member@example.com');
    const outsider = await createUser('Outsider User', 'outsider@example.com');

    // Create workspace
    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Product Engineering', description: 'Core product team' });

    expect(wsRes.status).toBe(201);
    const workspaceId = wsRes.body.data.workspace._id;

    // Outsider cannot read workspace
    const outsiderRead = await request(app)
      .get(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderRead.status).toBe(403);

    // Owner adds member
    const addRes = await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: member.user.email, role: 'member' });
    expect(addRes.status).toBe(201);
    expect(addRes.body.data.workspace.members).toHaveLength(2);

    // Member can read workspace, but cannot edit workspace or delete it
    const memberRead = await request(app)
      .get(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(memberRead.status).toBe(200);

    const memberDelete = await request(app)
      .delete(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(memberDelete.status).toBe(403);

    // Owner updates workspace
    const updateRes = await request(app)
      .patch(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Platform Engineering' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.workspace.name).toBe('Platform Engineering');

    // Owner removes member
    const removeRes = await request(app)
      .delete(`/api/workspaces/${workspaceId}/members/${member.user._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.data.workspace.members).toHaveLength(1);

    // Owner deletes workspace
    const delRes = await request(app)
      .delete(`/api/workspaces/${workspaceId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delRes.status).toBe(200);
  });

  it('creates, updates, deletes boards and blocks unauthorized access', async () => {
    const owner = await createUser('Board Owner', 'bowner@example.com');
    const outsider = await createUser('Board Outsider', 'boutsider@example.com');

    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Design Studio' });
    const workspaceId = wsRes.body.data.workspace._id;

    // Create board
    const boardRes = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ workspaceId, title: 'Q4 Roadmap', description: 'Release planning' });
    expect(boardRes.status).toBe(201);
    const boardId = boardRes.body.data.board._id;
    expect(boardRes.body.data.board.columns).toHaveLength(3);

    // Outsider blocked from creating board in workspace
    const outsiderCreate = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ workspaceId, title: 'Hack Board' });
    expect(outsiderCreate.status).toBe(403);

    // Invalid workspace reference returns 404
    const invalidWs = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ workspaceId: '507f1f77bcf86cd799439011', title: 'Ghost Board' });
    expect(invalidWs.status).toBe(404);

    // Rename board
    const renameRes = await request(app)
      .patch(`/api/boards/${boardId}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Q1 Roadmap' });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.data.board.title).toBe('Q1 Roadmap');

    // Dashboard overview reflects real board count
    const dashRes = await request(app)
      .get('/api/workspaces/dashboard/overview')
      .set('Authorization', `Bearer ${owner.token}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.metrics.totalBoards).toBe(1);

    // Delete board
    const delRes = await request(app)
      .delete(`/api/boards/${boardId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delRes.status).toBe(200);
  });
});
