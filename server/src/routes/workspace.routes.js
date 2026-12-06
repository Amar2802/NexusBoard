import { Router } from 'express';
import * as workspaceController from '../controllers/workspace.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { requireWorkspaceMember } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { paginationQuerySchema } from '../validators/common.js';
import {
  addMemberSchema,
  createWorkspaceSchema,
  updateMemberRoleSchema,
  updateWorkspaceSchema,
  workspaceIdParamSchema,
  workspaceMemberParamSchema,
} from '../validators/workspace.validator.js';

const router = Router();

router.use(requireAuth);

router.get('/dashboard/overview', workspaceController.getDashboard);

router.get('/', workspaceController.listWorkspaces);
router.post('/', validate(createWorkspaceSchema), workspaceController.createWorkspace);

router.get(
  '/:workspaceId',
  validate(workspaceIdParamSchema, 'params'),
  requireWorkspaceMember('member'),
  workspaceController.getWorkspace
);

router.patch(
  '/:workspaceId',
  validate(workspaceIdParamSchema, 'params'),
  requireWorkspaceMember('admin'),
  validate(updateWorkspaceSchema),
  workspaceController.updateWorkspace
);

router.delete(
  '/:workspaceId',
  validate(workspaceIdParamSchema, 'params'),
  requireWorkspaceMember('owner'),
  workspaceController.deleteWorkspace
);

router.post(
  '/:workspaceId/members',
  validate(workspaceIdParamSchema, 'params'),
  requireWorkspaceMember('admin'),
  validate(addMemberSchema),
  workspaceController.addMember
);

router.patch(
  '/:workspaceId/members/:memberId',
  validate(workspaceMemberParamSchema, 'params'),
  requireWorkspaceMember('owner'),
  validate(updateMemberRoleSchema),
  workspaceController.updateMemberRole
);

router.delete(
  '/:workspaceId/members/:memberId',
  validate(workspaceMemberParamSchema, 'params'),
  requireWorkspaceMember('admin'),
  workspaceController.removeMember
);

router.get(
  '/:workspaceId/activities',
  validate(workspaceIdParamSchema, 'params'),
  requireWorkspaceMember('member'),
  validate(paginationQuerySchema, 'query'),
  workspaceController.getActivities
);

export default router;
