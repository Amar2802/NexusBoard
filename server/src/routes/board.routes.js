import { Router } from 'express';
import * as boardController from '../controllers/board.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireBoardAccess, requireWorkspaceMember } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { paginationQuerySchema } from '../validators/common.js';
import {
  boardIdParamSchema,
  boardListParamSchema,
  createBoardSchema,
  createListSchema,
  reorderListsSchema,
  updateBoardSchema,
  updateListSchema,
  workspaceBoardsParamSchema,
} from '../validators/board.validator.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/workspace/:workspaceId',
  validate(workspaceBoardsParamSchema, 'params'),
  requireWorkspaceMember('viewer'),
  boardController.listByWorkspace
);

router.post(
  '/',
  validate(createBoardSchema),
  requireWorkspaceMember('member', 'workspaceId'),
  boardController.createBoard
);

router.get(
  '/:boardId',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('viewer'),
  boardController.getBoard
);

router.patch(
  '/:boardId',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('member'),
  validate(updateBoardSchema),
  boardController.updateBoard
);

router.patch(
  '/:boardId/archive',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('member'),
  boardController.archiveBoard
);

router.patch(
  '/:boardId/restore',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('member'),
  boardController.restoreBoard
);

router.delete(
  '/:boardId',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('admin'),
  boardController.deleteBoard
);

router.post(
  '/:boardId/lists',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('member'),
  validate(createListSchema),
  boardController.createList
);

router.patch(
  '/:boardId/lists/reorder',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('member'),
  validate(reorderListsSchema),
  boardController.reorderLists
);

router.patch(
  '/:boardId/lists/:listId',
  validate(boardListParamSchema, 'params'),
  requireBoardAccess('member'),
  validate(updateListSchema),
  boardController.updateList
);

router.patch(
  '/:boardId/lists/:listId/archive',
  validate(boardListParamSchema, 'params'),
  requireBoardAccess('member'),
  boardController.archiveList
);

router.patch(
  '/:boardId/lists/:listId/restore',
  validate(boardListParamSchema, 'params'),
  requireBoardAccess('member'),
  boardController.restoreList
);

router.get(
  '/:boardId/activities',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('viewer'),
  validate(paginationQuerySchema, 'query'),
  boardController.getBoardActivities
);

router.post(
  '/:boardId/undo',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('member'),
  boardController.undoLastAction
);

export default router;
