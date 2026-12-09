import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Users,
  LayoutGrid,
  Trash2,
  Edit3,
  UserPlus,
  Activity as ActivityIcon,
  ArrowRight,
  Link2,
  Copy,
  ArchiveRestore,
} from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { RaisedCard, InsetCard } from '../components/common/Card';
import { Button, IconButton } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Input, Select, Textarea } from '../components/common/FormControls';
import { Avatar, EmptyState, Skeleton } from '../components/common/Feedback';

export default function WorkspaceDetailPage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [workspace, setWorkspace] = useState(null);
  const [role, setRole] = useState('member');
  const [boards, setBoards] = useState([]);
  const [activities, setActivities] = useState([]);
  const [tab, setTab] = useState('boards');
  const [loading, setLoading] = useState(true);

  const [boardModal, setBoardModal] = useState(false);
  const [boardTitle, setBoardTitle] = useState('');
  const [boardDesc, setBoardDesc] = useState('');

  const [editModal, setEditModal] = useState(false);
  const [wsName, setWsName] = useState('');
  const [wsDesc, setWsDesc] = useState('');

  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('member');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteLink, setInviteLink] = useState('');
  const [showArchivedBoards, setShowArchivedBoards] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [wsRes, boardsRes, actRes] = await Promise.all([
        api.get(`/workspaces/${workspaceId}`),
        api.get(`/boards/workspace/${workspaceId}?includeArchived=${showArchivedBoards}`),
        api.get(`/workspaces/${workspaceId}/activities?limit=30`),
      ]);
      const ws = wsRes.data.data.workspace;
      setWorkspace(ws);
      setRole(wsRes.data.data.role);
      setWsName(ws.name);
      setWsDesc(ws.description || '');
      setBoards(boardsRes.data.data.boards || []);
      setActivities(actRes.data.data.activities || []);
    } catch (err) {
      addToast({ title: 'Error loading workspace', message: getApiErrorMessage(err), type: 'error' });
      navigate('/workspaces');
    } finally {
      setLoading(false);
    }
  }, [workspaceId, showArchivedBoards, addToast, navigate]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const canManage = role === 'owner' || role === 'admin';
  const canEdit = role !== 'viewer';
  const isOwner = role === 'owner';

  const handleGenerateInvite = async () => {
    try {
      const res = await api.post(`/workspaces/${workspaceId}/invites`, {
        role: inviteRole,
        expiresInHours: 72,
      });
      const url = `${window.location.origin}/invite/${res.data.data.invite.token}`;
      setInviteLink(url);
      addToast({ title: 'Invite link generated (expires in 72h)', type: 'success' });
    } catch (err) {
      addToast({ title: 'Could not generate invite', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  const handleRestoreBoard = async (e, bId) => {
    e.preventDefault();
    try {
      await api.patch(`/boards/${bId}/restore`);
      addToast({ title: 'Board restored', type: 'success' });
      loadWorkspaceData();
    } catch (err) {
      addToast({ title: 'Restore failed', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  const handleCreateBoard = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/boards', {
        workspaceId,
        title: boardTitle.trim(),
        description: boardDesc.trim(),
      });
      setBoards((prev) => [{ ...res.data.data.board, taskStats: { total: 0, done: 0 } }, ...prev]);
      setBoardTitle('');
      setBoardDesc('');
      setBoardModal(false);
      addToast({ title: 'Board created', type: 'success' });
    } catch (err) {
      addToast({ title: 'Failed to create board', message: getApiErrorMessage(err), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateWorkspace = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.patch(`/workspaces/${workspaceId}`, {
        name: wsName.trim(),
        description: wsDesc.trim(),
      });
      setWorkspace(res.data.data.workspace);
      setEditModal(false);
      addToast({ title: 'Workspace updated', type: 'success' });
    } catch (err) {
      addToast({ title: 'Update failed', message: getApiErrorMessage(err), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!window.confirm('Delete this workspace and all its boards and tasks?')) return;
    try {
      await api.delete(`/workspaces/${workspaceId}`);
      addToast({ title: 'Workspace deleted', type: 'info' });
      navigate('/workspaces');
    } catch (err) {
      addToast({ title: 'Delete failed', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post(`/workspaces/${workspaceId}/members`, {
        email: memberEmail.trim(),
        role: memberRole,
      });
      setWorkspace(res.data.data.workspace);
      setMemberEmail('');
      addToast({ title: 'Member added', type: 'success' });
    } catch (err) {
      addToast({ title: 'Could not add member', message: getApiErrorMessage(err), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    try {
      const res = await api.delete(`/workspaces/${workspaceId}/members/${memberId}`);
      setWorkspace(res.data.data.workspace);
      addToast({ title: 'Member removed', type: 'info' });
    } catch (err) {
      addToast({ title: 'Failed to remove member', message: getApiErrorMessage(err), type: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RaisedCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold text-text-primary">{workspace?.name}</h1>
            <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-accent/15 text-accent capitalize">
              {role}
            </span>
          </div>
          <p className="text-xs text-text-secondary mt-1">
            {workspace?.description || 'No description provided'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManage && (
            <IconButton label="Edit workspace" onClick={() => setEditModal(true)}>
              <Edit3 className="w-4 h-4" />
            </IconButton>
          )}
          {isOwner && (
            <IconButton
              label="Delete workspace"
              onClick={handleDeleteWorkspace}
              className="text-danger"
            >
              <Trash2 className="w-4 h-4" />
            </IconButton>
          )}
          {canEdit && (
            <Button onClick={() => setBoardModal(true)}>
              <Plus className="w-4 h-4" />
              New Board
            </Button>
          )}
        </div>
      </RaisedCard>

      <div className="flex items-center gap-2">
        {[
          { id: 'boards', label: `Boards (${boards.length})`, icon: LayoutGrid },
          { id: 'members', label: `Members (${workspace?.members?.length || 0})`, icon: Users },
          { id: 'activity', label: 'Activity', icon: ActivityIcon },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              tab === id
                ? 'neu-inset text-accent'
                : 'neu-raised-sm text-text-secondary hover:text-text-primary'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'boards' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <label className="inline-flex items-center gap-2 text-xs text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={showArchivedBoards}
                onChange={(e) => setShowArchivedBoards(e.target.checked)}
                className="accent-accent rounded"
              />
              Show archived boards
            </label>
          </div>
          {boards.length === 0 ? (
            <EmptyState
              icon={LayoutGrid}
              title="No boards in this workspace"
              description="Create your first Kanban board to start tracking tasks."
              action={
                canEdit ? (
                  <Button onClick={() => setBoardModal(true)}>
                    <Plus className="w-4 h-4" />
                    Create Board
                  </Button>
                ) : null
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {boards.map((b) => (
                <Link key={b._id} to={`/boards/${b._id}`}>
                  <RaisedCard className={`h-full flex flex-col justify-between gap-4 hover:border-accent/50 transition-colors ${b.archived ? 'opacity-70' : ''}`}>
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-semibold text-text-primary truncate">
                          {b.title}
                        </h2>
                        {b.archived && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-warning/15 text-warning">
                            Archived
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-text-secondary mt-1 line-clamp-2">
                        {b.description || 'Kanban task board'}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-border text-xs">
                      <span className="text-text-secondary">
                        {b.taskStats?.done || 0} / {b.taskStats?.total || 0} done
                      </span>
                      {b.archived && canEdit ? (
                        <button
                          type="button"
                          onClick={(e) => handleRestoreBoard(e, b._id)}
                          className="text-accent font-medium inline-flex items-center gap-1 hover:underline"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" /> Restore
                        </button>
                      ) : (
                        <span className="text-accent font-medium inline-flex items-center gap-1">
                          Open Board <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </RaisedCard>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <RaisedCard className="lg:col-span-2 space-y-3">
            <h2 className="text-sm font-semibold text-text-primary">Team Members</h2>
            <div className="space-y-2.5">
              {workspace?.members?.map((m) => {
                const memberUser = m.user;
                const memberId = memberUser?._id || memberUser;
                return (
                  <InsetCard key={memberId} className="p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar user={memberUser} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-text-primary truncate">
                          {memberUser?.name}
                        </p>
                        <p className="text-xs text-text-secondary truncate">{memberUser?.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-accent/15 text-accent capitalize">
                        {m.role}
                      </span>
                      {canManage && m.role !== 'owner' && (
                        <IconButton
                          label="Remove member"
                          size="sm"
                          variant="ghost"
                          onClick={() => handleRemoveMember(memberId)}
                          className="text-danger"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      )}
                    </div>
                  </InsetCard>
                );
              })}
            </div>
          </RaisedCard>

          {canManage && (
            <div className="space-y-4">
              <RaisedCard className="space-y-4 h-fit">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-accent" />
                  <h2 className="text-sm font-semibold text-text-primary">Add Member</h2>
                </div>
                <form onSubmit={handleAddMember} className="space-y-3">
                  <Input
                    label="User Email"
                    type="email"
                    required
                    placeholder="teammate@company.com"
                    value={memberEmail}
                    onChange={(e) => setMemberEmail(e.target.value)}
                  />
                  <Select
                    label="Role"
                    value={memberRole}
                    onChange={(e) => setMemberRole(e.target.value)}
                    options={[
                      { value: 'member', label: 'Member' },
                      { value: 'viewer', label: 'Viewer (Read-only)' },
                      { value: 'admin', label: 'Admin' },
                    ]}
                  />
                  <Button type="submit" loading={submitting} className="w-full">
                    Add to Workspace
                  </Button>
                </form>
              </RaisedCard>

              <RaisedCard className="space-y-3 h-fit">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-accent" />
                  <h2 className="text-sm font-semibold text-text-primary">Expiring Invite Link</h2>
                </div>
                <Select
                  label="Invite Role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  options={[
                    { value: 'member', label: 'Member' },
                    { value: 'viewer', label: 'Viewer (Read-only)' },
                    { value: 'admin', label: 'Admin' },
                  ]}
                />
                <Button variant="secondary" onClick={handleGenerateInvite} className="w-full">
                  Generate 72h Invite Link
                </Button>
                {inviteLink && (
                  <InsetCard className="p-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-text-secondary truncate">{inviteLink}</span>
                    <IconButton
                      label="Copy invite link"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard?.writeText(inviteLink);
                        addToast({ title: 'Invite link copied', type: 'info' });
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </IconButton>
                  </InsetCard>
                )}
              </RaisedCard>
            </div>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <RaisedCard className="space-y-3">
          <h2 className="text-sm font-semibold text-text-primary">Workspace Activity History</h2>
          {activities.length === 0 ? (
            <EmptyState
              icon={ActivityIcon}
              title="No activity recorded"
              description="Workspace and board events will appear here."
            />
          ) : (
            <div className="divide-y divide-border">
              {activities.map((act) => (
                <div key={act._id} className="py-3 flex items-center justify-between gap-3">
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
      )}

      <Modal
        isOpen={boardModal}
        onClose={() => setBoardModal(false)}
        title="Create Board"
        subtitle="New Kanban board with To Do, In Progress, and Done columns"
      >
        <form onSubmit={handleCreateBoard} className="space-y-4">
          <Input
            label="Board Title"
            placeholder="e.g. Q1 Product Launch"
            value={boardTitle}
            onChange={(e) => setBoardTitle(e.target.value)}
            required
          />
          <Textarea
            label="Description"
            placeholder="Optional board summary"
            value={boardDesc}
            onChange={(e) => setBoardDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setBoardModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Create Board
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={editModal}
        onClose={() => setEditModal(false)}
        title="Edit Workspace"
      >
        <form onSubmit={handleUpdateWorkspace} className="space-y-4">
          <Input
            label="Workspace Name"
            value={wsName}
            onChange={(e) => setWsName(e.target.value)}
            required
          />
          <Textarea
            label="Description"
            value={wsDesc}
            onChange={(e) => setWsDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
