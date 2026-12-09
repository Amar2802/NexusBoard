import crypto from 'crypto';
import Board from '../models/Board.js';
import Task from '../models/Task.js';
import Comment from '../models/Comment.js';
import Activity from '../models/Activity.js';
import { ApiError } from '../utils/ApiError.js';
import { recordActivity } from './activity.service.js';
import { emitBoardEvent } from '../sockets/emitter.js';

export async function listWorkspaceBoards(workspaceId, { includeArchived = false } = {}) {
  const filter = { workspace: workspaceId };
  if (!includeArchived) {
    filter.archived = { $ne: true };
  }

  const boards = await Board.find(filter)
    .sort({ updatedAt: -1 })
    .populate('createdBy', 'name email avatarColor')
    .lean();

  const boardIds = boards.map((b) => b._id);
  const counts = await Task.aggregate([
    { $match: { board: { $in: boardIds }, archived: { $ne: true } } },
    {
      $group: {
        _id: '$board',
        total: { $sum: 1 },
        done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
      },
    },
  ]);

  const countMap = new Map(counts.map((c) => [c._id.toString(), { total: c.total, done: c.done }]));

  return boards.map((b) => ({
    ...b,
    taskStats: countMap.get(b._id.toString()) || { total: 0, done: 0 },
  }));
}

export async function createBoard(workspace, actorId, { title, description }) {
  const board = await Board.create({
    title,
    description: description || '',
    workspace: workspace._id,
    createdBy: actorId,
  });

  await recordActivity({
    workspace: workspace._id,
    board: board._id,
    actor: actorId,
    action: 'board.created',
    resourceType: 'board',
    resourceId: board._id,
    summary: `Created board "${board.title}"`,
  });

  return Board.findById(board._id).populate('createdBy', 'name email avatarColor').lean();
}

export async function getBoardDetails(board, workspace) {
  const populatedWorkspace = await workspace.populate('members.user', 'name email avatarColor');
  return {
    board,
    members: populatedWorkspace.members,
  };
}

export async function updateBoard(board, actorId, updates) {
  if (updates.title !== undefined) board.title = updates.title;
  if (updates.description !== undefined) board.description = updates.description;
  await board.save();

  await recordActivity({
    workspace: board.workspace,
    board: board._id,
    actor: actorId,
    action: 'board.updated',
    resourceType: 'board',
    resourceId: board._id,
    summary: `Updated board "${board.title}"`,
  });

  emitBoardEvent(board._id, 'board:updated', {
    board: board.toJSON(),
    actorId: actorId.toString(),
  });

  return board.toJSON();
}

export async function archiveBoard(board, actorId, archived) {
  board.archived = archived;
  board.archivedAt = archived ? new Date() : null;
  await board.save();

  await recordActivity({
    workspace: board.workspace,
    board: board._id,
    actor: actorId,
    action: archived ? 'board.archived' : 'board.restored',
    resourceType: 'board',
    resourceId: board._id,
    summary: `${archived ? 'Archived' : 'Restored'} board "${board.title}"`,
  });

  emitBoardEvent(board._id, 'board:updated', {
    board: board.toJSON(),
    actorId: actorId.toString(),
  });

  return board.toJSON();
}

export async function deleteBoard(board, actorId) {
  const boardId = board._id;
  const boardTitle = board.title;
  const workspaceId = board.workspace;

  await Promise.all([
    Task.deleteMany({ board: boardId }),
    Comment.deleteMany({ board: boardId }),
    Activity.deleteMany({ board: boardId }),
  ]);

  await Board.deleteOne({ _id: boardId });

  await recordActivity({
    workspace: workspaceId,
    actor: actorId,
    action: 'board.deleted',
    resourceType: 'board',
    resourceId: boardId,
    summary: `Deleted board "${boardTitle}"`,
  });

  emitBoardEvent(boardId, 'board:deleted', {
    boardId: boardId.toString(),
    actorId: actorId.toString(),
  });

  return { deleted: true };
}

export async function createList(board, actorId, title) {
  const maxPos = board.columns.reduce((max, col) => Math.max(max, col.position || 0), 0);
  const newCol = {
    id: `list_${crypto.randomBytes(4).toString('hex')}`,
    title,
    position: maxPos + 1000,
    archived: false,
  };
  board.columns.push(newCol);
  await board.save();

  await recordActivity({
    workspace: board.workspace,
    board: board._id,
    actor: actorId,
    action: 'list.created',
    resourceType: 'board',
    resourceId: board._id,
    summary: `Added list "${title}"`,
  });

  emitBoardEvent(board._id, 'board:updated', {
    board: board.toJSON(),
    actorId: actorId.toString(),
  });

  return board.toJSON();
}

export async function updateList(board, actorId, listId, title) {
  const col = board.columns.find((c) => c.id === listId);
  if (!col) {
    throw new ApiError(404, 'List not found', 'LIST_NOT_FOUND');
  }
  col.title = title;
  await board.save();

  await recordActivity({
    workspace: board.workspace,
    board: board._id,
    actor: actorId,
    action: 'list.updated',
    resourceType: 'board',
    resourceId: board._id,
    summary: `Renamed list to "${title}"`,
  });

  emitBoardEvent(board._id, 'board:updated', {
    board: board.toJSON(),
    actorId: actorId.toString(),
  });

  return board.toJSON();
}

export async function reorderLists(board, actorId, listIds) {
  const colMap = new Map(board.columns.map((c) => [c.id, c]));
  const reordered = [];
  let pos = 1000;

  for (const id of listIds) {
    const col = colMap.get(id);
    if (col) {
      col.position = pos;
      reordered.push(col);
      colMap.delete(id);
      pos += 1000;
    }
  }
  for (const remaining of colMap.values()) {
    remaining.position = pos;
    reordered.push(remaining);
    pos += 1000;
  }

  board.columns = reordered;
  await board.save();

  await recordActivity({
    workspace: board.workspace,
    board: board._id,
    actor: actorId,
    action: 'list.reordered',
    resourceType: 'board',
    resourceId: board._id,
    summary: 'Reordered board lists',
  });

  emitBoardEvent(board._id, 'board:updated', {
    board: board.toJSON(),
    actorId: actorId.toString(),
  });

  return board.toJSON();
}

export async function archiveList(board, actorId, listId, archived) {
  const col = board.columns.find((c) => c.id === listId);
  if (!col) {
    throw new ApiError(404, 'List not found', 'LIST_NOT_FOUND');
  }
  col.archived = archived;
  await board.save();

  await recordActivity({
    workspace: board.workspace,
    board: board._id,
    actor: actorId,
    action: archived ? 'list.archived' : 'list.restored',
    resourceType: 'board',
    resourceId: board._id,
    summary: `${archived ? 'Archived' : 'Restored'} list "${col.title}"`,
  });

  emitBoardEvent(board._id, 'board:updated', {
    board: board.toJSON(),
    actorId: actorId.toString(),
  });

  return board.toJSON();
}
