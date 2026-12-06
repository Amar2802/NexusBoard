import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutGrid,
  CheckCircle2,
  Clock,
  AlertCircle,
  ListTodo,
  ArrowRight,
  Calendar,
  Activity as ActivityIcon,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { RaisedCard, InsetCard } from '../components/common/Card';
import { PriorityBadge, StatusBadge } from '../components/common/Badge';
import { Avatar, EmptyState, Skeleton } from '../components/common/Feedback';
import { Button } from '../components/common/Button';

export default function DashboardPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/workspaces/dashboard/overview')
      .then((res) => {
        if (active) setData(res.data.data);
      })
      .catch((err) => {
        if (active) {
          addToast({
            title: 'Failed to load dashboard',
            message: getApiErrorMessage(err),
            type: 'error',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [addToast]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      </div>
    );
  }

  const metrics = data?.metrics || {
    totalWorkspaces: 0,
    totalBoards: 0,
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    overdueTasks: 0,
  };

  const statCards = [
    { label: 'Total Boards', value: metrics.totalBoards, icon: LayoutGrid, color: 'text-accent' },
    { label: 'Total Tasks', value: metrics.totalTasks, icon: ListTodo, color: 'text-accent-secondary' },
    { label: 'Completed', value: metrics.completedTasks, icon: CheckCircle2, color: 'text-success' },
    { label: 'Pending', value: metrics.pendingTasks, icon: Clock, color: 'text-warning' },
    { label: 'Overdue', value: metrics.overdueTasks, icon: AlertCircle, color: 'text-danger' },
  ];

  return (
    <div className="space-y-6">
      <RaisedCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar user={user} size="lg" />
          <div>
            <h1 className="text-xl font-bold text-text-primary">
              Welcome back, {user?.name?.split(' ')[0]}
            </h1>
            <p className="text-xs text-text-secondary mt-0.5">
              Across {metrics.totalWorkspaces} workspace{metrics.totalWorkspaces === 1 ? '' : 's'} ·{' '}
              {metrics.pendingTasks} active task{metrics.pendingTasks === 1 ? '' : 's'}
            </p>
          </div>
        </div>
        <Link to="/workspaces">
          <Button size="sm">
            Manage Workspaces
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </RaisedCard>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {statCards.map(({ label, value, icon: Icon, color }) => (
          <RaisedCard key={label} className="p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-text-secondary">{label}</span>
              <span className={`p-2 rounded-xl neu-inset ${color}`}>
                <Icon className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl font-bold text-text-primary">{value}</p>
          </RaisedCard>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <RaisedCard className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-text-primary">Recent Boards</h2>
            <Link to="/workspaces" className="text-xs font-medium text-accent hover:underline">
              View all
            </Link>
          </div>

          {!data?.recentBoards?.length ? (
            <EmptyState
              icon={LayoutGrid}
              title="No boards yet"
              description="Create a workspace and add your first Kanban board to start collaborating."
              action={
                <Link to="/workspaces">
                  <Button size="sm">Create Workspace</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.recentBoards.map((board) => (
                <Link key={board._id} to={`/boards/${board._id}`}>
                  <InsetCard className="hover:border-accent/50 transition-colors h-full flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-text-primary truncate">
                        {board.title}
                      </p>
                      <p className="text-xs text-text-secondary truncate mt-0.5">
                        {board.workspace?.name || 'Workspace'}
                      </p>
                    </div>
                    <span className="text-[11px] text-accent font-medium inline-flex items-center gap-1">
                      Open board <ArrowRight className="w-3 h-3" />
                    </span>
                  </InsetCard>
                </Link>
              ))}
            </div>
          )}
        </RaisedCard>

        <RaisedCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-text-primary">Upcoming Deadlines</h2>
            <Calendar className="w-4 h-4 text-text-secondary" />
          </div>

          {!data?.upcomingDeadlines?.length ? (
            <EmptyState
              icon={Calendar}
              title="No upcoming deadlines"
              description="Tasks with due dates will appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {data.upcomingDeadlines.map((task) => {
                const isOverdue = new Date(task.dueDate) < new Date();
                return (
                  <Link
                    key={task._id}
                    to={`/boards/${task.board?._id || task.board}`}
                    className="block"
                  >
                    <InsetCard className="p-3 hover:border-accent/40 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-text-primary truncate">
                          {task.title}
                        </p>
                        <PriorityBadge priority={task.priority} />
                      </div>
                      <div className="flex items-center justify-between mt-2 text-[11px]">
                        <span className={isOverdue ? 'text-danger font-semibold' : 'text-text-secondary'}>
                          {new Date(task.dueDate).toLocaleDateString()}
                        </span>
                        <StatusBadge status={task.status} />
                      </div>
                    </InsetCard>
                  </Link>
                );
              })}
            </div>
          )}
        </RaisedCard>
      </div>

      <RaisedCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-text-primary">Recent Activity</h2>
          <ActivityIcon className="w-4 h-4 text-text-secondary" />
        </div>

        {!data?.recentActivity?.length ? (
          <EmptyState
            icon={ActivityIcon}
            title="No activity yet"
            description="Actions across your workspaces and boards will appear here in real time."
          />
        ) : (
          <div className="divide-y divide-border">
            {data.recentActivity.slice(0, 8).map((act) => (
              <div key={act._id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar user={act.actor} size="sm" />
                  <p className="text-xs text-text-primary truncate">
                    <span className="font-semibold">{act.actor?.name}</span>{' '}
                    <span className="text-text-secondary">{act.summary}</span>
                  </p>
                </div>
                <span className="text-[11px] text-text-secondary whitespace-nowrap">
                  {new Date(act.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </RaisedCard>
    </div>
  );
}
