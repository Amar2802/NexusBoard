import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as workspaceService from '../services/workspace.service.js';
import * as activityService from '../services/activity.service.js';

export const getDashboard = asyncHandler(async (req, res) => {
  const workspaceId = req.query.workspaceId || null;
  const overview = await workspaceService.getDashboardOverview(req.user._id, workspaceId);
  return sendSuccess(res, { data: overview });
});

export const listWorkspaces = asyncHandler(async (req, res) => {
  const workspaces = await workspaceService.listUserWorkspaces(req.user._id);
  return sendSuccess(res, { data: { workspaces } });
});

export const createWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.createWorkspace(req.user._id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Workspace created successfully',
    data: { workspace },
  });
});

export const getWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.getPopulatedWorkspace(req.workspace._id);
  return sendSuccess(res, {
    data: { workspace, role: req.workspaceRole },
  });
});

export const updateWorkspace = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.updateWorkspace(req.workspace, req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Workspace updated successfully',
    data: { workspace },
  });
});

export const deleteWorkspace = asyncHandler(async (req, res) => {
  await workspaceService.deleteWorkspace(req.workspace);
  return sendSuccess(res, {
    message: 'Workspace deleted successfully',
  });
});

export const addMember = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.addWorkspaceMember(req.workspace, req.user._id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Member added successfully',
    data: { workspace },
  });
});

export const updateMemberRole = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.updateWorkspaceMemberRole(
    req.workspace,
    req.user._id,
    req.params.memberId,
    req.body.role
  );
  return sendSuccess(res, {
    message: 'Member role updated successfully',
    data: { workspace },
  });
});

export const removeMember = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.removeWorkspaceMember(
    req.workspace,
    req.user._id,
    req.params.memberId
  );
  return sendSuccess(res, {
    message: 'Member removed successfully',
    data: { workspace },
  });
});

export const createInvite = asyncHandler(async (req, res) => {
  const invite = await workspaceService.createWorkspaceInvite(
    req.workspace,
    req.user._id,
    req.body
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Invite link created',
    data: { invite },
  });
});

export const acceptInvite = asyncHandler(async (req, res) => {
  const workspace = await workspaceService.acceptWorkspaceInvite(
    req.params.token,
    req.user._id
  );
  return sendSuccess(res, {
    message: 'Joined workspace successfully',
    data: { workspace },
  });
});

export const getActivities = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const boardId = req.query.boardId || null;
  const result = await activityService.listWorkspaceActivities(req.workspace._id, {
    page,
    limit,
    boardId,
  });
  return sendSuccess(res, {
    data: { activities: result.items },
    meta: result.meta,
  });
});
