import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Settings,
  ChevronLeft,
  ChevronRight,
  Layers,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Feedback';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/workspaces', label: 'Workspaces', icon: FolderKanban },
  { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  recentBoards = [],
}) {
  const { user } = useAuth();

  const content = (
    <div className="flex flex-col h-full py-4 px-3 select-none">
      {/* Brand */}
      <div className="flex items-center justify-between px-2 mb-6">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center text-white shrink-0 shadow-sm">
            <Layers className="w-5 h-5" />
          </div>
          {!collapsed && (
            <span className="font-bold text-base tracking-tight text-text-primary whitespace-nowrap">
              NexusBoard
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-secondary"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden inline-flex items-center justify-center w-7 h-7 rounded-lg text-text-secondary hover:text-text-primary"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Main Nav */}
      <nav className="space-y-1.5" aria-label="Primary">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'neu-inset text-accent font-semibold'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-secondary/70'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>

      {/* Recent Boards */}
      {!collapsed && recentBoards.length > 0 && (
        <div className="mt-7 flex-1 overflow-y-auto">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-text-secondary mb-2">
            Recent Boards
          </p>
          <div className="space-y-1">
            {recentBoards.slice(0, 5).map((board) => (
              <NavLink
                key={board._id}
                to={`/boards/${board._id}`}
                onClick={onCloseMobile}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                    isActive
                      ? 'neu-inset text-accent font-semibold'
                      : 'text-text-secondary hover:text-text-primary hover:bg-bg-secondary/60'
                  }`
                }
              >
                <span className="w-2 h-2 rounded-full bg-accent-secondary shrink-0" />
                <span className="truncate">{board.title}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}

      {/* User Profile Footer */}
      <div className="mt-auto pt-4 border-t border-border">
        <NavLink
          to="/settings"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-bg-secondary/60 transition-colors"
        >
          <Avatar user={user} size="md" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-text-primary truncate">{user?.name}</p>
              <p className="text-[11px] text-text-secondary truncate">{user?.email}</p>
            </div>
          )}
        </NavLink>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 neu-raised rounded-r-2xl transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {content}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/40 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <aside className="w-64 h-full neu-elevated rounded-r-2xl">{content}</aside>
        </div>
      )}
    </>
  );
}
