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
import {
  Plus,
  Search,
  Wifi,
  WifiOff,
  Edit3,
  Trash2,
  Undo2,
  Archive,
  ArchiveRestore,
  RefreshCw,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { enqueueOfflineMutation, flushOfflineQueue } from '../services/offlineQueue';
import { useToast } from '../context/ToastContext';
import { getSocket, isDuplicateEvent } from '../socket/socketClient';
import { KanbanColumn } from '../components/board/KanbanColumn';
import { TaskCard } from '../components/tasks/TaskCard';
import { TaskModal } from '../components/tasks/TaskModal';
import { RaisedCard, InsetCard } from '../components/common/Card';
import { Button, IconButton } from '../components/common/Button';
import { Select, Input, Textarea } from '../components/common/FormControls';
import { Avatar, Skeleton, Tooltip } from '../components/common/Feedback';
import { Modal } from '../components/common/Modal';

const DEFAULT_COLUMNS = [
  { id: 'todo', title: 'To Do', position: 1000, archived: false },
  { id: 'in_progress', title: 'In Progress', position: 2000, archived: false },
  { id: 'done', title: 'Done', position: 3000, archived: false },
];

const CONNECTION_BADGES = {
  online: { label: 'Online', cls: 'bg-success/15 text-success', Icon: Wifi },
  reconnecting: { label: 'Reconnecting', cls: 'bg-warning/15 text-warning', Icon: RefreshCw },
  syncing: { label: 'Syncing', cls: 'bg-accent-secondary/15 text-accent-secondary', Icon: RefreshCw },
  offline: { label: 'Offline', cls: 'bg-danger/15 text-danger', Icon: WifiOff },
};

export default function BoardPage() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [board, setBoard] = useState(null);
  const [members, setMembers] = useState([]);
  const [role, setRole] = useState('member');
  const [tasks, setTasks] = useState([]);
  const [archivedTasks, setArchivedTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [connStatus, setConnStatus] = useState(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'reconnecting'
  );
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingByTask, setTypingByTask] = useState({});
  const [editingByTask, setEditingByTask] = useState({});

  const [search, setSearch] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('');
  const [filterLabel, setFilterLabel] = useState('');
  const [filterDue, setFilterDue] = useState('');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [defaultStatus, setDefaultStatus] = useState('todo');
  const [activeTask, setActiveTask] = useState(null);
  const [incomingComment, setIncomingComment] = useState(null);

  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [boardTitle, setBoardTitle] = useState('');
  const [boardDesc, setBoardDesc] = useState('');

  const [listModalOpen, setListModalOpen] = useState(false);
  const [editingList, setEditingList] = useState(null);
  const [listTitle, setListTitle] = useState('');

  const [archiveModalOpen, setArchiveModalOpen] = useState(false);

  const canEdit = role !== 'viewer';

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
      if (err.response) {
        addToast({ title: 'Could not load board', message: getApiErrorMessage(err), type: 'error' });
        navigate('/workspaces');
      } else {
        setConnStatus('offline');
      }
    } finally {
      setLoading(false);
    }
  }, [boardId, addToast, navigate]);

  useEffect(() => {
    fetchBoardAndTasks();
  }, [fetchBoardAndTasks]);

  const syncOfflineChanges = useCallback(async () => {
    setConnStatus('syncing');
    const { synced, conflicts } = await flushOfflineQueue(boardId);
    if (synced > 0) {
      addToast({ title: `Synced ${synced} offline change${synced > 1 ? 's' : ''}`, type: 'success' });
    }
    if (conflicts > 0) {
      addToast({
        title: 'Offline conflict resolved',
        message: `${conflicts} offline edit(s) conflicted with teammate updates and were synced to the latest server state.`,
        type: 'warning',
      });
    }
    await fetchBoardAndTasks();
    setConnStatus('online');
  }, [boardId, addToast, fetchBoardAndTasks]);

  useEffect(() => {
    const onOnline = () => syncOfflineChanges();
    const onOffline = () => setConnStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncOfflineChanges]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !boardId) return;

    const joinRoom = () => {
      socket.emit('board:join', boardId, (ack) => {
        if (ack?.ok) {
          setConnStatus('online');
          if (ack.users) setOnlineUsers(ack.users);
          if (ack.role) setRole(ack.role);
        }
      });
    };

    if (socket.connected) {
      joinRoom();
    }

    const onConnect = () => {
      syncOfflineChanges().then(joinRoom);
    };
    const onDisconnect = () => setConnStatus(navigator.onLine ? 'reconnecting' : 'offline');

    const onTaskCreated = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      setTasks((prev) => {
        if (prev.some((t) => t._id === payload.task._id)) return prev;
        return [...prev, payload.task];
      });
    };

    const onTaskUpdated = (payload) => {
      if (isDuplicateEvent(payload.eventId)) return;
      if (payload.task.archived) {
        setTasks((prev) => prev.filter((t) => t._id !== payload.task._id));
      } else {
        setTasks((prev) => {
          const exists = prev.some((t) => t._id === payload.task._id);
          return exists
            ? prev.map((t) => (t._id === payload.task._id ? payload.task : t))
            : [...prev, payload.task];
        });
      }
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

    const onAccessRevoked = (payload) => {
      if (!board?.workspace || payload.workspaceId === board.workspace.toString()) {
        addToast({ title: 'Your access to this workspace was revoked', type: 'error' });
        navigate('/workspaces');
      }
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

    const onTaskEditing = (payload) => {
      setEditingByTask((prev) => {
        const current = prev[payload.taskId] || [];
        const filtered = current.filter((u) => u._id !== payload.user._id);
        return {
          ...prev,
          [payload.taskId]: payload.isEditing ? [...filtered, payload.user] : filtered,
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
    socket.on('workspace:access_revoked', onAccessRevoked);
    socket.on('board:presence', onBoardPresence);
    socket.on('task:typing', onTaskTyping);
    socket.on('task:editing', onTaskEditing);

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
      socket.off('workspace:access_revoked', onAccessRevoked);
      socket.off('board:presence', onBoardPresence);
      socket.off('task:typing', onTaskTyping);
      socket.off('task:editing', onTaskEditing);
    };
  }, [boardId, board?.workspace, syncOfflineChanges, addToast, navigate]);

  const allLabels = useMemo(() => {
    const set = new Set();
    tasks.forEach((t) => (t.labels || []).forEach((l) => set.add(l)));
    return Array.from(set);
  }, [tasks]);

  const activeColumns = useMemo(() => {
    const cols = board?.columns?.length ? board.columns : DEFAULT_COLUMNS;
    return cols.filter((c) => !c.archived).sort((a, b) => (a.position || 0) - (b.position || 0));
  }, [board]);

  const archivedColumns = useMemo(() => {
    const cols = board?.columns || [];
    return cols.filter((c) => c.archived);
  }, [board]);

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const endOfWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    return tasks.filter((t) => {
      if (t.archived) return false;
      if (search) {
        const q = search.toLowerCase();
        const matchTitle = t.title.toLowerCase().includes(q);
        const matchDesc = (t.description || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }
      if (filterPriority && t.priority !== filterPriority) return false;
      if (filterLabel && !(t.labels || []).includes(filterLabel)) return false;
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
      } else if (filterDue === 'this_week') {
        if (!t.dueDate || new Date(t.dueDate) < startOfDay || new Date(t.dueDate) > endOfWeek) {
          return false;
        }
      } else if (filterDue === 'upcoming') {
        if (!t.dueDate || new Date(t.dueDate) <= endOfDay) return false;
      } else if (filterDue === 'none') {
        if (t.dueDate) return false;
      }
      return true;
    });
  }, [tasks, search, filterPriority, filterAssignee, filterLabel, filterDue]);

  const tasksByColumn = useMemo(() => {
    const map = {};
    for (const col of activeColumns) {
      map[col.id] = [];
    }
    for (const t of filteredTasks) {
      if (map[t.status]) {
        map[t.status].push(t);
      }
    }
    for (const colId of Object.keys(map)) {
      map[colId].sort((a, b) => a.position - b.position);
    }
    return map;
  }, [filteredTasks, activeColumns]);

  const handleDragStart = (event) => {
    if (!canEdit) return;
    const dragged = tasks.find((t) => t._id === event.active.id);
    setActiveTask(dragged || null);
  };

  const handleDragEnd = async (event) => {
    setActiveTask(null);
    if (!canEdit) return;
    const { active, over } = event;
    if (!over) return;

    const draggedTask = tasks.find((t) => t._id === active.id);
    if (!draggedTask) return;

    const overData = over.data?.current;
    let targetStatus = draggedTask.status;
    let targetIndex = 0;

    if (overData?.type === 'Column') {
      targetStatus = overData.columnId;
      targetIndex = (tasksByColumn[targetStatus] || []).length;
    } else if (overData?.type === 'Task') {
      targetStatus = overData.task.status;
      const colTasks = (tasksByColumn[targetStatus] || []).filter((t) => t._id !== draggedTask._id);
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
        expectedVersion: draggedTask.version,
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
      if (!err.response) {
        enqueueOfflineMutation(boardId, {
          method: 'patch',
          url: `/tasks/${draggedTask._id}/move`,
          data: { status: targetStatus, position: targetIndex, expectedVersion: draggedTask.version },
        });
        setConnStatus('offline');
        addToast({ title: 'Saved offline — will sync when reconnected', type: 'info' });
        return;
      }
      setTasks(previousTasks);
      addToast({ title: 'Move failed', message: getApiErrorMessage(err), type: 'error' });
      fetchBoardAndTasks();
    }
  };

  const handleSaveList = async (e) => {
    e.preventDefault();
    if (!listTitle.trim()) return;
    try {
      const res = editingList
        ? await api.patch(`/boards/${boardId}/lists/${editingList.id}`, { title: listTitle.trim() })
        : await api.post(`/boards/${boardId}/lists`, { title: listTitle.trim() });
      setBoard(res.data.data.board);
      setListModalOpen(false);
      setEditingList(null);
      setListTitle('');
      addToast({ title: editingList ? 'List renamed' : 'List added', type: 'success' });
    } catch (err) {
      addToast({ title: 'List action failed', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  const handleMoveList = async (listId, direction) => {
    const ids = activeColumns.map((c) => c.id);
    const idx = ids.indexOf(listId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
    [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];
    try {
      const res = await api.patch(`/boards/${boardId}/lists/reorder`, { listIds: ids });
      setBoard(res.data.data.board);
    } catch (err) {
      addToast({ title: 'Reorder failed', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  const handleArchiveList = async (listId) => {
    try {
      const res = await api.patch(`/boards/${boardId}/lists/${listId}/archive`);
      setBoard(res.data.data.board);
      addToast({ title: 'List archived', type: 'info' });
    } catch (err) {
      addToast({ title: 'Archive failed', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  const handleOpenArchiveModal = async () => {
    setArchiveModalOpen(true);
    try {
      const res = await api.get(`/tasks/board/${boardId}?includeArchived=true`);
      setArchivedTasks((res.data.data.tasks || []).filter((t) => t.archived));
    } catch {
      setArchivedTasks([]);
    }
  };

  const handleUndo = async () => {
    try {
      const res = await api.post(`/boards/${boardId}/undo`);
      const restored = res.data.data.task;
      setTasks((prev) => {
        const exists = prev.some((t) => t._id === restored._id);
        return exists ? prev.map((t) => (t._id === restored._id ? restored : t)) : [...prev, restored];
      });
      addToast({ title: 'Last action undone', type: 'success' });
    } catch (err) {
      addToast({ title: 'Cannot undo', message: getApiErrorMessage(err), type: 'warning' });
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

  const canDeleteBoard = role === 'owner' || role === 'admin';
  const badge = CONNECTION_BADGES[connStatus] || CONNECTION_BADGES.reconnecting;
  const BadgeIcon = badge.Icon;

  return (
    <div className="space-y-5">
      <RaisedCard className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-text-primary truncate">{board?.title}</h1>
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold ${badge.cls}`}>
              <BadgeIcon className={`w-3 h-3 ${connStatus === 'syncing' || connStatus === 'reconnecting' ? 'animate-spin' : ''}`} />
              {badge.label}
            </span>
            {role === 'viewer' && (
              <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-text-secondary/15 text-text-secondary">
                Viewer (Read-only)
              </span>
            )}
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

          {canEdit && (
            <>
              <IconButton label="Undo last action" onClick={handleUndo}>
                <Undo2 className="w-4 h-4" />
              </IconButton>
              <IconButton label="Archived items" onClick={handleOpenArchiveModal}>
                <Archive className="w-4 h-4" />
              </IconButton>
              <IconButton label="Rename board" onClick={() => setRenameModalOpen(true)}>
                <Edit3 className="w-4 h-4" />
              </IconButton>
            </>
          )}
          {canDeleteBoard && (
            <IconButton label="Delete board" onClick={handleDeleteBoard} className="text-danger">
              <Trash2 className="w-4 h-4" />
            </IconButton>
          )}
          {canEdit && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setEditingList(null);
                  setListTitle('');
                  setListModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                Add List
              </Button>
              <Button
                onClick={() => {
                  setSelectedTask(null);
                  setDefaultStatus(activeColumns[0]?.id || 'todo');
                  setTaskModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                New Task
              </Button>
            </>
          )}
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
          aria-label="Filter by label"
          value={filterLabel}
          onChange={(e) => setFilterLabel(e.target.value)}
        >
          <option value="">All Labels</option>
          {allLabels.map((lbl) => (
            <option key={lbl} value={lbl}>
              {lbl}
            </option>
          ))}
        </Select>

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
            { value: 'this_week', label: 'Due This Week' },
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'none', label: 'No Due Date' },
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
          {activeColumns.map((col, idx) => (
            <KanbanColumn
              key={col.id}
              column={col}
              tasks={tasksByColumn[col.id] || []}
              canEdit={canEdit}
              isFirst={idx === 0}
              isLast={idx === activeColumns.length - 1}
              editingByTask={editingByTask}
              onRenameList={(c) => {
                setEditingList(c);
                setListTitle(c.title);
                setListModalOpen(true);
              }}
              onArchiveList={handleArchiveList}
              onMoveList={handleMoveList}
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
        columns={activeColumns}
        initialTask={selectedTask}
        defaultStatus={defaultStatus}
        readOnly={!canEdit}
        incomingComment={incomingComment}
        typingUsers={selectedTask ? typingByTask[selectedTask._id] || [] : []}
        editingUsers={selectedTask ? editingByTask[selectedTask._id] || [] : []}
        onOfflineQueued={({ method, url, data, optimisticTask }) => {
          enqueueOfflineMutation(boardId, { method, url, data });
          setConnStatus('offline');
          if (optimisticTask) {
            setTasks((prev) => prev.map((t) => (t._id === optimisticTask._id ? optimisticTask : t)));
          }
          addToast({ title: 'Saved offline — will sync when reconnected', type: 'info' });
        }}
        onSaved={(saved, wasEdit) => {
          setTasks((prev) => {
            if (saved.archived) return prev.filter((t) => t._id !== saved._id);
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

      <Modal
        isOpen={listModalOpen}
        onClose={() => setListModalOpen(false)}
        title={editingList ? 'Rename List' : 'Add List'}
      >
        <form onSubmit={handleSaveList} className="space-y-4">
          <Input
            label="List Title"
            placeholder="e.g. In Review"
            value={listTitle}
            onChange={(e) => setListTitle(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setListModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingList ? 'Save' : 'Create List'}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        title="Archived Lists & Cards"
      >
        <div className="space-y-4">
          <div>
            <h3 className="text-xs font-bold uppercase text-text-secondary mb-2">
              Archived Lists ({archivedColumns.length})
            </h3>
            {archivedColumns.length === 0 ? (
              <p className="text-xs text-text-secondary">No archived lists</p>
            ) : (
              <div className="space-y-2">
                {archivedColumns.map((c) => (
                  <InsetCard key={c.id} className="p-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-text-primary">{c.title}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        const res = await api.patch(`/boards/${boardId}/lists/${c.id}/restore`);
                        setBoard(res.data.data.board);
                        addToast({ title: 'List restored', type: 'success' });
                      }}
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" /> Restore
                    </Button>
                  </InsetCard>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase text-text-secondary mb-2">
              Archived Cards ({archivedTasks.length})
            </h3>
            {archivedTasks.length === 0 ? (
              <p className="text-xs text-text-secondary">No archived cards</p>
            ) : (
              <div className="space-y-2">
                {archivedTasks.map((t) => (
                  <InsetCard key={t._id} className="p-2.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-text-primary truncate">{t.title}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        const res = await api.patch(`/tasks/${t._id}/restore`);
                        setArchivedTasks((prev) => prev.filter((item) => item._id !== t._id));
                        setTasks((prev) => [...prev, res.data.data.task]);
                        addToast({ title: 'Card restored', type: 'success' });
                      }}
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" /> Restore
                    </Button>
                  </InsetCard>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
