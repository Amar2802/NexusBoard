import mongoose from 'mongoose';

const ACTIVITY_ACTIONS = [
  'task.created',
  'task.updated',
  'task.deleted',
  'task.moved',
  'task.assigned',
  'task.commented',
  'task.archived',
  'task.restored',
  'task.undone',
  'board.created',
  'board.updated',
  'board.deleted',
  'board.archived',
  'board.restored',
  'list.created',
  'list.updated',
  'list.archived',
  'list.restored',
  'list.reordered',
  'workspace.created',
  'workspace.updated',
  'workspace.member_added',
  'workspace.member_removed',
  'workspace.member_role_updated',
];

const activitySchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    board: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Board',
      default: null,
    },
    task: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: ACTIVITY_ACTIONS,
      required: true,
    },
    resourceType: {
      type: String,
      enum: ['workspace', 'board', 'task', 'comment'],
      required: true,
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    undoData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    undoneAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

activitySchema.index({ workspace: 1, createdAt: -1 });
activitySchema.index({ board: 1, createdAt: -1 });

const Activity = mongoose.model('Activity', activitySchema);
export default Activity;
