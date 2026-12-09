import { z } from 'zod';
import { objectIdSchema } from './common.js';

export const createWorkspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Workspace name must be at least 2 characters')
    .max(100, 'Workspace name cannot exceed 100 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description cannot exceed 500 characters')
    .optional()
    .default(''),
});

export const updateWorkspaceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Workspace name must be at least 2 characters')
      .max(100, 'Workspace name cannot exceed 100 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description cannot exceed 500 characters')
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: 'At least one field must be provided to update',
  });

export const addMemberSchema = z.object({
  email: z.string().trim().email('Please provide a valid member email').toLowerCase(),
  role: z.enum(['admin', 'member', 'viewer']).default('member'),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['admin', 'member', 'viewer']),
});

export const createInviteSchema = z.object({
  role: z.enum(['admin', 'member', 'viewer']).default('member'),
  expiresInHours: z.coerce.number().int().min(1).max(168).default(72),
});

export const workspaceIdParamSchema = z.object({
  workspaceId: objectIdSchema,
});

export const workspaceMemberParamSchema = z.object({
  workspaceId: objectIdSchema,
  memberId: objectIdSchema,
});
