const STATUS_STYLES = {
  todo: { label: 'To Do', classes: 'bg-text-secondary/15 text-text-secondary' },
  in_progress: { label: 'In Progress', classes: 'bg-accent-secondary/15 text-accent-secondary' },
  done: { label: 'Done', classes: 'bg-success/15 text-success' },
};

const PRIORITY_STYLES = {
  low: { label: 'Low', classes: 'bg-accent-secondary/15 text-accent-secondary' },
  medium: { label: 'Medium', classes: 'bg-warning/15 text-warning' },
  high: { label: 'High', classes: 'bg-danger/15 text-danger' },
};

export function StatusBadge({ status }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.todo;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold ${cfg.classes}`}>
      {cfg.label}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const cfg = PRIORITY_STYLES[priority] || PRIORITY_STYLES.medium;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold ${cfg.classes}`}>
      {cfg.label}
    </span>
  );
}
