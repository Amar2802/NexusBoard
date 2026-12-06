import Board from '../models/Board.js';
import Task from '../models/Task.js';
import Comment from '../models/Comment.js';
import Activity from '../models/Activity.js';
import { recordActivity } from './activity.service.js';
import { emitBoardEvent } from '../sockets/emitter.js';

export async function listWorkspaceBoards(workspaceId) {
  const boards = await Board.find({ workspace: workspaceId })
    .sort({ updatedAt: -1 })
    .populate('createdBy', 'name email avatarColor')
    .lean();

  // Attach task counts per board efficiently in one aggregation
  const boardIds = boards.map((b) => b._id);
  const counts = await Task.aggregate([
    { $match: { board: { $in: boardIds } } },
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
