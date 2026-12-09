import mongoose from 'mongoose';
import Workspace from '../models/Workspace.js';
import Board from '../models/Board.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const ROLE_RANK = {
  viewer: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export function hasRequiredRole(userRole, minRole = 'viewer') {
  if (!userRole) return false;
  return (ROLE_RANK[userRole] || 0) >= (ROLE_RANK[minRole] || 0);
}

export function requireWorkspaceMember(minRole = 'member', paramName = 'workspaceId') {
  return asyncHandler(async (req, _res, next) => {
    const workspaceId = req.params[paramName] || req.body?.workspaceId || req.body?.workspace;
    if (!workspaceId || !mongoose.Types.ObjectId.isValid(workspaceId)) {
      throw new ApiError(400, 'Invalid workspace ID', 'INVALID_ID');
    }

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      throw new ApiError(404, 'Workspace not found', 'WORKSPACE_NOT_FOUND');
    }

    const role = workspace.getMemberRole(req.user._id);
    if (!role) {
      throw new ApiError(403, 'You do not have access to this workspace', 'FORBIDDEN');
    }

    if (!hasRequiredRole(role, minRole)) {
      throw new ApiError(403, 'Insufficient workspace permissions', 'FORBIDDEN');
    }

    req.workspace = workspace;
    req.workspaceRole = role;
    next();
  });
}

export function requireBoardAccess(minRole = 'member', paramName = 'boardId') {
  return asyncHandler(async (req, _res, next) => {
    const boardId = req.params[paramName] || req.body?.boardId || req.body?.board;
    if (!boardId || !mongoose.Types.ObjectId.isValid(boardId)) {
      throw new ApiError(400, 'Invalid board ID', 'INVALID_ID');
    }

    const board = await Board.findById(boardId);
    if (!board) {
      throw new ApiError(404, 'Board not found', 'BOARD_NOT_FOUND');
    }

    const workspace = await Workspace.findById(board.workspace);
    if (!workspace) {
      throw new ApiError(404, 'Parent workspace not found', 'WORKSPACE_NOT_FOUND');
    }

    const role = workspace.getMemberRole(req.user._id);
    if (!role) {
      throw new ApiError(403, 'You do not have access to this board', 'FORBIDDEN');
    }

    if (!hasRequiredRole(role, minRole)) {
      throw new ApiError(403, 'Insufficient permissions for this board', 'FORBIDDEN');
    }

    req.board = board;
    req.workspace = workspace;
    req.workspaceRole = role;
    next();
  });
}
