import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, GripVertical, CheckSquare } from 'lucide-react';
import { PriorityBadge } from '../common/Badge';
import { Avatar } from '../common/Feedback';

export function TaskCard({
  task,
  onClick,
  isOverlay = false,
  disabled = false,
  editingUsers = [],
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task._id,
    disabled,
    data: {
      type: 'Task',
      task,
    },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const isOverdue =
    task.dueDate && task.status !== 'done' && new Date(task.dueDate) < new Date();
  const subtasks = task.subtasks || [];
  const completedSubtasks = subtasks.filter((s) => s.completed).length;

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : style}
      onClick={() => onClick?.(task)}
      className={`neu-elevated rounded-xl p-3.5 cursor-pointer hover:border-accent/50 transition-colors select-none ${
        isOverlay ? 'ring-2 ring-accent/50 rotate-[1deg]' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <PriorityBadge priority={task.priority} />
          {task.labels?.slice(0, 2).map((label) => (
            <span
              key={label}
              className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-accent/10 text-accent"
            >
              {label}
            </span>
          ))}
        </div>
        {!disabled && (
          <button
            type="button"
            aria-label="Drag task"
            onClick={(e) => e.stopPropagation()}
            {...(isOverlay ? {} : attributes)}
            {...(isOverlay ? {} : listeners)}
            className="text-text-secondary hover:text-text-primary cursor-grab active:cursor-grabbing p-0.5 rounded"
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}
      </div>

      <h3 className="text-sm font-semibold text-text-primary mt-2 leading-snug line-clamp-2">
        {task.title}
      </h3>

      {task.description && (
        <p className="text-xs text-text-secondary mt-1 line-clamp-2 leading-relaxed">
          {task.description}
        </p>
      )}

      {editingUsers.length > 0 && (
        <p className="text-[10px] text-accent font-medium mt-1.5 animate-pulse">
          {editingUsers[0].name} is editing...
        </p>
      )}

      <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-border/70">
        <div className="flex items-center gap-2.5 text-[11px]">
          {task.dueDate ? (
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                isOverdue ? 'text-danger' : 'text-text-secondary'
              }`}
            >
              <Calendar className="w-3 h-3" />
              {new Date(task.dueDate).toLocaleDateString()}
            </span>
          ) : (
            <span className="text-text-secondary/60">No due date</span>
          )}
          {subtasks.length > 0 && (
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                completedSubtasks === subtasks.length ? 'text-success' : 'text-text-secondary'
              }`}
            >
              <CheckSquare className="w-3 h-3" />
              {completedSubtasks}/{subtasks.length}
            </span>
          )}
        </div>

        {task.assignee ? (
          <Avatar user={task.assignee} size="sm" />
        ) : (
          <span className="text-[10px] text-text-secondary/70">Unassigned</span>
        )}
      </div>
    </div>
  );
}
