import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { Plus, Search, Wifi, WifiOff, Edit3, Trash2 } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { getSocket, isDuplicateEvent } from '../socket/socketClient';
import { KanbanColumn } from '../components/board/KanbanColumn';
import { TaskCard } from '../components/tasks/TaskCard';
import { TaskModal } from '../components/tasks/TaskModal';
import { RaisedCard } from '../components/common/Card';
import { Button, IconButton } from '../components/common/Button';
import { Select, Input, Textarea } from '../components/common/FormControls';
import { Avatar, Skeleton, Tooltip } from '../components/common/Feedback';
import { Modal } from '../components/common/Modal';

const DEFAULT_COLUMNS = [
  { id: 'todo', title: 'To Do' },
  { id: 'in_progress', title: 'In Progress' },
  { id: 'done', title: 'Done' },
];

export default function BoardPage() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [board, setBoard] = useState(null);
  const [members, setMembers] = useState([]);
  const [role, setRole] = useState('member');
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingByTask, setTypingByTask] = useState({});

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('');
  const [filterDue, setFilterDue] = useState('');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [defaultStatus, setDefaultStatus] = useState('todo');
  const [activeTask, setActiveTask] = useState(null);
  const [incomingComment, setIncomingComment] = useState(null);

  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [boardTitle, setBoardTitle] = useState('');
  const [boardDesc, setBoardDesc] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const fetchBoardAndTasks = useCallback(async () => {
    try {
      const [boardRes, tasksRes] = await Promise.all([
        api.get(`/boards/${boardId}`),
        api.get(`/tasks/board/${boardId}`),
      ]);
      const b = boardRes.data.data.board;
      setBoard(b);
      setBoardTitle(b.title);
      setBoardDesc(b.description || '');
      setMembers(boardRes.data.data.members || []);
      setRole(boardRes.data.data.role);
      setTasks(tasksRes.data.data.tasks || []);
    } catch (err) {
      addToast({ title: 'Could not load board', message: getApiErrorMessage(err), type: 'error' });
      navigate('/workspaces');
    } finally {
      setLoading(false);
    }
  }, [boardId, addToast, navigate]);

  useEffect(() => {
    fetchBoardAndTasks();
  }, [fetchBoardAndTasks]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !boardId) return;

    const joinRoom = () => {
      socket.emit('board:join', boardId, (ack) => {
        setSocketConnected(Boolean(ack?.ok));
        if (ack?.users) setOnlineUsers(ack.users);
      });
    };

    if (socket.connected) {
      joinRoom();
    }

    const onConnect = () => {
      joinRoom();
      fetchBoardAndTasks();
    };
    const onDisconnect = () => setSocketConnected(false);

    const onTaskCreated = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      setTasks((prev) => {
        if (prev.some((t) => t._id === payload.task._id)) return prev;
        return [...prev, payload.task];
      });
    };

    const onTaskUpdated = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      setTasks((prev) =>
        prev.map((t) => (t._id === payload.task._id ? payload.task : t))
      );
    };

    const onTaskMoved = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      const posMap = new Map(
        (payload.columnPositions || []).map((p) => [p._id, p.position])
      );
      setTasks((prev) =>
        prev.map((t) => {
          if (t._id === payload.task._id) return payload.task;
          if (posMap.has(t._id)) {
            return { ...t, position: posMap.get(t._id) };
          }
          return t;
        })
      );
    };

    const onTaskDeleted = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      setTasks((prev) => prev.filter((t) => t._id !== payload.taskId));
      setSelectedTask((current) => {
        if (current?._id === payload.taskId) {
          setTaskModalOpen(false);
          addToast({ title: 'This task was deleted by a teammate', type: 'warning' });
          return null;
        }
        return current;
      });
    };

    const onTaskCommented = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      setIncomingComment({ taskId: payload.taskId, comment: payload.comment });
    };

    const onBoardUpdated = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      setBoard(payload.board);
    };

    const onBoardDeleted = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      addToast({ title: 'This board was deleted', type: 'warning' });
      navigate('/workspaces');
    };

    const onBoardPresence = (payload) => {
      if (payload.boardId === boardId) {
        setOnlineUsers(payload.users || []);
      }
    };

    const onTaskTyping = (payload) => {
      setTypingByTask((prev) => {
        const current = prev[payload.taskId] || [];
        const filtered = current.filter((u) => u._id !== payload.user._id);
        return {
          ...prev,
          [payload.taskId]: payload.isTyping ? [...filtered, payload.user] : filtered,
        };
      });
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('task:created', onTaskCreated);
    socket.on('task:updated', onTaskUpdated);
    socket.on('task:moved', onTaskMoved);
    socket.on('task:deleted', onTaskDeleted);
    socket.on('task:commented', onTaskCommented);
    socket.on('board:updated', onBoardUpdated);
    socket.on('board:deleted', onBoardDeleted);
    socket.on('board:presence', onBoardPresence);
    socket.on('task:typing', onTaskTyping);

    return () => {
      socket.emit('board:leave', boardId);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('task:created', onTaskCreated);
      socket.off('task:updated', onTaskUpdated);
      socket.off('task:moved', onTaskMoved);
      socket.off('task:deleted', onTaskDeleted);
      socket.off('task:commented', onTaskCommented);
      socket.off('board:updated', onBoardUpdated);
      socket.off('board:deleted', onBoardDeleted);
      socket.off('board:presence', onBoardPresence);
      socket.off('task:typing', onTaskTyping);
    };
  }, [boardId, fetchBoardAndTasks, addToast, navigate]);

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    return tasks.filter((t) => {
      if (search && !t.title.toLowerCase().includes(search.toLowerCase())) return false;
      if (filterStatus && t.status !== filterStatus) return false;
      if (filterPriority && t.priority !== filterPriority) return false;
      if (filterAssignee) {
        const assigneeId = t.assignee?._id || t.assignee || '';
        if (filterAssignee === 'unassigned' && assigneeId) return false;
        if (filterAssignee !== 'unassigned' && assigneeId !== filterAssignee) return false;
      }
      if (filterDue === 'overdue') {
        if (!t.dueDate || t.status === 'done' || new Date(t.dueDate) >= now) return false;
      } else if (filterDue === 'today') {
        if (!t.dueDate || new Date(t.dueDate) < startOfDay || new Date(t.dueDate) > endOfDay) {
          return false;
        }
      } else if (filterDue === 'upcoming') {
        if (!t.dueDate || new Date(t.dueDate) <= endOfDay) return false;
      }
      return true;
    });
  }, [tasks, search, filterStatus, filterPriority, filterAssignee, filterDue]);

  const tasksByColumn = useMemo(() => {
    const map = { todo: [], in_progress: [], done: [] };
    for (const t of filteredTasks) {
      if (map[t.status]) {
        map[t.status].push(t);
      }
    }
    for (const col of Object.keys(map)) {
      map[col].sort((a, b) => a.position - b.position);
    }
    return map;
  }, [filteredTasks]);

  const handleDragStart = (event) => {
    const dragged = tasks.find((t) => t._id === event.active.id);
    setActiveTask(dragged || null);
  };

  const handleDragEnd = async (event) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) return;

    const draggedTask = tasks.find((t) => t._id === active.id);
    if (!draggedTask) return;

    const overData = over.data?.current;
    let targetStatus = draggedTask.status;
    let targetIndex = 0;

    if (overData?.type === 'Column') {
      targetStatus = overData.columnId;
      targetIndex = tasksByColumn[targetStatus].length;
    } else if (overData?.type === 'Task') {
      targetStatus = overData.task.status;
      const colTasks = tasksByColumn[targetStatus].filter((t) => t._id !== draggedTask._id);
      const overIdx = colTasks.findIndex((t) => t._id === over.id);
      targetIndex = overIdx >= 0 ? overIdx : colTasks.length;
    } else {
      return;
    }

    const previousTasks = tasks;

    setTasks((prev) => {
      const remaining = prev.filter((t) => t._id !== draggedTask._id);
      const targetCol = remaining
        .filter((t) => t.status === targetStatus)
        .sort((a, b) => a.position - b.position);
      const updatedTask = { ...draggedTask, status: targetStatus };
      targetCol.splice(targetIndex, 0, updatedTask);
      const reindexed = targetCol.map((t, idx) => ({ ...t, position: (idx + 1) * 1000 }));
      const others = remaining.filter((t) => t.status !== targetStatus);
      return [...others, ...reindexed];
    });

    try {
      const res = await api.patch(`/tasks/${draggedTask._id}/move`, {
        status: targetStatus,
        position: targetIndex,
      });
      const { task: committed, columnPositions } = res.data.data;
      const posMap = new Map(columnPositions.map((p) => [p._id, p.position]));
      setTasks((prev) =>
        prev.map((t) => {
          if (t._id === committed._id) return committed;
          if (posMap.has(t._id)) return { ...t, position: posMap.get(t._id) };
          return t;
        })
      );
    } catch (err) {
      setTasks(previousTasks);
      addToast({ title: 'Move failed', message: getApiErrorMessage(err), type: 'error' });
      fetchBoardAndTasks();
    }
  };

  const handleRenameBoard = async (e) => {
    e.preventDefault();
    try {
      const res = await api.patch(`/boards/${boardId}`, {
        title: boardTitle.trim(),
        description: boardDesc.trim(),
      });
      setBoard(res.data.data.board);
      setRenameModalOpen(false);
      addToast({ title: 'Board updated', type: 'success' });
    } catch (err) {
      addToast({ title: 'Update failed', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  const handleDeleteBoard = async () => {
    if (!window.confirm('Delete this board and all its tasks?')) return;
    try {
      await api.delete(`/boards/${boardId}`);
      addToast({ title: 'Board deleted', type: 'info' });
      navigate(`/workspaces/${board.workspace}`);
    } catch (err) {
      addToast({ title: 'Delete failed', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  const columns = board?.columns?.length ? board.columns : DEFAULT_COLUMNS;
  const canDeleteBoard = role === 'owner' || role === 'admin';

  return (
    <div className="space-y-5">
      <RaisedCard className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-text-primary truncate">{board?.title}</h1>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ${
                socketConnected
                  ? 'bg-success/15 text-success'
                  : 'bg-warning/15 text-warning'
              }`}
            >
              {socketConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {socketConnected ? 'Live' : 'Connecting'}
            </span>
          </div>
          {board?.description && (
            <p className="text-xs text-text-secondary mt-0.5 truncate">{board.description}</p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onlineUsers.length > 0 && (
            <div className="flex items-center -space-x-1.5 mr-1" aria-label="Online members">
              {onlineUsers.slice(0, 4).map((u) => (
                <Tooltip key={u._id} text={`${u.name} (online)`}>
                  <div className="ring-2 ring-surface rounded-full">
                    <Avatar user={u} size="sm" />
                  </div>
                </Tooltip>
              ))}
              {onlineUsers.length > 4 && (
                <span className="text-[11px] font-semibold text-text-secondary pl-2.5">
                  +{onlineUsers.length - 4}
                </span>
              )}
            </div>
          )}
          <IconButton label="Rename board" onClick={() => setRenameModalOpen(true)}>
            <Edit3 className="w-4 h-4" />
          </IconButton>
          {canDeleteBoard && (
            <IconButton label="Delete board" onClick={handleDeleteBoard} className="text-danger">
              <Trash2 className="w-4 h-4" />
            </IconButton>
          )}
          <Button
            onClick={() => {
              setSelectedTask(null);
              setDefaultStatus('todo');
              setTaskModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            New Task
          </Button>
        </div>
      </RaisedCard>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search tasks"
            className="neu-inset w-full pl-9 pr-3 py-2 text-xs rounded-xl text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </div>

        <Select
          aria-label="Filter by status"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          options={[
            { value: '', label: 'All Statuses' },
            { value: 'todo', label: 'To Do' },
            { value: 'in_progress', label: 'In Progress' },
            { value: 'done', label: 'Done' },
          ]}
        />

        <Select
          aria-label="Filter by priority"
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
          options={[
            { value: '', label: 'All Priorities' },
            { value: 'high', label: 'High Priority' },
            { value: 'medium', label: 'Medium Priority' },
            { value: 'low', label: 'Low Priority' },
          ]}
        />

        <Select
          aria-label="Filter by assignee"
          value={filterAssignee}
          onChange={(e) => setFilterAssignee(e.target.value)}
        >
          <option value="">All Assignees</option>
          <option value="unassigned">Unassigned</option>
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

        <Select
          aria-label="Filter by due date"
          value={filterDue}
          onChange={(e) => setFilterDue(e.target.value)}
          options={[
            { value: '', label: 'Any Due Date' },
            { value: 'overdue', label: 'Overdue' },
            { value: 'today', label: 'Due Today' },
            { value: 'upcoming', label: 'Upcoming' },
          ]}
        />
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
          {columns.map((col) => (
            <KanbanColumn
              key={col.id}
              column={col}
              tasks={tasksByColumn[col.id] || []}
              onAddTask={(colId) => {
                setSelectedTask(null);
                setDefaultStatus(colId);
                setTaskModalOpen(true);
              }}
              onSelectTask={(task) => {
                setSelectedTask(task);
                setTaskModalOpen(true);
              }}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask ? <TaskCard task={activeTask} isOverlay /> : null}
        </DragOverlay>
      </DndContext>

      <TaskModal
        isOpen={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        boardId={boardId}
        members={members}
        initialTask={selectedTask}
        defaultStatus={defaultStatus}
        incomingComment={incomingComment}
        typingUsers={selectedTask ? typingByTask[selectedTask._id] || [] : []}
        onSaved={(saved, wasEdit) => {
          setTasks((prev) => {
            if (wasEdit) return prev.map((t) => (t._id === saved._id ? saved : t));
            if (prev.some((t) => t._id === saved._id)) return prev;
            return [...prev, saved];
          });
        }}
        onDeleted={(deletedId) => {
          setTasks((prev) => prev.filter((t) => t._id !== deletedId));
        }}
      />

      <Modal
        isOpen={renameModalOpen}
        onClose={() => setRenameModalOpen(false)}
        title="Edit Board"
      >
        <form onSubmit={handleRenameBoard} className="space-y-4">
          <Input
            label="Board Title"
            value={boardTitle}
            onChange={(e) => setBoardTitle(e.target.value)}
            required
          />
          <Textarea
            label="Description"
            value={boardDesc}
            onChange={(e) => setBoardDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRenameModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
