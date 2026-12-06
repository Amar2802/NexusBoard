import Workspace from '../models/Workspace.js';
import Board from '../models/Board.js';
import Task from '../models/Task.js';
import Comment from '../models/Comment.js';
import Activity from '../models/Activity.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { recordActivity } from './activity.service.js';

export async function listUserWorkspaces(userId) {
  return Workspace.find({
    $or: [{ owner: userId }, { 'members.user': userId }],
  })
    .sort({ updatedAt: -1 })
    .populate('owner', 'name email avatarColor')
    .populate('members.user', 'name email avatarColor')
    .lean();
}

export async function createWorkspace(userId, { name, description }) {
  const workspace = await Workspace.create({
    name,
    description: description || '',
    owner: userId,
    members: [{ user: userId, role: 'owner' }],
  });

  await recordActivity({
    workspace: workspace._id,
    actor: userId,
    action: 'workspace.created',
    resourceType: 'workspace',
    resourceId: workspace._id,
    summary: `Created workspace "${workspace.name}"`,
  });

  return Workspace.findById(workspace._id)
    .populate('owner', 'name email avatarColor')
    .populate('members.user', 'name email avatarColor');
}

export async function getPopulatedWorkspace(workspaceId) {
  return Workspace.findById(workspaceId)
    .populate('owner', 'name email avatarColor')
    .populate('members.user', 'name email avatarColor');
}

export async function updateWorkspace(workspace, actorId, updates) {
  if (updates.name !== undefined) workspace.name = updates.name;
  if (updates.description !== undefined) workspace.description = updates.description;
  await workspace.save();

  await recordActivity({
    workspace: workspace._id,
    actor: actorId,
    action: 'workspace.updated',
    resourceType: 'workspace',
    resourceId: workspace._id,
    summary: `Updated workspace "${workspace.name}"`,
  });

  return getPopulatedWorkspace(workspace._id);
}

export async function deleteWorkspace(workspace) {
  const workspaceId = workspace._id;
  await Promise.all([
    Task.deleteMany({ workspace: workspaceId }),
    Comment.deleteMany({ workspace: workspaceId }),
    Board.deleteMany({ workspace: workspaceId }),
    Activity.deleteMany({ workspace: workspaceId }),
  ]);
  await Workspace.deleteOne({ _id: workspaceId });
  return { deleted: true };
}

export async function addWorkspaceMember(workspace, actorId, { email, role }) {
  const targetUser = await User.findOne({ email: email.toLowerCase() });
  if (!targetUser) {
    throw new ApiError(404, 'No user found with that email address', 'USER_NOT_FOUND');
  }

  if (workspace.isMember(targetUser._id)) {
    throw new ApiError(409, 'User is already a member of this workspace', 'ALREADY_MEMBER');
  }

  workspace.members.push({ user: targetUser._id, role });
  await workspace.save();

  await recordActivity({
    workspace: workspace._id,
    actor: actorId,
    action: 'workspace.member_added',
    resourceType: 'workspace',
    resourceId: workspace._id,
    summary: `Added ${targetUser.name} as ${role}`,
    metadata: { memberId: targetUser._id, role },
  });

  return getPopulatedWorkspace(workspace._id);
}

export async function updateWorkspaceMemberRole(workspace, actorId, targetMemberId, role) {
  if (workspace.owner.toString() === targetMemberId.toString()) {
    throw new ApiError(400, 'Cannot change the workspace owner role', 'CANNOT_MODIFY_OWNER');
  }

  const member = workspace.members.find((m) => m.user.toString() === targetMemberId.toString());
  if (!member) {
    throw new ApiError(404, 'Member not found in this workspace', 'MEMBER_NOT_FOUND');
  }

  member.role = role;
  await workspace.save();

  await recordActivity({
    workspace: workspace._id,
    actor: actorId,
    action: 'workspace.member_role_updated',
    resourceType: 'workspace',
    resourceId: workspace._id,
    summary: `Updated member role to ${role}`,
    metadata: { memberId: targetMemberId, role },
  });

  return getPopulatedWorkspace(workspace._id);
}

export async function removeWorkspaceMember(workspace, actorId, targetMemberId) {
  if (workspace.owner.toString() === targetMemberId.toString()) {
    throw new ApiError(400, 'Cannot remove the workspace owner', 'CANNOT_REMOVE_OWNER');
  }

  const beforeLen = workspace.members.length;
  workspace.members = workspace.members.filter(
    (m) => m.user.toString() !== targetMemberId.toString()
  );

  if (workspace.members.length === beforeLen) {
    throw new ApiError(404, 'Member not found in this workspace', 'MEMBER_NOT_FOUND');
  }

  await workspace.save();
  await Task.updateMany(
    { workspace: workspace._id, assignee: targetMemberId },
    { $set: { assignee: null } }
  );

  await recordActivity({
    workspace: workspace._id,
    actor: actorId,
    action: 'workspace.member_removed',
    resourceType: 'workspace',
    resourceId: workspace._id,
    summary: 'Removed a member from workspace',
    metadata: { memberId: targetMemberId },
  });

  return getPopulatedWorkspace(workspace._id);
}

export async function getDashboardOverview(userId, workspaceId = null) {
  const userWorkspaces = await Workspace.find({
    $or: [{ owner: userId }, { 'members.user': userId }],
  })
    .select('_id name description members owner updatedAt')
    .lean();

  let workspaceIds = userWorkspaces.map((w) => w._id);
  if (workspaceId) {
    const allowed = workspaceIds.some((id) => id.toString() === workspaceId.toString());
    if (!allowed) {
      throw new ApiError(403, 'You do not have access to this workspace', 'FORBIDDEN');
    }
    workspaceIds = [workspaceId];
  }

  const now = new Date();
  const [
    totalBoards,
    totalTasks,
    completedTasks,
    pendingTasks,
    overdueTasks,
    recentBoards,
    upcomingDeadlines,
    recentActivity,
  ] = await Promise.all([
    Board.countDocuments({ workspace: { $in: workspaceIds } }),
    Task.countDocuments({ workspace: { $in: workspaceIds } }),
    Task.countDocuments({ workspace: { $in: workspaceIds }, status: 'done' }),
    Task.countDocuments({
      workspace: { $in: workspaceIds },
      status: { $in: ['todo', 'in_progress'] },
    }),
    Task.countDocuments({
      workspace: { $in: workspaceIds },
      status: { $ne: 'done' },
      dueDate: { $ne: null, $lt: now },
    }),
    Board.find({ workspace: { $in: workspaceIds } })
      .sort({ updatedAt: -1 })
      .limit(6)
      .populate('workspace', 'name')
      .lean(),
    Task.find({
      workspace: { $in: workspaceIds },
      status: { $ne: 'done' },
      dueDate: { $ne: null },
    })
      .sort({ dueDate: 1 })
      .limit(6)
      .populate('board', 'title')
      .populate('assignee', 'name email avatarColor')
      .lean(),
    Activity.find({ workspace: { $in: workspaceIds } })
      .sort({ createdAt: -1 })
      .limit(15)
      .populate('actor', 'name email avatarColor')
      .populate('board', 'title')
      .lean(),
  ]);

  return {
    metrics: {
      totalWorkspaces: userWorkspaces.length,
      totalBoards,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks,
    },
    workspaces: userWorkspaces,
    recentBoards,
    upcomingDeadlines,
    recentActivity,
  };
}
