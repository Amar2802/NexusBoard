import mongoose from 'mongoose';
import Task from '../models/Task.js';
import Board from '../models/Board.js';
import Workspace from '../models/Workspace.js';
import Comment from '../models/Comment.js';
import { ApiError } from '../utils/ApiError.js';
import { recordActivity } from './activity.service.js';
import { emitBoardEvent } from '../sockets/emitter.js';

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function loadAuthorizedTask(taskId, userId) {
  if (!mongoose.Types.ObjectId.isValid(taskId)) {
    throw new ApiError(400, 'Invalid task ID', 'INVALID_ID');
  }

  const task = await Task.findById(taskId);
  if (!task) {
    throw new ApiError(404, 'Task not found', 'TASK_NOT_FOUND');
  }

  const workspace = await Workspace.findById(task.workspace);
  if (!workspace || !workspace.isMember(userId)) {
    throw new ApiError(403, 'You do not have access to this task', 'FORBIDDEN');
  }

  return { task, workspace };
}

function populateTaskQuery(query) {
  return query
    .populate('assignee', 'name email avatarColor')
    .populate('createdBy', 'name email avatarColor');
}

export async function listBoardTasks(boardId, filters = {}) {
  const query = { board: boardId };

  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.priority) {
    query.priority = filters.priority;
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
    query.title = { $regex: escapeRegex(filters.search), $options: 'i' };
  }

  if (filters.dueFilter) {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (filters.dueFilter === 'overdue') {
      query.dueDate = { $ne: null, $lt: now };
      query.status = query.status || { $ne: 'done' };
    } else if (filters.dueFilter === 'today') {
      query.dueDate = { $gte: startOfDay, $lte: endOfDay };
    } else if (filters.dueFilter === 'upcoming') {
      query.dueDate = { $gt: endOfDay };
    } else if (filters.dueFilter === 'none') {
      query.dueDate = null;
    }
  }

  return populateTaskQuery(Task.find(query).sort({ position: 1, createdAt: 1 })).lean();
}

export async function listMyTasks(userId, filters = {}) {
  const query = { assignee: userId };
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

  const lastTask = await Task.findOne({ board: board._id, status: data.status })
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

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();

  emitBoardEvent(board._id, 'task:created', {
    task: populated,
    actorId: actorId.toString(),
  });

  return populated;
}

export async function getTaskDetails(taskId, userId) {
  const { task } = await loadAuthorizedTask(taskId, userId);
  const [populatedTask, comments] = await Promise.all([
    populateTaskQuery(Task.findById(task._id)).lean(),
    Comment.find({ task: task._id })
      .sort({ createdAt: 1 })
      .populate('author', 'name email avatarColor')
      .lean(),
  ]);

  return { task: populatedTask, comments };
}

export async function updateTask(taskId, userId, updates) {
  const { task, workspace } = await loadAuthorizedTask(taskId, userId);

  if (updates.expectedVersion !== undefined && task.version !== updates.expectedVersion) {
    throw new ApiError(
      409,
      'Task was modified by another user. Please refresh and try again.',
      'VERSION_CONFLICT'
    );
  }

  if (updates.assignee !== undefined && updates.assignee !== null) {
    if (!workspace.isMember(updates.assignee)) {
      throw new ApiError(400, 'Assignee must be a member of this workspace', 'INVALID_ASSIGNEE');
    }
  }

  const prevStatus = task.status;
  const prevPriority = task.priority;
  const prevAssignee = task.assignee ? task.assignee.toString() : null;

  if (updates.title !== undefined) task.title = updates.title;
  if (updates.description !== undefined) task.description = updates.description;
  if (updates.priority !== undefined) task.priority = updates.priority;
  if (updates.assignee !== undefined) task.assignee = updates.assignee;
  if (updates.dueDate !== undefined) {
    task.dueDate = updates.dueDate ? new Date(updates.dueDate) : null;
  }
  if (updates.labels !== undefined) task.labels = updates.labels;
  if (updates.subtasks !== undefined) task.subtasks = updates.subtasks;

  if (updates.status !== undefined && updates.status !== prevStatus) {
    const lastInTarget = await Task.findOne({ board: task.board, status: updates.status })
      .sort({ position: -1 })
      .select('position')
      .lean();
    task.status = updates.status;
    task.position = lastInTarget ? lastInTarget.position + 1000 : 1000;
  }

  task.version += 1;
  await task.save();
  await Board.updateOne({ _id: task.board }, { $set: { updatedAt: new Date() } });

  let action = 'task.updated';
  let summary = `Updated task "${task.title}"`;
  if (updates.status !== undefined && updates.status !== prevStatus) {
    action = 'task.moved';
    summary = `Moved "${task.title}" from ${prevStatus} to ${updates.status}`;
  } else if (
    updates.assignee !== undefined &&
    (updates.assignee ? updates.assignee.toString() : null) !== prevAssignee
  ) {
    action = 'task.assigned';
    summary = updates.assignee ? `Assigned "${task.title}"` : `Unassigned "${task.title}"`;
  } else if (updates.priority !== undefined && updates.priority !== prevPriority) {
    summary = `Changed priority of "${task.title}" to ${updates.priority}`;
  }

  await recordActivity({
    workspace: task.workspace,
    board: task.board,
    task: task._id,
    actor: userId,
    action,
    resourceType: 'task',
    resourceId: task._id,
    summary,
  });

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();

  emitBoardEvent(task.board, 'task:updated', {
    task: populated,
    actorId: userId.toString(),
  });

  return populated;
}

export async function moveTask(taskId, userId, { status: targetStatus, position: targetIndex, expectedVersion }) {
  const { task } = await loadAuthorizedTask(taskId, userId);

  if (expectedVersion !== undefined && task.version !== expectedVersion) {
    throw new ApiError(
      409,
      'Task order was updated by another user. Board synced.',
      'VERSION_CONFLICT'
    );
  }

  const fromStatus = task.status;

  const targetColumnTasks = await Task.find({
    board: task.board,
    status: targetStatus,
    _id: { $ne: task._id },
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

  // Use O(1) midpoint positioning when gap is healthy; rebalance column only when gap collapses
  if (gap >= 0.001 && prevPos >= 0) {
    const newPosition = prevTask && nextTask
      ? (prevPos + nextPos) / 2
      : nextTask
      ? nextPos / 2
      : prevPos + 1000;

    await Task.updateOne(
      { _id: task._id },
      { $set: { status: targetStatus, position: newPosition }, $inc: { version: 1 } }
    );

    targetColumnTasks.splice(clampedIndex, 0, { _id: task._id, position: newPosition });
    columnPositions = [{ _id: task._id.toString(), position: newPosition }];
  } else {
    targetColumnTasks.splice(clampedIndex, 0, { _id: task._id });
    const bulkOps = targetColumnTasks.map((item, idx) => {
      const pos = (idx + 1) * 1000;
      const isMovedTask = item._id.toString() === task._id.toString();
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

  await Board.updateOne({ _id: task.board }, { $set: { updatedAt: new Date() } });

  const summary =
    fromStatus !== targetStatus
      ? `Moved "${task.title}" from ${fromStatus} to ${targetStatus}`
      : `Reordered "${task.title}" in ${targetStatus}`;

  await recordActivity({
    workspace: task.workspace,
    board: task.board,
    task: task._id,
    actor: userId,
    action: 'task.moved',
    resourceType: 'task',
    resourceId: task._id,
    summary,
    metadata: { fromStatus, toStatus: targetStatus, targetIndex: clampedIndex },
  });

  const populated = await populateTaskQuery(Task.findById(task._id)).lean();

  emitBoardEvent(task.board, 'task:moved', {
    task: populated,
    fromStatus,
    toStatus: targetStatus,
    columnPositions,
    actorId: userId.toString(),
  });

  return { task: populated, columnPositions };
}

export async function deleteTask(taskId, userId) {
  const { task } = await loadAuthorizedTask(taskId, userId);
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
  const { task } = await loadAuthorizedTask(taskId, userId);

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
