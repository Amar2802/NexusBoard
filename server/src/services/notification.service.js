import Notification from '../models/Notification.js';
import Task from '../models/Task.js';
import { emitUserEvent } from '../sockets/emitter.js';

export async function createNotification({
  userId,
  actorId = null,
  workspaceId,
  boardId = null,
  taskId = null,
  type,
  message,
}) {
  if (!userId) return null;
  if (actorId && userId.toString() === actorId.toString()) return null;

  const notification = await Notification.create({
    user: userId,
    actor: actorId,
    workspace: workspaceId,
    board: boardId,
    task: taskId,
    type,
    message,
  });

  const populated = await Notification.findById(notification._id)
    .populate('actor', 'name email avatarColor')
    .lean();

  emitUserEvent(userId, 'notification:new', { notification: populated });
  return populated;
}

export async function syncDueSoonNotifications(userId) {
  const now = new Date();
  const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const dueSoonTasks = await Task.find({
    assignee: userId,
    archived: { $ne: true },
    status: { $ne: 'done' },
    dueDate: { $gte: now, $lte: in24Hours },
  })
    .select('_id title board workspace dueDate')
    .lean();

  if (dueSoonTasks.length === 0) return;

  const existing = await Notification.find({
    user: userId,
    type: 'due_soon',
    task: { $in: dueSoonTasks.map((t) => t._id) },
  })
    .select('task')
    .lean();

  const existingTaskIds = new Set(existing.map((e) => e.task.toString()));

  for (const task of dueSoonTasks) {
    if (!existingTaskIds.has(task._id.toString())) {
      await createNotification({
        userId,
        workspaceId: task.workspace,
        boardId: task.board,
        taskId: task._id,
        type: 'due_soon',
        message: `"${task.title}" is due within 24 hours`,
      });
    }
  }
}

export async function listUserNotifications(userId) {
  await syncDueSoonNotifications(userId);
  return Notification.find({ user: userId })
    .sort({ createdAt: -1 })
    .limit(40)
    .populate('actor', 'name email avatarColor')
    .lean();
}

export async function markNotificationRead(notificationId, userId) {
  return Notification.findOneAndUpdate(
    { _id: notificationId, user: userId },
    { $set: { read: true } },
    { new: true }
  ).lean();
}

export async function markAllNotificationsRead(userId) {
  await Notification.updateMany({ user: userId, read: false }, { $set: { read: true } });
  return { readAll: true };
}
