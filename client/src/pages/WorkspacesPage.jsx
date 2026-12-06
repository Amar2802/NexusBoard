import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, Plus, Users, ArrowRight } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { RaisedCard } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Input, Textarea } from '../components/common/FormControls';
import { EmptyState, Skeleton } from '../components/common/Feedback';

export default function WorkspacesPage() {
  const { addToast } = useToast();
  const [workspaces, setWorkspaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/workspaces')
      .then((res) => {
        if (active) setWorkspaces(res.data.data.workspaces || []);
      })
      .catch((err) => {
        if (active) {
          addToast({ title: 'Error loading workspaces', message: getApiErrorMessage(err), type: 'error' });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [addToast]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      addToast({ title: 'Workspace name must be at least 2 characters', type: 'warning' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/workspaces', {
        name: name.trim(),
        description: description.trim(),
      });
      setWorkspaces((prev) => [res.data.data.workspace, ...prev]);
      setName('');
      setDescription('');
      setModalOpen(false);
      addToast({ title: 'Workspace created', type: 'success' });
    } catch (err) {
      addToast({ title: 'Could not create workspace', message: getApiErrorMessage(err), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Workspaces</h1>
          <p className="text-xs text-text-secondary mt-0.5">
            Organize teams, permissions, and collaborative Kanban boards
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="w-4 h-4" />
          New Workspace
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-2xl" />
          ))}
        </div>
      ) : workspaces.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No workspaces yet"
          description="Create your first workspace to invite teammates and build Kanban boards."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" />
              Create Workspace
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {workspaces.map((ws) => (
            <Link key={ws._id} to={`/workspaces/${ws._id}`}>
              <RaisedCard className="h-full flex flex-col justify-between gap-4 hover:border-accent/50 transition-colors">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-text-primary truncate">{ws.name}</h2>
                    <span className="inline-flex items-center gap-1 text-xs text-text-secondary shrink-0">
                      <Users className="w-3.5 h-3.5" />
                      {ws.members?.length || 1}
                    </span>
                  </div>
                  <p className="text-xs text-text-secondary mt-1.5 line-clamp-2">
                    {ws.description || 'No description provided'}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-border text-xs">
                  <span className="text-text-secondary truncate">
                    Owner: <span className="font-medium text-text-primary">{ws.owner?.name}</span>
                  </span>
                  <span className="text-accent font-medium inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </RaisedCard>
            </Link>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Workspace"
        subtitle="Set up a shared space for your team's boards and tasks"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Workspace Name"
            placeholder="e.g. Core Engineering"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Textarea
            label="Description"
            placeholder="What is this workspace for?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Create Workspace
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
