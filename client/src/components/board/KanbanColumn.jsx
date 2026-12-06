import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import { TaskCard } from '../tasks/TaskCard';
import { IconButton } from '../common/Button';

const COLUMN_DOTS = {
  todo: 'bg-text-secondary',
  in_progress: 'bg-accent-secondary',
  done: 'bg-success',
};

export function KanbanColumn({ column, tasks, onAddTask, onSelectTask }) {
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
      {/* Column Header */}
      <div className="flex items-center justify-between mb-3.5 px-1">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${COLUMN_DOTS[column.id] || 'bg-accent'}`} />
          <h2 className="text-sm font-bold text-text-primary">{column.title}</h2>
          <span className="px-2 py-0.5 rounded-lg text-[11px] font-semibold neu-inset text-text-secondary">
            {tasks.length}
          </span>
        </div>
        <IconButton
          label={`Add task to ${column.title}`}
          size="sm"
          onClick={() => onAddTask(column.id)}
        >
          <Plus className="w-4 h-4" />
        </IconButton>
      </div>

      {/* Droppable Task List */}
      <div
        ref={setNodeRef}
        className="flex-1 overflow-y-auto space-y-3 pr-0.5 min-h-[120px]"
      >
        <SortableContext items={tasks.map((t) => t._id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard key={task._id} task={task} onClick={onSelectTask} />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className="neu-inset rounded-xl p-6 text-center text-xs text-text-secondary/70">
            Drop tasks here or click + to add
          </div>
        )}
      </div>
    </div>
  );
}
