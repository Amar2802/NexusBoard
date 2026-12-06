import { z } from 'zod';
import { objectIdSchema } from './common.js';

export const createBoardSchema = z.object({
  workspaceId: objectIdSchema,
  title: z
    .string()
    .trim()
    .min(2, 'Board title must be at least 2 characters')
    .max(120, 'Board title cannot exceed 120 characters'),
  description: z
    .string()
    .trim()
    .max(500, 'Description cannot exceed 500 characters')
    .optional()
    .default(''),
});

export const updateBoardSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Board title must be at least 2 characters')
      .max(120, 'Board title cannot exceed 120 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description cannot exceed 500 characters')
      .optional(),
  })
  .refine((data) => data.title !== undefined || data.description !== undefined, {
    message: 'At least one field must be provided to update',
  });

export const boardIdParamSchema = z.object({
  boardId: objectIdSchema,
});

export const workspaceBoardsParamSchema = z.object({
  workspaceId: objectIdSchema,
});
