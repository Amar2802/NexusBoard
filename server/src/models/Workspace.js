import mongoose from 'mongoose';

const workspaceMemberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['owner', 'admin', 'member', 'viewer'],
      default: 'member',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Workspace name is required'],
      trim: true,
      minlength: [2, 'Workspace name must be at least 2 characters'],
      maxlength: [100, 'Workspace name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    members: {
      type: [workspaceMemberSchema],
      default: [],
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

workspaceSchema.index({ 'members.user': 1 });
workspaceSchema.index({ owner: 1 });

workspaceSchema.methods.getMemberRole = function getMemberRole(userId) {
  const idStr = userId.toString();
  if (this.owner.toString() === idStr) return 'owner';
  const entry = this.members.find((m) => {
    const memberId = m.user?._id ? m.user._id.toString() : m.user.toString();
    return memberId === idStr;
  });
  return entry ? entry.role : null;
};

workspaceSchema.methods.isMember = function isMember(userId) {
  return this.getMemberRole(userId) !== null;
};

const Workspace = mongoose.model('Workspace', workspaceSchema);
export default Workspace;
