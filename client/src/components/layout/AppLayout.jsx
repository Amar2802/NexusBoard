import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Navbar } from './Navbar';
import { CommandPalette } from '../common/CommandPalette';
import api from '../../services/api';

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [recentBoards, setRecentBoards] = useState([]);
  const [activityCount, setActivityCount] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get('/workspaces/dashboard/overview')
      .then((res) => {
        if (!active) return;
        setRecentBoards(res.data.data.recentBoards || []);
        setActivityCount((res.data.data.recentActivity || []).length);
      })
      .catch(() => {
        // Non-fatal sidebar metadata fetch
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen flex bg-bg text-text-primary">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        recentBoards={recentBoards}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Navbar
          onOpenMobile={() => setMobileOpen(true)}
          recentActivityCount={activityCount}
        />
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
      <CommandPalette recentBoards={recentBoards} />
    </div>
  );
}
