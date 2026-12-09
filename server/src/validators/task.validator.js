import { z } from 'zod';
import { objectIdSchema } from './common.js';

const subtaskSchema = z.object({
  _id: objectIdSchema.optional(),
  title: z.string().trim().min(1, 'Subtask title cannot be empty').max(150),
  completed: z.boolean().default(false),
});

export const createTaskSchema = z.object({
  boardId: objectIdSchema,
  title: z
    .string()
    .trim()
    .min(1, 'Task title is required')
    .max(200, 'Task title cannot exceed 200 characters'),
  description: z
    .string()
    .trim()
    .max(5000, 'Description cannot exceed 5000 characters')
    .optional()
    .default(''),
  status: z.string().trim().min(1).max(60).optional().default('todo'),
  priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  assignee: objectIdSchema.nullable().optional().default(null),
  dueDate: z.string().datetime({ offset: true }).or(z.string().date()).nullable().optional(),
  labels: z
    .array(z.string().trim().min(1).max(30))
    .max(10, 'Maximum 10 labels allowed')
    .optional()
    .default([]),
  subtasks: z.array(subtaskSchema).max(30, 'Maximum 30 subtasks allowed').optional().default([]),
});

export const updateTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title cannot be empty')
    .max(200, 'Task title cannot exceed 200 characters')
    .optional(),
  description: z.string().trim().max(5000, 'Description cannot exceed 5000 characters').optional(),
  status: z.string().trim().min(1).max(60).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  assignee: objectIdSchema.nullable().optional(),
  dueDate: z.string().datetime({ offset: true }).or(z.string().date()).nullable().optional(),
  labels: z
    .array(z.string().trim().min(1).max(30))
    .max(10, 'Maximum 10 labels allowed')
    .optional(),
  subtasks: z.array(subtaskSchema).max(30, 'Maximum 30 subtasks allowed').optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const moveTaskSchema = z.object({
  status: z.string().trim().min(1).max(60),
  position: z.number().int().min(0),
  expectedVersion: z.number().int().positive().optional(),
});

export const taskFilterQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.string().trim().max(60).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  assignee: z.string().trim().optional(),
  label: z.string().trim().max(30).optional(),
  dueFilter: z.enum(['overdue', 'today', 'this_week', 'upcoming', 'none']).optional(),
  includeArchived: z.enum(['true', 'false']).optional(),
});

export const createCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty')
    .max(2000, 'Comment cannot exceed 2000 characters'),
});

export const taskIdParamSchema = z.object({
  taskId: objectIdSchema,
});

export const boardTasksParamSchema = z.object({
  boardId: objectIdSchema,
});
