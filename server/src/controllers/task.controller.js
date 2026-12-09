import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as taskService from '../services/task.service.js';

export const listByBoard = asyncHandler(async (req, res) => {
  const tasks = await taskService.listBoardTasks(req.board._id, req.query);
  return sendSuccess(res, { data: { tasks } });
});

export const listMyTasks = asyncHandler(async (req, res) => {
  const tasks = await taskService.listMyTasks(req.user._id, req.query);
  return sendSuccess(res, { data: { tasks } });
});

export const createTask = asyncHandler(async (req, res) => {
  const task = await taskService.createTask(req.board, req.workspace, req.user._id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Task created successfully',
    data: { task },
  });
});

export const getTask = asyncHandler(async (req, res) => {
  const result = await taskService.getTaskDetails(req.params.taskId, req.user._id);
  return sendSuccess(res, { data: result });
});

export const updateTask = asyncHandler(async (req, res) => {
  const task = await taskService.updateTask(req.params.taskId, req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Task updated successfully',
    data: { task },
  });
});

export const moveTask = asyncHandler(async (req, res) => {
  const result = await taskService.moveTask(req.params.taskId, req.user._id, req.body);
  return sendSuccess(res, {
    message: 'Task moved successfully',
    data: result,
  });
});

export const archiveTask = asyncHandler(async (req, res) => {
  const task = await taskService.archiveTask(req.params.taskId, req.user._id, true);
  return sendSuccess(res, {
    message: 'Task archived successfully',
    data: { task },
  });
});

export const restoreTask = asyncHandler(async (req, res) => {
  const task = await taskService.archiveTask(req.params.taskId, req.user._id, false);
  return sendSuccess(res, {
    message: 'Task restored successfully',
    data: { task },
  });
});

export const deleteTask = asyncHandler(async (req, res) => {
  await taskService.deleteTask(req.params.taskId, req.user._id);
  return sendSuccess(res, {
    message: 'Task deleted successfully',
  });
});

export const addComment = asyncHandler(async (req, res) => {
  const comment = await taskService.addTaskComment(
    req.params.taskId,
    req.user._id,
    req.body.content
  );
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Comment added successfully',
    data: { comment },
  });
});
