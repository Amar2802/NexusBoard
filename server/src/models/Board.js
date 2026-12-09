import mongoose from 'mongoose';

const DEFAULT_COLUMNS = [
  { id: 'todo', title: 'To Do', position: 1000, archived: false },
  { id: 'in_progress', title: 'In Progress', position: 2000, archived: false },
  { id: 'done', title: 'Done', position: 3000, archived: false },
];

const columnSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    position: {
      type: Number,
      default: 1000,
    },
    archived: {
      type: Boolean,
      default: false,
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
      default: () => DEFAULT_COLUMNS.map((c) => ({ ...c })),
    },
    archived: {
      type: Boolean,
      default: false,
    },
    archivedAt: {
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

boardSchema.index({ workspace: 1, archived: 1, updatedAt: -1 });

const Board = mongoose.model('Board', boardSchema);
export default Board;
