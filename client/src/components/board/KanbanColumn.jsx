import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus, MoreHorizontal, ArrowLeft, ArrowRight, Archive, Edit3 } from 'lucide-react';
import { TaskCard } from '../tasks/TaskCard';
import { IconButton } from '../common/Button';
import { Dropdown } from '../common/Feedback';

const COLUMN_DOTS = {
  todo: 'bg-text-secondary',
  in_progress: 'bg-accent-secondary',
  done: 'bg-success',
};

export function KanbanColumn({
  column,
  tasks,
  onAddTask,
  onSelectTask,
  canEdit = true,
  onRenameList,
  onArchiveList,
  onMoveList,
  isFirst = false,
  isLast = false,
  editingByTask = {},
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: {
      type: 'Column',
      columnId: column.id,
    },
  });

  return (
    <div
      className={`neu-raised rounded-2xl p-4 flex flex-col min-h-[420px] max-h-[calc(100vh-250px)] transition-colors ${
        isOver ? 'ring-2 ring-accent/50' : ''
      }`}
    >
      <div className="flex items-center justify-between mb-3.5 px-1 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${COLUMN_DOTS[column.id] || 'bg-accent'}`} />
          <h2 className="text-sm font-bold text-text-primary truncate">{column.title}</h2>
          <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold neu-inset text-text-secondary">
            {tasks.length}
          </span>
        </div>

        {canEdit && (
          <div className="flex items-center gap-1 shrink-0">
            <IconButton
              label={`Add task to ${column.title}`}
              size="sm"
              onClick={() => onAddTask(column.id)}
            >
              <Plus className="w-4 h-4" />
            </IconButton>
            <Dropdown
              trigger={
                <IconButton label={`List options for ${column.title}`} size="sm" variant="ghost">
                  <MoreHorizontal className="w-4 h-4" />
                </IconButton>
              }
            >
              <button
                type="button"
                onClick={() => onRenameList?.(column)}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-text-primary hover:bg-bg-secondary rounded-lg text-left"
              >
                <Edit3 className="w-3.5 h-3.5" /> Rename List
              </button>
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => onMoveList?.(column.id, -1)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-text-primary hover:bg-bg-secondary rounded-lg text-left"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Move Left
                </button>
              )}
              {!isLast && (
                <button
                  type="button"
                  onClick={() => onMoveList?.(column.id, 1)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-text-primary hover:bg-bg-secondary rounded-lg text-left"
                >
                  <ArrowRight className="w-3.5 h-3.5" /> Move Right
                </button>
              )}
              <button
                type="button"
                onClick={() => onArchiveList?.(column.id)}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-danger hover:bg-bg-secondary rounded-lg text-left"
              >
                <Archive className="w-3.5 h-3.5" /> Archive List
              </button>
            </Dropdown>
          </div>
        )}
      </div>

      <div
        ref={setNodeRef}
        className="flex-1 overflow-y-auto space-y-3 pr-0.5 min-h-[120px]"
      >
        <SortableContext items={tasks.map((t) => t._id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard
              key={task._id}
              task={task}
              disabled={!canEdit}
              editingUsers={editingByTask[task._id] || []}
              onClick={onSelectTask}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className="neu-inset rounded-xl p-6 text-center text-xs text-text-secondary/70">
            {canEdit ? 'Drop tasks here or click + to add' : 'No cards in this list'}
          </div>
        )}
      </div>
    </div>
  );
}
