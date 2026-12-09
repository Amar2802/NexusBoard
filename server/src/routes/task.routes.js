import { Router } from 'express';
import * as taskController from '../controllers/task.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireBoardAccess } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  boardTasksParamSchema,
  createCommentSchema,
  createTaskSchema,
  moveTaskSchema,
  taskFilterQuerySchema,
  taskIdParamSchema,
  updateTaskSchema,
} from '../validators/task.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/my', validate(taskFilterQuerySchema, 'query'), taskController.listMyTasks);

router.get(
  '/board/:boardId',
  validate(boardTasksParamSchema, 'params'),
  requireBoardAccess('viewer'),
  validate(taskFilterQuerySchema, 'query'),
  taskController.listByBoard
);

router.post(
  '/',
  validate(createTaskSchema),
  requireBoardAccess('member', 'boardId'),
  taskController.createTask
);

router.get('/:taskId', validate(taskIdParamSchema, 'params'), taskController.getTask);

router.patch(
  '/:taskId',
  validate(taskIdParamSchema, 'params'),
  validate(updateTaskSchema),
  taskController.updateTask
);

router.patch(
  '/:taskId/move',
  validate(taskIdParamSchema, 'params'),
  validate(moveTaskSchema),
  taskController.moveTask
);

router.patch(
  '/:taskId/archive',
  validate(taskIdParamSchema, 'params'),
  taskController.archiveTask
);

router.patch(
  '/:taskId/restore',
  validate(taskIdParamSchema, 'params'),
  taskController.restoreTask
);

router.delete('/:taskId', validate(taskIdParamSchema, 'params'), taskController.deleteTask);

router.post(
  '/:taskId/comments',
  validate(taskIdParamSchema, 'params'),
  validate(createCommentSchema),
  taskController.addComment
);

export default router;
