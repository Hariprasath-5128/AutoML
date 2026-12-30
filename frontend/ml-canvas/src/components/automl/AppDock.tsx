import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Cpu,
  Database,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { Dock, DockIcon, DockItem, DockLabel } from '@/components/ui/dock';
import { getNavGroupById } from './navigation';

interface AppDockProps {
  pathname: string;
  activeSectionId: string | null;
  onSelectSection: (sectionId: string) => void;
  driftAlert: boolean;
  errorAlert: boolean;
  isDarkMode: boolean;
  toggleTheme: () => void;
}

/** Floating bottom macOS-style AutoML taskbar Dock for top-level navigation and theme switching. */
export const AppDock: React.FC<AppDockProps> = ({
  pathname,
  activeSectionId,
  onSelectSection,
  driftAlert,
  errorAlert,
  isDarkMode,
  toggleTheme,
}) => {
  const navigate = useNavigate();

  const handleOpenSection = (sectionId: string, defaultRoute: string) => {
    onSelectSection(sectionId);
    const group = getNavGroupById(sectionId);
    const alreadyInGroup = group?.items.some(
      (item) => pathname === item.to || item.aliases?.includes(pathname),
    );
    if (!alreadyInGroup) {
      navigate(defaultRoute);
    }
  };

  const isDashboard = pathname === '/' || pathname === '/dashboard';
  const isProjects = pathname === '/projects';
  const isSettings = pathname === '/settings';
  const isHelp = pathname === '/help';
  const hasMonitoringAlert = driftAlert || errorAlert;

  const itemClass = (active: boolean) =>
    active
      ? 'bg-accent text-primary ring-1 ring-primary/30 dark:bg-sky-950/70 dark:text-sky-300 dark:ring-sky-700/60'
      : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 hover:text-foreground dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700';

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex justify-center max-w-[calc(100vw-6rem)]">
      <Dock className="items-center" panelHeight={54} magnification={68} distance={130}>
        {/* Workspace */}
        <DockItem
          onClick={() => navigate('/dashboard')}
          ariaLabel="Dashboard"
          ariaCurrent={isDashboard ? 'page' : undefined}
          className={itemClass(isDashboard)}
        >
          <DockLabel>Dashboard</DockLabel>
          <DockIcon>
            <LayoutDashboard size={19} />
          </DockIcon>
        </DockItem>

        <DockItem
          onClick={() => navigate('/projects')}
          ariaLabel="Projects"
          ariaCurrent={isProjects ? 'page' : undefined}
          className={itemClass(isProjects)}
        >
          <DockLabel>Projects</DockLabel>
          <DockIcon>
            <FolderKanban size={19} />
          </DockIcon>
        </DockItem>

        <span aria-hidden="true" className="h-7 w-px bg-border mx-0.5 shrink-0" />

        {/* Contextual Sections */}
        <DockItem
          onClick={() => handleOpenSection('data-preparation', '/datasets')}
          ariaLabel="Data Preparation"
          ariaPressed={activeSectionId === 'data-preparation'}
          className={itemClass(activeSectionId === 'data-preparation')}
        >
          <DockLabel>01 · Data Preparation</DockLabel>
          <DockIcon>
            <Database size={19} />
          </DockIcon>
        </DockItem>

        <DockItem
          onClick={() => handleOpenSection('model-training', '/models/recommendations')}
          ariaLabel="Model Training"
          ariaPressed={activeSectionId === 'model-training'}
          className={itemClass(activeSectionId === 'model-training')}
        >
          <DockLabel>02 · Model Training</DockLabel>
          <DockIcon>
            <Cpu size={19} />
          </DockIcon>
        </DockItem>

        <DockItem
          onClick={() => handleOpenSection('monitoring', '/monitoring')}
          ariaLabel="Monitoring & Management"
          ariaPressed={activeSectionId === 'monitoring'}
          className={itemClass(activeSectionId === 'monitoring')}
        >
          <DockLabel>Monitoring &amp; Management</DockLabel>
          <DockIcon>
            <span className="relative flex items-center justify-center">
              <Activity size={19} />
              {hasMonitoringAlert && (
                <span
                  aria-label="Alert"
                  className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-red-600 ring-2 ring-white dark:ring-slate-900"
                />
              )}
            </span>
          </DockIcon>
        </DockItem>

        <span aria-hidden="true" className="h-7 w-px bg-border mx-0.5 shrink-0" />

        {/* System & Theme */}
        <DockItem
          onClick={() => navigate('/settings')}
          ariaLabel="Settings"
          ariaCurrent={isSettings ? 'page' : undefined}
          className={itemClass(isSettings)}
        >
          <DockLabel>Settings</DockLabel>
          <DockIcon>
            <Settings size={19} />
          </DockIcon>
        </DockItem>

        <DockItem
          onClick={() => navigate('/help')}
          ariaLabel="Help & Documentation"
          ariaCurrent={isHelp ? 'page' : undefined}
          className={itemClass(isHelp)}
        >
          <DockLabel>Help &amp; Documentation</DockLabel>
          <DockIcon>
            <HelpCircle size={19} />
          </DockIcon>
        </DockItem>

        <DockItem
          onClick={toggleTheme}
          ariaLabel={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className={itemClass(false)}
        >
          <DockLabel>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</DockLabel>
          <DockIcon>
            {isDarkMode ? <Sun size={19} /> : <Moon size={19} />}
          </DockIcon>
        </DockItem>
      </Dock>
    </div>
  );
};
