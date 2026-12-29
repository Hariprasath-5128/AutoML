import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useViewport } from '../core/hooks/useViewport';
import { LayoutHeader } from './appLayout/LayoutHeader';
import { Sidebar } from './appLayout/Sidebar';
import { useLayoutTheme } from './appLayout/useLayoutTheme';
import { useMonitoringAlerts } from './appLayout/useMonitoringAlerts';
import { useNavigationDrawer } from './appLayout/useNavigationDrawer';
import { CommandPalette } from './automl/CommandPalette';
import { WIDE_WORKSPACE_PATHS } from './automl/navigation';

export const Layout: React.FC = () => {
  const location = useLocation();
  const { isMobile } = useViewport();
  const { isDarkMode, toggleTheme } = useLayoutTheme();
  const { isDrawerOpen, setIsDrawerOpen, menuButtonRef, asideRef } = useNavigationDrawer(location.pathname, isMobile);
  const { driftAlert, errorAlert } = useMonitoringAlerts(location.pathname);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  // Auto-collapse sidebar on wide data/pipeline workspaces on desktop.
  const isCollapsed = !isMobile && WIDE_WORKSPACE_PATHS.has(location.pathname);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="flex h-screen bg-background text-foreground">
      {isMobile && isDrawerOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30"
          aria-hidden="true"
          onClick={() => setIsDrawerOpen(false)}
        />
      )}

      <Sidebar
        pathname={location.pathname}
        isMobile={isMobile}
        isCollapsed={isCollapsed}
        isDrawerOpen={isDrawerOpen}
        asideRef={asideRef}
        closeDrawer={() => setIsDrawerOpen(false)}
        driftAlert={driftAlert}
        errorAlert={errorAlert}
        isDarkMode={isDarkMode}
        toggleTheme={toggleTheme}
      />

      <main className="flex-1 overflow-auto min-w-0 flex flex-col">
        <LayoutHeader
          pathname={location.pathname}
          isMobile={isMobile}
          isDrawerOpen={isDrawerOpen}
          menuButtonRef={menuButtonRef}
          openDrawer={() => setIsDrawerOpen(true)}
          openCommandPalette={() => setCommandPaletteOpen(true)}
        />
        <div className="flex-1 min-h-0">
          <Outlet />
        </div>
      </main>

      <CommandPalette open={commandPaletteOpen} onClose={() => setCommandPaletteOpen(false)} />
    </div>
  );
};
