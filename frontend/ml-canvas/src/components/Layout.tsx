import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useViewport } from '../core/hooks/useViewport';
import { LayoutHeader } from './appLayout/LayoutHeader';
import { Sidebar } from './appLayout/Sidebar';
import { useLayoutTheme } from './appLayout/useLayoutTheme';
import { useMonitoringAlerts } from './appLayout/useMonitoringAlerts';
import { useNavigationDrawer } from './appLayout/useNavigationDrawer';
import { CommandPalette } from './automl/CommandPalette';
import { AIAssistantWidget } from './automl/AIAssistantWidget';
import { AppDock } from './automl/AppDock';
import { WIDE_WORKSPACE_PATHS, getSectionGroupIdForPath } from './automl/navigation';

export const Layout: React.FC = () => {
  const location = useLocation();
  const { isMobile } = useViewport();
  const { isDarkMode, toggleTheme } = useLayoutTheme();
  const { isDrawerOpen, setIsDrawerOpen, menuButtonRef, asideRef } = useNavigationDrawer(location.pathname, isMobile);
  const { driftAlert, errorAlert } = useMonitoringAlerts(location.pathname);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [sidebarOverride, setSidebarOverride] = useState<boolean | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(() =>
    getSectionGroupIdForPath(location.pathname),
  );

  // Sync the active contextual sidebar section whenever the route changes.
  useEffect(() => {
    setActiveSectionId(getSectionGroupIdForPath(location.pathname));
    setSidebarOverride(null);
  }, [location.pathname]);

  const autoCollapsed = WIDE_WORKSPACE_PATHS.has(location.pathname);
  const isCollapsed = !isMobile && (sidebarOverride ?? autoCollapsed);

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
        activeSectionId={activeSectionId}
        isMobile={isMobile}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setSidebarOverride((prev) => !(prev ?? autoCollapsed))}
        isDrawerOpen={isDrawerOpen}
        asideRef={asideRef}
        closeDrawer={() => setIsDrawerOpen(false)}
        driftAlert={driftAlert}
        errorAlert={errorAlert}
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
        <div className="flex-1 min-h-0 pb-20">
          <Outlet />
        </div>
      </main>

      <AppDock
        pathname={location.pathname}
        activeSectionId={activeSectionId}
        onSelectSection={setActiveSectionId}
        driftAlert={driftAlert}
        errorAlert={errorAlert}
        isDarkMode={isDarkMode}
        toggleTheme={toggleTheme}
      />

      <CommandPalette open={commandPaletteOpen} onClose={() => setCommandPaletteOpen(false)} />
      <AIAssistantWidget />
    </div>
  );
};
