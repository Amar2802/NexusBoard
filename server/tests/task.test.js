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

describe('Task CRUD, Filtering, Ordering & Comments API', () => {
  let owner;
  let member;
  let outsider;
  let workspaceId;
  let boardId;

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
    owner = await createUser('Task Owner', 'towner@example.com');
    member = await createUser('Task Member', 'tmember@example.com');
    outsider = await createUser('Task Outsider', 'toutsider@example.com');

    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Dev Team' });
    workspaceId = wsRes.body.data.workspace._id;

    await request(app)
      .post(`/api/workspaces/${workspaceId}/members`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: member.user.email, role: 'member' });

    const boardRes = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ workspaceId, title: 'Sprint 1' });
    boardId = boardRes.body.data.board._id;
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  it('creates, updates, filters, reorders, comments on, and deletes tasks', async () => {
    // Create 2 tasks
    const t1Res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        boardId,
        title: 'Implement JWT Auth',
        description: 'Add middleware and tests',
        priority: 'high',
        status: 'todo',
        assignee: member.user._id,
        labels: ['backend', 'security'],
        subtasks: [
          { title: 'Write Zod schema', completed: true },
          { title: 'Add unit tests', completed: false },
        ],
      });
    expect(t1Res.status).toBe(201);
    const t1 = t1Res.body.data.task;
    expect(t1.subtasks).toHaveLength(2);
    expect(t1.subtasks[0].completed).toBe(true);

    const t2Res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${member.token}`)
      .send({
        boardId,
        title: 'Build Kanban UI',
        priority: 'medium',
        status: 'todo',
      });
    expect(t2Res.status).toBe(201);
    const t2 = t2Res.body.data.task;

    // Reject assigning an outsider
    const invalidAssign = await request(app)
      .patch(`/api/tasks/${t1._id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ assignee: outsider.user._id });
    expect(invalidAssign.status).toBe(400);

    // Search & filter
    const searchRes = await request(app)
      .get(`/api/tasks/board/${boardId}?search=JWT&priority=high`)
      .set('Authorization', `Bearer ${member.token}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.tasks).toHaveLength(1);
    expect(searchRes.body.data.tasks[0]._id).toBe(t1._id);

    // Move task t2 to index 0 in 'in_progress'
    const moveRes = await request(app)
      .patch(`/api/tasks/${t2._id}/move`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ status: 'in_progress', position: 0 });
    expect(moveRes.status).toBe(200);
    expect(moveRes.body.data.task.status).toBe('in_progress');
    expect(moveRes.body.data.task.version).toBe(2);

    // Version conflict check
    const staleUpdate = await request(app)
      .patch(`/api/tasks/${t2._id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ title: 'Stale Edit', expectedVersion: 1 });
    expect(staleUpdate.status).toBe(409);

    // Add comment
    const commentRes = await request(app)
      .post(`/api/tasks/${t1._id}/comments`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ content: 'Auth tests are passing!' });
    expect(commentRes.status).toBe(201);

    // Fetch task details with comments
    const detailRes = await request(app)
      .get(`/api/tasks/${t1._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.comments).toHaveLength(1);

    // Outsider cannot modify or delete task
    const outsiderDel = await request(app)
      .delete(`/api/tasks/${t1._id}`)
      .set('Authorization', `Bearer ${outsider.token}`);
    expect(outsiderDel.status).toBe(403);

    // Activity history recorded
    const actRes = await request(app)
      .get(`/api/workspaces/${workspaceId}/activities`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(actRes.status).toBe(200);
    expect(actRes.body.data.activities.length).toBeGreaterThanOrEqual(4);

    // Reject invalid task data (empty title)
    const invalidTaskRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ boardId, title: '' });
    expect(invalidTaskRes.status).toBe(400);

    // Reject invalid board reference
    const missingBoardRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ boardId: '507f1f77bcf86cd799439011', title: 'Ghost Task' });
    expect(missingBoardRes.status).toBe(404);

    // Reject unauthorized task creation by outsider
    const outsiderCreateRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ boardId, title: 'Unauthorized Task' });
    expect(outsiderCreateRes.status).toBe(403);

    // Create task with overdue dueDate and verify dueFilter=overdue
    const pastDate = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        boardId,
        title: 'Overdue Security Audit',
        dueDate: pastDate,
        priority: 'high',
      });

    const overdueRes = await request(app)
      .get(`/api/tasks/board/${boardId}?dueFilter=overdue`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(overdueRes.status).toBe(200);
    expect(overdueRes.body.data.tasks.some((t) => t.title === 'Overdue Security Audit')).toBe(true);

    // Delete task
    const delRes = await request(app)
      .delete(`/api/tasks/${t1._id}`)
      .set('Authorization', `Bearer ${owner.token}`);
    expect(delRes.status).toBe(200);
  });
});
