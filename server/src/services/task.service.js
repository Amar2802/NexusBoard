import mongoose from 'mongoose';
import Task from '../models/Task.js';
import Board from '../models/Board.js';
import Workspace from '../models/Workspace.js';
import Comment from '../models/Comment.js';
import Activity from '../models/Activity.js';
import { ApiError } from '../utils/ApiError.js';
import { hasRequiredRole } from '../middleware/authorize.js';
import { listTaskActivities, recordActivity } from './activity.service.js';
import { createNotification } from './notification.service.js';
import { emitBoardEvent } from '../sockets/emitter.js';

const boardMoveLocks = new Map();

function withBoardLock(boardId, fn) {
  const key = boardId.toString();
  const prev = boardMoveLocks.get(key) || Promise.resolve();
  const next = prev.then(fn, fn).finally(() => {
    if (boardMoveLocks.get(key) === next) {
      boardMoveLocks.delete(key);
    }
  });
  boardMoveLocks.set(key, next);
  return next;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function takeTaskSnapshot(task) {
  return {
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    position: task.position,
    assignee: task.assignee ? task.assignee.toString() : null,
    dueDate: task.dueDate ? task.dueDate.toISOString() : null,
    labels: [...(task.labels || [])],
    subtasks: (task.subtasks || []).map((s) => ({
      title: s.title,
      completed: Boolean(s.completed),
    })),
    archived: Boolean(task.archived),
  };
}

async function loadAuthorizedTask(taskId, userId, minRole = 'member') {
  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new ApiError(400, 'Invalid task ID', 'INVALID_ID');
  }

  const task = await Task.findById(taskId);
  if (!task) {
    throw new ApiError(404, 'Task not found', 'TASK_NOT_FOUND');
  }

  const workspace = await Workspace.findById(task.workspace);
  const role = workspace ? workspace.getMemberRole(userId) : null;
  if (!role) {
    throw new ApiError(403, 'You do not have access to this task', 'FORBIDDEN');
  }
  if (!hasRequiredRole(role, minRole)) {
    throw new ApiError(403, 'Insufficient permissions for this operation', 'FORBIDDEN');
  }

  return { task, workspace, role };
}

function populateTaskQuery(query) {
  return query
    .populate('assignee', 'name email avatarColor')
    .populate('createdBy', 'name email avatarColor');
}

export async function listBoardTasks(boardId, filters = {}) {
  const query = { board: boardId };

  if (filters.includeArchived !== 'true') {
    query.archived = { $ne: true };
  }
  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.priority) {
    query.priority = filters.priority;
  }
  if (filters.label) {
    query.labels = filters.label;
  }
  if (filters.assignee) {
    if (filters.assignee === 'unassigned') {
      query.assignee = null;
    } else if (mongoose.Types.ObjectId.isValid(filters.assignee)) {
      query.assignee = filters.assignee;
    } else {
      throw new ApiError(400, 'Invalid assignee filter ID', 'INVALID_ID');
    }
  }
  if (filters.search) {
    const rx = { $regex: escapeRegex(filters.search), $options: 'i' };
    query.$or = [{ title: rx }, { description: rx }];
  }

  if (filters.dueFilter) {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const endOfWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    if (filters.dueFilter === 'overdue') {
      query.dueDate = { $ne: null, $lt: now };
      query.status = query.status || { $ne: 'done' };
    } else if (filters.dueFilter === 'today') {
      query.dueDate = { $gte: startOfDay, $lte: endOfDay };
    } else if (filters.dueFilter === 'this_week') {
      query.dueDate = { $gte: startOfDay, $lte: endOfWeek };
    } else if (filters.dueFilter === 'upcoming') {
      query.dueDate = { $gt: endOfDay };
    } else if (filters.dueFilter === 'none') {
      query.dueDate = null;
    }
  }

  return populateTaskQuery(Task.find(query).sort({ position: 1, createdAt: 1 })).lean();
}

export async function listMyTasks(userId, filters = {}) {
  const query = { assignee: userId, archived: { $ne: true } };
  if (filters.status) query.status = filters.status;
  if (filters.priority) query.priority = filters.priority;
  if (filters.search) {
    query.title = { $regex: escapeRegex(filters.search), $options: 'i' };
  }

  return Task.find(query)
    .sort({ dueDate: 1, updatedAt: -1 })
    .populate('board', 'title')
    .populate('workspace', 'name')
    .populate('assignee', 'name email avatarColor')
    .populate('createdBy', 'name email avatarColor')
    .lean();
}

export async function createTask(board, workspace, actorId, data) {
  if (data.assignee && !workspace.isMember(data.assignee)) {
    throw new ApiError(400, 'Assignee must be a member of this workspace', 'INVALID_ASSIGNEE');
  }

  const lastTask = await Task.findOne({ board: board._id, status: data.status, archived: { $ne: true } })
    .sort({ position: -1 })
    .select('position')
    .lean();

  const nextPosition = lastTask ? lastTask.position + 1000 : 1000;

  const task = await Task.create({
    title: data.title,
    description: data.description || '',
    board: board._id,
    workspace: workspace._id,
    status: data.status,
    priority: data.priority,
    position: nextPosition,
    assignee: data.assignee || null,
    createdBy: actorId,
    dueDate: data.dueDate ? new Date(data.dueDate) : null,
    labels: data.labels || [],
    subtasks: data.subtasks || [],
  });

  await Board.updateOne({ _id: board._id }, { $set: { updatedAt: new Date() } });

  await recordActivity({
    workspace: workspace._id,
    board: board._id,
    task: task._id,
    actor: actorId,
    action: 'task.created',
    resourceType: 'task',
    resourceId: task._id,
    summary: `Created task "${task.title}"`,
    metadata: { status: task.status, priority: task.priority },
  });

  if (task.assignee) {
    await createNotification({
      userId: task.assignee,
      actorId,
      workspaceId: workspace._id,
      boardId: board._id,
      taskId: task._id,
      type: 'assigned',
      message: `You were assigned to "${task.title}"`,
    });
  }

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();

  emitBoardEvent(board._id, 'task:created', {
    task: populated,
    actorId: actorId.toString(),
  });

  return populated;
}

export async function getTaskDetails(taskId, userId) {
  const { task } = await loadAuthorizedTask(taskId, userId, 'viewer');
  const [populatedTask, comments, history] = await Promise.all([
    populateTaskQuery(Task.findById(task._id)).lean(),
    Comment.find({ task: task._id })
      .sort({ createdAt: 1 })
      .populate('author', 'name email avatarColor')
      .lean(),
    listTaskActivities(task._id),
  ]);

  return { task: populatedTask, comments, history };
}

export async function updateTask(taskId, userId, updates) {
  const { task, workspace } = await loadAuthorizedTask(taskId, userId, 'member');

  if (updates.expectedVersion !== undefined && task.version !== updates.expectedVersion) {
    const latest = await populateTaskQuery(Task.findById(task._id)).lean();
    throw new ApiError(
      409,
      'Task was modified by another user. Board synced to latest version.',
      'VERSION_CONFLICT',
      { latestTask: latest }
    );
  }

  if (updates.assignee !== undefined && updates.assignee !== null) {
    if (!workspace.isMember(updates.assignee)) {
      throw new ApiError(400, 'Assignee must be a member of this workspace', 'INVALID_ASSIGNEE');
    }
  }

  const previousSnapshot = takeTaskSnapshot(task);
  const prevStatus = task.status;
  const prevPriority = task.priority;
  const prevAssignee = task.assignee ? task.assignee.toString() : null;

  const setFields = {};
  if (updates.title !== undefined) setFields.title = updates.title;
  if (updates.description !== undefined) setFields.description = updates.description;
  if (updates.priority !== undefined) setFields.priority = updates.priority;
  if (updates.assignee !== undefined) setFields.assignee = updates.assignee;
  if (updates.dueDate !== undefined) {
    setFields.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
  }
  if (updates.labels !== undefined) setFields.labels = updates.labels;
  if (updates.subtasks !== undefined) setFields.subtasks = updates.subtasks;

  if (updates.status !== undefined && updates.status !== prevStatus) {
    const lastInTarget = await Task.findOne({ board: task.board, status: updates.status, archived: { $ne: true } })
      .sort({ position: -1 })
      .select('position')
      .lean();
    setFields.status = updates.status;
    setFields.position = lastInTarget ? lastInTarget.position + 1000 : 1000;
  }

  const filter = { _id: task._id };
  if (updates.expectedVersion !== undefined) {
    filter.version = updates.expectedVersion;
  }

  const updatedTask = await Task.findOneAndUpdate(
    filter,
    { $set: setFields, $inc: { version: 1 } },
    { new: true, runValidators: true }
  );

  if (!updatedTask) {
    const latest = await populateTaskQuery(Task.findById(task._id)).lean();
    throw new ApiError(
      409,
      'Task was modified by another user. Board synced to latest version.',
      'VERSION_CONFLICT',
      { latestTask: latest }
    );
  }

  await Board.updateOne({ _id: updatedTask.board }, { $set: { updatedAt: new Date() } });

  let action = 'task.updated';
  let summary = `Updated task "${updatedTask.title}"`;
  if (updates.status !== undefined && updates.status !== prevStatus) {
    action = 'task.moved';
    summary = `Moved "${updatedTask.title}" from ${prevStatus} to ${updates.status}`;
  } else if (
    updates.assignee !== undefined &&
    (updates.assignee ? updates.assignee.toString() : null) !== prevAssignee
  ) {
    action = 'task.assigned';
    summary = updates.assignee ? `Assigned "${updatedTask.title}"` : `Unassigned "${updatedTask.title}"`;
  } else if (updates.priority !== undefined && updates.priority !== prevPriority) {
    summary = `Changed priority of "${updatedTask.title}" to ${updates.priority}`;
  }

  await recordActivity({
    workspace: updatedTask.workspace,
    board: updatedTask.board,
    task: updatedTask._id,
    actor: userId,
    action,
    resourceType: 'task',
    resourceId: updatedTask._id,
    summary,
    undoData: {
      type: 'task_snapshot',
      taskId: updatedTask._id.toString(),
      expectedNewVersion: updatedTask.version,
      previous: previousSnapshot,
    },
  });

  if (
    updates.assignee &&
    updates.assignee.toString() !== prevAssignee
  ) {
    await createNotification({
      userId: updates.assignee,
      actorId: userId,
      workspaceId: updatedTask.workspace,
      boardId: updatedTask.board,
      taskId: updatedTask._id,
      type: 'assigned',
      message: `You were assigned to "${updatedTask.title}"`,
    });
  }

  const populated = await populateTaskQuery(Task.findById(updatedTask._id)).lean();

  emitBoardEvent(updatedTask.board, 'task:updated', {
    task: populated,
    actorId: userId.toString(),
  });

  return populated;
}

export async function moveTask(taskId, userId, { status: targetStatus, position: targetIndex, expectedVersion }) {
  const { task } = await loadAuthorizedTask(taskId, userId, 'member');

  return withBoardLock(task.board, async () => {
    const freshTask = await Task.findById(task._id);
    if (!freshTask) {
      throw new ApiError(404, 'Task not found', 'TASK_NOT_FOUND');
    }

    if (expectedVersion !== undefined && freshTask.version !== expectedVersion) {
      const latest = await populateTaskQuery(Task.findById(freshTask._id)).lean();
      throw new ApiError(
        409,
        'Task order was updated by another user. Board synced.',
        'VERSION_CONFLICT',
        { latestTask: latest }
      );
    }

    const previousSnapshot = takeTaskSnapshot(freshTask);
    const fromStatus = freshTask.status;

    const targetColumnTasks = await Task.find({
      board: freshTask.board,
      status: targetStatus,
      archived: { $ne: true },
      _id: { $ne: freshTask._id },
    })
      .sort({ position: 1, _id: 1 })
      .select('_id position')
      .lean();

    const clampedIndex = Math.max(0, Math.min(targetIndex, targetColumnTasks.length));
    const prevTask = clampedIndex > 0 ? targetColumnTasks[clampedIndex - 1] : null;
    const nextTask = clampedIndex < targetColumnTasks.length ? targetColumnTasks[clampedIndex] : null;

    const prevPos = prevTask ? prevTask.position : 0;
    const nextPos = nextTask ? nextTask.position : prevPos + 2000;
    const gap = nextPos - prevPos;

    let columnPositions = [];
    const nextVersion = freshTask.version + 1;

    if (gap >= 0.001 && prevPos >= 0) {
      const newPosition = prevTask && nextTask
        ? (prevPos + nextPos) / 2
        : nextTask
        ? nextPos / 2
        : prevPos + 1000;

      await Task.updateOne(
        { _id: freshTask._id },
        { $set: { status: targetStatus, position: newPosition }, $inc: { version: 1 } }
      );

      targetColumnTasks.splice(clampedIndex, 0, { _id: freshTask._id, position: newPosition });
      columnPositions = [{ _id: freshTask._id.toString(), position: newPosition }];
    } else {
      targetColumnTasks.splice(clampedIndex, 0, { _id: freshTask._id });
      const bulkOps = targetColumnTasks.map((item, idx) => {
        const pos = (idx + 1) * 1000;
        const isMovedTask = item._id.toString() === freshTask._id.toString();
        return {
          updateOne: {
            filter: { _id: item._id },
            update: isMovedTask
              ? { $set: { status: targetStatus, position: pos }, $inc: { version: 1 } }
              : { $set: { position: pos } },
          },
        };
      });
      if (bulkOps.length > 0) {
        await Task.bulkWrite(bulkOps);
      }
      columnPositions = targetColumnTasks.map((t, idx) => ({
        _id: t._id.toString(),
        position: (idx + 1) * 1000,
      }));
    }

    await Board.updateOne({ _id: freshTask.board }, { $set: { updatedAt: new Date() } });

    const summary =
      fromStatus !== targetStatus
        ? `Moved "${freshTask.title}" from ${fromStatus} to ${targetStatus}`
        : `Reordered "${freshTask.title}" in ${targetStatus}`;

    await recordActivity({
      workspace: freshTask.workspace,
      board: freshTask.board,
      task: freshTask._id,
      actor: userId,
      action: 'task.moved',
      resourceType: 'task',
      resourceId: freshTask._id,
      summary,
      metadata: { fromStatus, toStatus: targetStatus, targetIndex: clampedIndex },
      undoData: {
        type: 'task_snapshot',
        taskId: freshTask._id.toString(),
        expectedNewVersion: nextVersion,
        previous: previousSnapshot,
      },
    });

    const populated = await populateTaskQuery(Task.findById(freshTask._id)).lean();

    emitBoardEvent(freshTask.board, 'task:moved', {
      task: populated,
      fromStatus,
      toStatus: targetStatus,
      columnPositions,
      actorId: userId.toString(),
    });

    return { task: populated, columnPositions };
  });
}

export async function archiveTask(taskId, userId, archived) {
  const { task } = await loadAuthorizedTask(taskId, userId, 'member');
  const previousSnapshot = takeTaskSnapshot(task);

  task.archived = archived;
  task.archivedAt = archived ? new Date() : null;
  task.version += 1;
  await task.save();

  await recordActivity({
    workspace: task.workspace,
    board: task.board,
    task: task._id,
    actor: userId,
    action: archived ? 'task.archived' : 'task.restored',
    resourceType: 'task',
    resourceId: task._id,
    summary: `${archived ? 'Archived' : 'Restored'} task "${task.title}"`,
    undoData: {
      type: 'task_snapshot',
      taskId: task._id.toString(),
      expectedNewVersion: task.version,
      previous: previousSnapshot,
    },
  });

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();
  emitBoardEvent(task.board, 'task:updated', {
    task: populated,
    actorId: userId.toString(),
  });

  return populated;
}

export async function undoUserLastBoardAction(boardId, userId) {
  const lastActivity = await Activity.findOne({
    board: boardId,
    actor: userId,
    undoneAt: null,
    'undoData.type': 'task_snapshot',
  }).sort({ createdAt: -1 });

  if (!lastActivity) {
    throw new ApiError(404, 'No recent action available to undo', 'NOTHING_TO_UNDO');
  }

  const { taskId, expectedNewVersion, previous } = lastActivity.undoData;
  const task = await Task.findById(taskId);
  if (!task) {
    throw new ApiError(409, 'Cannot undo because the card was deleted', 'UNDO_CONFLICT');
  }

  if (task.version !== expectedNewVersion) {
    throw new ApiError(
      409,
      'Cannot undo because another user modified this card since your last action',
      'UNDO_CONFLICT'
    );
  }

  Object.assign(task, {
    title: previous.title,
    description: previous.description,
    status: previous.status,
    priority: previous.priority,
    position: previous.position,
    assignee: previous.assignee,
    dueDate: previous.dueDate ? new Date(previous.dueDate) : null,
    labels: previous.labels,
    subtasks: previous.subtasks,
    archived: previous.archived,
    archivedAt: previous.archived ? new Date() : null,
  });
  task.version += 1;
  await task.save();

  lastActivity.undoneAt = new Date();
  await lastActivity.save();

  await recordActivity({
    workspace: task.workspace,
    board: task.board,
    task: task._id,
    actor: userId,
    action: 'task.undone',
    resourceType: 'task',
    resourceId: task._id,
    summary: `Undid last change on "${task.title}"`,
  });

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();
  emitBoardEvent(task.board, 'task:updated', {
    task: populated,
    actorId: userId.toString(),
  });

  return { task: populated };
}

export async function deleteTask(taskId, userId) {
  const { task } = await loadAuthorizedTask(taskId, userId, 'member');
  const taskIdStr = task._id.toString();
  const boardId = task.board;
  const workspaceId = task.workspace;
  const title = task.title;

  await Promise.all([
    Comment.deleteMany({ task: task._id }),
    Task.deleteOne({ _id: task._id }),
  ]);

  await Board.updateOne({ _id: boardId }, { $set: { updatedAt: new Date() } });

  await recordActivity({
    workspace: workspaceId,
    board: boardId,
    actor: userId,
    action: 'task.deleted',
    resourceType: 'task',
    resourceId: task._id,
    summary: `Deleted task "${title}"`,
  });

  emitBoardEvent(boardId, 'task:deleted', {
    taskId: taskIdStr,
    boardId: boardId.toString(),
    actorId: userId.toString(),
  });

  return { deleted: true };
}

export async function addTaskComment(taskId, userId, content) {
  const { task, workspace } = await loadAuthorizedTask(taskId, userId, 'member');

  const comment = await Comment.create({
    task: task._id,
    board: task.board,
    workspace: task.workspace,
    author: userId,
    content,
  });

  await recordActivity({
    workspace: task.workspace,
    board: task.board,
    task: task._id,
    actor: userId,
    action: 'task.commented',
    resourceType: 'comment',
    resourceId: comment._id,
    summary: `Commented on "${task.title}"`,
  });

  // Notify @mentioned workspace members
  const mentionMatches = content.match(/@([a-zA-Z0-9._-]+)/g);
  if (mentionMatches) {
    await workspace.populate('members.user', 'name');
    const tokens = mentionMatches.map((m) => m.slice(1).toLowerCase());
    const notified = new Set();

    for (const m of workspace.members) {
      const memberUser = m.user;
      if (!memberUser) continue;
      const fullName = memberUser.name.toLowerCase();
      const firstName = fullName.split(' ')[0];
      if (tokens.includes(firstName) || tokens.includes(fullName.replace(/\s+/g, ''))) {
        const targetId = memberUser._id.toString();
        if (!notified.has(targetId)) {
          notified.add(targetId);
          await createNotification({
            userId: targetId,
            actorId: userId,
            workspaceId: task.workspace,
            boardId: task.board,
            taskId: task._id,
            type: 'mentioned',
            message: `Mentioned you in "${task.title}"`,
          });
        }
      }
    }
  }

  const populated = await Comment.findById(comment._id)
    .populate('author', 'name email avatarColor')
    .lean();

  emitBoardEvent(task.board, 'task:commented', {
    taskId: task._id.toString(),
    comment: populated,
    actorId: userId.toString(),
  });

  return populated;
}
