import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Settings,
  Sun,
  Moon,
  ArrowRight,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export function CommandPalette({ recentBoards = [] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onOpenEvent = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('command-palette:open', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('command-palette:open', onOpenEvent);
    };
  }, []);

  const commands = useMemo(() => {
    const base = [
      { id: 'nav-dashboard', label: 'Go to Dashboard', icon: LayoutDashboard, run: () => navigate('/dashboard') },
      { id: 'nav-workspaces', label: 'Go to Workspaces', icon: FolderKanban, run: () => navigate('/workspaces') },
      { id: 'nav-my-tasks', label: 'Go to My Tasks', icon: CheckSquare, run: () => navigate('/my-tasks') },
      { id: 'nav-settings', label: 'Go to Settings', icon: Settings, run: () => navigate('/settings') },
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => toggleTheme(),
      },
    ];

    const boardCmds = recentBoards.map((b) => ({
      id: `board-${b._id}`,
      label: `Open Board: ${b.title}`,
      icon: ArrowRight,
      run: () => navigate(`/boards/${b._id}`),
    }));

    return [...base, ...boardCmds];
  }, [navigate, theme, toggleTheme, recentBoards]);

  const filtered = useMemo(() => {
    if (!query.trim()) return commands;
    const q = query.toLowerCase();
    return commands.filter((c) => c.label.toLowerCase().includes(q));
  }, [commands, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="neu-elevated w-full max-w-lg rounded-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
          <Search className="w-4 h-4 text-text-secondary shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or search boards..."
            className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-secondary/60 focus:outline-none"
          />
          <kbd className="px-2 py-0.5 text-[10px] font-semibold rounded bg-bg-secondary text-text-secondary border border-border">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="text-xs text-text-secondary text-center py-6">No matching commands</p>
          ) : (
            filtered.map(({ id, label, icon: Icon, run }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  run();
                  setOpen(false);
                  setQuery('');
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-text-primary hover:bg-bg-secondary transition-colors text-left"
              >
                <Icon className="w-4 h-4 text-accent shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
