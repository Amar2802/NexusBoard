import mongoose from 'mongoose';

const DEFAULT_COLUMNS = [
  { id: 'todo', title: 'To Do' },
  { id: 'in_progress', title: 'In Progress' },
  { id: 'done', title: 'Done' },
];

const columnSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      enum: ['todo', 'in_progress', 'done'],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
  },
  { _id: false }
);

const boardSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Board title is required'],
      trim: true,
      minlength: [2, 'Board title must be at least 2 characters'],
      maxlength: [120, 'Board title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    columns: {
      type: [columnSchema],
      default: () => DEFAULT_COLUMNS,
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

boardSchema.index({ workspace: 1, updatedAt: -1 });

const Board = mongoose.model('Board', boardSchema);
export default Board;
