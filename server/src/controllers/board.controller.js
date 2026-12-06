import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as boardService from '../services/board.service.js';

export const listByWorkspace = asyncHandler(async (req, res) => {
  const boards = await boardService.listWorkspaceBoards(req.workspace._id);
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

export const deleteBoard = asyncHandler(async (req, res) => {
  await boardService.deleteBoard(req.board, req.user._id);
  return sendSuccess(res, {
    message: 'Board deleted successfully',
  });
});
