import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as boardService from '../services/board.service.js';
import * as activityService from '../services/activity.service.js';
import * as taskService from '../services/task.service.js';

export const listByWorkspace = asyncHandler(async (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const boards = await boardService.listWorkspaceBoards(req.workspace._id, { includeArchived });
  return sendSuccess(res, { data: { boards } });
});

export const createBoard = asyncHandler(async (req, res) => {
  const board = await boardService.createBoard(req.workspace, req.user._id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Board created successfully',
    data: { board },
  });
});

export const getBoard = asyncHandler(async (req, res) => {
  const result = await boardService.getBoardDetails(req.board, req.workspace);
  return sendSuccess(res, {
    data: {
      board: result.board,
      members: result.members,
      role: req.workspaceRole,
    },
  });
});

export const updateBoard = asyncHandler(async (req, res) => {
  const board = await boardService.updateBoard(req.board, req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Board updated successfully',
    data: { board },
  });
});

export const archiveBoard = asyncHandler(async (req, res) => {
  const board = await boardService.archiveBoard(req.board, req.user._id, true);
  return sendSuccess(res, { message: 'Board archived', data: { board } });
});

export const restoreBoard = asyncHandler(async (req, res) => {
  const board = await boardService.archiveBoard(req.board, req.user._id, false);
  return sendSuccess(res, { message: 'Board restored', data: { board } });
});

export const deleteBoard = asyncHandler(async (req, res) => {
  await boardService.deleteBoard(req.board, req.user._id);
  return sendSuccess(res, {
    message: 'Board deleted successfully',
  });
});

export const createList = asyncHandler(async (req, res) => {
  const board = await boardService.createList(req.board, req.user._id, req.body.title);
  return sendSuccess(res, { statusCode: 201, message: 'List created', data: { board } });
});

export const updateList = asyncHandler(async (req, res) => {
  const board = await boardService.updateList(
    req.board,
    req.user._id,
    req.params.listId,
    req.body.title
  );
  return sendSuccess(res, { message: 'List renamed', data: { board } });
});

export const reorderLists = asyncHandler(async (req, res) => {
  const board = await boardService.reorderLists(req.board, req.user._id, req.body.listIds);
  return sendSuccess(res, { message: 'Lists reordered', data: { board } });
});

export const archiveList = asyncHandler(async (req, res) => {
  const board = await boardService.archiveList(req.board, req.user._id, req.params.listId, true);
  return sendSuccess(res, { message: 'List archived', data: { board } });
});

export const restoreList = asyncHandler(async (req, res) => {
  const board = await boardService.archiveList(req.board, req.user._id, req.params.listId, false);
  return sendSuccess(res, { message: 'List restored', data: { board } });
});

export const getBoardActivities = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const result = await activityService.listWorkspaceActivities(req.workspace._id, {
    page,
    limit,
    boardId: req.board._id,
  });
  return sendSuccess(res, { data: { activities: result.items }, meta: result.meta });
});

export const undoLastAction = asyncHandler(async (req, res) => {
  const result = await taskService.undoUserLastBoardAction(req.board._id, req.user._id);
  return sendSuccess(res, { message: 'Action undone', data: result });
});
