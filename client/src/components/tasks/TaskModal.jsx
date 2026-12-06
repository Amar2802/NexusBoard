import { useEffect, useState } from 'react';
import { Trash2, Send, Clock, User as UserIcon } from 'lucide-react';
import api, { getApiErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../common/Modal';
import { Input, Select, Textarea } from '../common/FormControls';
import { Button, IconButton } from '../common/Button';
import { Avatar } from '../common/Feedback';
import { InsetCard } from '../common/Card';

export function TaskModal({
  isOpen,
  onClose,
  boardId,
  members = [],
  initialTask = null,
  defaultStatus = 'todo',
  onSaved,
  onDeleted,
  incomingComment = null,
}) {
  const { addToast } = useToast();
  const isEditing = Boolean(initialTask?._id);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState(defaultStatus);
  const [priority, setPriority] = useState('medium');
  const [assignee, setAssignee] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [labelsInput, setLabelsInput] = useState('');

  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTask) {
      setTitle(initialTask.title || '');
      setDescription(initialTask.description || '');
      setStatus(initialTask.status || 'todo');
      setPriority(initialTask.priority || 'medium');
      setAssignee(initialTask.assignee?._id || initialTask.assignee || '');
      setDueDate(
        initialTask.dueDate ? new Date(initialTask.dueDate).toISOString().slice(0, 10) : ''
      );
      setLabelsInput((initialTask.labels || []).join(', '));

      api
        .get(`/tasks/${initialTask._id}`)
        .then((res) => setComments(res.data.data.comments || []))
        .catch(() => setComments([]));
    } else {
      setTitle('');
      setDescription('');
      setStatus(defaultStatus || 'todo');
      setPriority('medium');
      setAssignee('');
      setDueDate('');
      setLabelsInput('');
      setComments([]);
    }
  }, [isOpen, initialTask, defaultStatus]);

  useEffect(() => {
    if (
      incomingComment &&
      initialTask?._id &&
      incomingComment.taskId === initialTask._id
    ) {
      setComments((prev) => {
        if (prev.some((c) => c._id === incomingComment.comment._id)) return prev;
        return [...prev, incomingComment.comment];
      });
    }
  }, [incomingComment, initialTask?._id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      addToast({ title: 'Task title is required', type: 'warning' });
      return;
    }

    const labels = labelsInput
      .split(',')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 10);

    setSubmitting(true);
    try {
      if (isEditing) {
        const res = await api.patch(`/tasks/${initialTask._id}`, {
          title: title.trim(),
          description: description.trim(),
          status,
          priority,
          assignee: assignee || null,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
          labels,
        });
        onSaved?.(res.data.data.task, true);
        addToast({ title: 'Task updated', type: 'success' });
      } else {
        const res = await api.post('/tasks', {
          boardId,
          title: title.trim(),
          description: description.trim(),
          status,
          priority,
          assignee: assignee || null,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
          labels,
        });
        onSaved?.(res.data.data.task, false);
        addToast({ title: 'Task created', type: 'success' });
      }
      onClose();
    } catch (err) {
      addToast({ title: 'Could not save task', message: getApiErrorMessage(err), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!initialTask?._id) return;
    if (!window.confirm('Delete this task?')) return;
    try {
      await api.delete(`/tasks/${initialTask._id}`);
      onDeleted?.(initialTask._id);
      addToast({ title: 'Task deleted', type: 'info' });
      onClose();
    } catch (err) {
      addToast({ title: 'Delete failed', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !initialTask?._id) return;
    setCommentSubmitting(true);
    try {
      const res = await api.post(`/tasks/${initialTask._id}/comments`, {
        content: commentText.trim(),
      });
      setComments((prev) => {
        if (prev.some((c) => c._id === res.data.data.comment._id)) return prev;
        return [...prev, res.data.data.comment];
      });
      setCommentText('');
    } catch (err) {
      addToast({ title: 'Could not post comment', message: getApiErrorMessage(err), type: 'error' });
    } finally {
      setCommentSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Task Details' : 'Create New Task'}
      subtitle={isEditing ? `Version ${initialTask.version || 1}` : 'Add a task to this board'}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Title"
          placeholder="e.g. Implement Socket.IO reconnection"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        <Textarea
          label="Description"
          placeholder="Add acceptance criteria, notes, or context..."
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={[
              { value: 'todo', label: 'To Do' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'done', label: 'Done' },
            ]}
          />

          <Select
            label="Priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
            ]}
          />

          <Select
            label="Assignee"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
          >
            <option value="">Unassigned</option>
            {members.map((m) => {
              const u = m.user;
              const id = u?._id || u;
              return (
                <option key={id} value={id}>
                  {u?.name || 'Member'}
                </option>
              );
            })}
          </Select>

          <Input
            label="Due Date"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>

        <Input
          label="Labels (comma-separated)"
          placeholder="frontend, urgent, api"
          value={labelsInput}
          onChange={(e) => setLabelsInput(e.target.value)}
        />

        {isEditing && (
          <InsetCard className="p-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5" />
              Created by <strong className="text-text-primary">{initialTask.createdBy?.name || 'Member'}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Created {new Date(initialTask.createdAt).toLocaleString()} · Updated{' '}
              {new Date(initialTask.updatedAt).toLocaleString()}
            </span>
          </InsetCard>
        )}

        <div className="flex items-center justify-between pt-2">
          {isEditing ? (
            <IconButton
              label="Delete task"
              onClick={handleDelete}
              className="text-danger"
            >
              <Trash2 className="w-4 h-4" />
            </IconButton>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {isEditing ? 'Save Changes' : 'Create Task'}
            </Button>
          </div>
        </div>
      </form>

      {/* Comments Section (for existing tasks) */}
      {isEditing && (
        <div className="mt-6 pt-5 border-t border-border space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
            Comments ({comments.length})
          </h3>

          <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
            {comments.length === 0 ? (
              <p className="text-xs text-text-secondary">No comments yet. Start the discussion.</p>
            ) : (
              comments.map((c) => (
                <InsetCard key={c._id} className="p-3 flex items-start gap-2.5">
                  <Avatar user={c.author} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-text-primary">
                        {c.author?.name}
                      </span>
                      <span className="text-[10px] text-text-secondary">
                        {new Date(c.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs text-text-primary mt-1 whitespace-pre-wrap">
                      {c.content}
                    </p>
                  </div>
                </InsetCard>
              ))
            )}
          </div>

          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Write a comment..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              className="neu-inset flex-1 px-3.5 py-2 text-xs rounded-xl text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            <Button type="submit" size="sm" loading={commentSubmitting}>
              <Send className="w-3.5 h-3.5" />
              Post
            </Button>
          </form>
        </div>
      )}
    </Modal>
  );
}
