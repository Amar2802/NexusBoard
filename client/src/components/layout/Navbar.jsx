import { Menu, Moon, Sun, Bell, LogOut, Settings, Search, Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { getSocket } from '../../socket/socketClient';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Dropdown } from '../common/Feedback';
import { IconButton } from '../common/Button';

function getBreadcrumbs(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length === 0) return [{ label: 'Dashboard', to: '/dashboard' }];
  return parts.map((part, idx) => {
    const to = '/' + parts.slice(0, idx + 1).join('/');
    const label =
      part.length === 24 && /^[a-f0-9]+$/i.test(part)
        ? 'Details'
        : part.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    return { label, to };
  });
}

export function Navbar({ onOpenMobile }) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    let active = true;
    api
      .get('/notifications')
      .then((res) => {
        if (active) setNotifications(res.data.data.notifications || []);
      })
      .catch(() => {});

    const socket = getSocket();
    const onNewNotification = (payload) => {
      if (payload?.notification) {
        setNotifications((prev) => [payload.notification, ...prev.slice(0, 39)]);
      }
    };
    socket?.on('notification:new', onNewNotification);
    return () => {
      active = false;
      socket?.off('notification:new', onNewNotification);
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
    await api.patch(`/notifications/${id}/read`).catch(() => {});
  };

  const markAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await api.patch('/notifications/read-all').catch(() => {});
  };

  const breadcrumbs = getBreadcrumbs(location.pathname);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/my-tasks?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <header className="h-16 px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-border bg-bg/80 backdrop-blur-sm sticky top-0 z-30">
      {/* Left: Mobile Menu + Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <IconButton
          label="Open navigation"
          onClick={onOpenMobile}
          className="lg:hidden shrink-0"
        >
          <Menu className="w-4 h-4" />
        </IconButton>

        <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-sm min-w-0">
          {breadcrumbs.map((crumb, idx) => (
            <div key={crumb.to} className="flex items-center gap-1.5 min-w-0">
              {idx > 0 && <span className="text-text-secondary">/</span>}
              <Link
                to={crumb.to}
                className={`truncate ${
                  idx === breadcrumbs.length - 1
                    ? 'font-semibold text-text-primary'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {crumb.label}
              </Link>
            </div>
          ))}
        </nav>
      </div>

      {/* Right: Search + Notifications + Theme Toggle + Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative">
          <Search className="w-4 h-4 text-text-secondary absolute left-3 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search my tasks..."
            aria-label="Search my tasks"
            className="neu-inset pl-9 pr-3 py-1.5 text-xs rounded-xl w-48 lg:w-64 text-text-primary placeholder:text-text-secondary/70 focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
        </form>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('command-palette:open'))}
          className="hidden lg:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl neu-raised-sm text-[11px] font-medium text-text-secondary hover:text-text-primary cursor-pointer"
          title="Open Command Palette"
        >
          <span>Quick Jump</span>
          <kbd className="px-1.5 py-0.5 rounded bg-bg-secondary border border-border text-[10px]">
            Ctrl+K
          </kbd>
        </button>

        <Dropdown
          trigger={
            <IconButton label="Notifications" className="relative">
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </IconButton>
          }
        >
          <div className="w-72 max-h-80 overflow-y-auto p-1">
            <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-border mb-1">
              <span className="text-xs font-bold text-text-primary">Notifications</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    markAllRead();
                  }}
                  className="text-[11px] text-accent font-medium inline-flex items-center gap-1 hover:underline"
                >
                  <Check className="w-3 h-3" /> Mark all read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-text-secondary text-center py-4">No notifications yet</p>
            ) : (
              notifications.slice(0, 12).map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => {
                    markRead(n._id);
                    if (n.board) navigate(`/boards/${n.board}`);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors hover:bg-bg-secondary ${
                    n.read ? 'text-text-secondary' : 'text-text-primary font-semibold bg-accent/5'
                  }`}
                >
                  <p className="leading-snug">{n.message}</p>
                  <span className="text-[10px] text-text-secondary">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </button>
              ))
            )}
          </div>
        </Dropdown>

        <IconButton
          label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={toggleTheme}
          data-testid="theme-toggle"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-warning" />
          ) : (
            <Moon className="w-4 h-4 text-accent" />
          )}
        </IconButton>

        <Dropdown
          trigger={
            <button
              type="button"
              aria-label="Profile menu"
              className="flex items-center gap-2 p-1 rounded-xl neu-raised-sm cursor-pointer"
            >
              <Avatar user={user} size="sm" />
              <span className="hidden sm:inline text-xs font-medium text-text-primary pr-1.5 max-w-[100px] truncate">
                {user?.name}
              </span>
            </button>
          }
        >
          <div className="px-3 py-2 border-b border-border mb-1">
            <p className="text-xs font-semibold text-text-primary truncate">{user?.name}</p>
            <p className="text-[11px] text-text-secondary truncate">{user?.email}</p>
          </div>
          <Link
            to="/settings"
            className="flex items-center gap-2 px-3 py-2 text-xs text-text-primary hover:bg-bg-secondary rounded-lg"
          >
            <Settings className="w-3.5 h-3.5" />
            Settings
          </Link>
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-danger hover:bg-bg-secondary rounded-lg text-left"
          >
            <LogOut className="w-3.5 h-3.5" />
            Log out
          </button>
        </Dropdown>
      </div>
    </header>
  );
}
