import { Router } from 'express';
import * as boardController from '../controllers/board.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireBoardAccess, requireWorkspaceMember } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  boardIdParamSchema,
  createBoardSchema,
  updateBoardSchema,
  workspaceBoardsParamSchema,
} from '../validators/board.validator.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/workspace/:workspaceId',
  validate(workspaceBoardsParamSchema, 'params'),
  requireWorkspaceMember('member'),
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
  requireBoardAccess('member'),
  boardController.getBoard
);

router.patch(
  '/:boardId',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('member'),
  validate(updateBoardSchema),
  boardController.updateBoard
);

router.delete(
  '/:boardId',
  validate(boardIdParamSchema, 'params'),
  requireBoardAccess('admin'),
  boardController.deleteBoard
);

export default router;
