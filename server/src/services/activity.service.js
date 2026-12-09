import Activity from '../models/Activity.js';

export async function recordActivity({
  workspace,
  board = null,
  task = null,
  actor,
  action,
  resourceType,
  resourceId,
  summary,
  metadata = {},
  undoData = null,
}) {
  return Activity.create({
    workspace,
    board,
    task,
    actor,
    action,
    resourceType,
    resourceId,
    summary,
    metadata,
    undoData,
  });
}

export async function listWorkspaceActivities(workspaceId, { page = 1, limit = 20, boardId = null }) {
  const filter = { workspace: workspaceId };
  if (boardId) {
    filter.board = boardId;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Activity.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actor', 'name email avatarColor')
      .populate('board', 'title')
      .lean(),
    Activity.countDocuments(filter),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function listTaskActivities(taskId) {
  return Activity.find({ task: taskId })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('actor', 'name email avatarColor')
    .lean();
}
