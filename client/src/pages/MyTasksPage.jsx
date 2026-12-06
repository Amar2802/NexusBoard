import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckSquare, Calendar, ArrowRight, Search } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { RaisedCard, InsetCard } from '../components/common/Card';
import { PriorityBadge, StatusBadge } from '../components/common/Badge';
import { Select } from '../components/common/FormControls';
import { EmptyState, Skeleton } from '../components/common/Feedback';

export default function MyTasksPage() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (status) params.set('status', status);
    if (priority) params.set('priority', priority);

    setLoading(true);
    api
      .get(`/tasks/my?${params.toString()}`)
      .then((res) => {
        if (active) setTasks(res.data.data.tasks || []);
      })
      .catch((err) => {
        if (active) {
          addToast({ title: 'Failed to load tasks', message: getApiErrorMessage(err), type: 'error' });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, status, priority, addToast]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-text-primary">My Tasks</h1>
        <p className="text-xs text-text-secondary mt-0.5">
          All tasks assigned to you across your workspaces
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            placeholder="Search assigned tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="neu-inset w-full pl-9 pr-3 py-2 text-xs rounded-xl text-text-primary focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </div>
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { value: '', label: 'All Statuses' },
            { value: 'todo', label: 'To Do' },
            { value: 'in_progress', label: 'In Progress' },
            { value: 'done', label: 'Done' },
          ]}
        />
        <Select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          options={[
            { value: '', label: 'All Priorities' },
            { value: 'high', label: 'High Priority' },
            { value: 'medium', label: 'Medium Priority' },
            { value: 'low', label: 'Low Priority' },
          ]}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No assigned tasks"
          description="Tasks assigned to you on any board will show up here."
        />
      ) : (
        <RaisedCard className="space-y-3">
          {tasks.map((task) => {
            const isOverdue =
              task.dueDate && task.status !== 'done' && new Date(task.dueDate) < new Date();
            return (
              <Link
                key={task._id}
                to={`/boards/${task.board?._id || task.board}`}
                className="block"
              >
                <InsetCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-accent/40 transition-colors">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-text-primary truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5 truncate">
                      {task.workspace?.name} · {task.board?.title}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                    {task.dueDate && (
                      <span
                        className={`inline-flex items-center gap-1 text-xs ${
                          isOverdue ? 'text-danger font-semibold' : 'text-text-secondary'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(task.dueDate).toLocaleDateString()}
                      </span>
                    )}
                    <PriorityBadge priority={task.priority} />
                    <StatusBadge status={task.status} />
                    <ArrowRight className="w-4 h-4 text-accent" />
                  </div>
                </InsetCard>
              </Link>
            );
          })}
        </RaisedCard>
      )}
    </div>
  );
}
