import React from 'react';
import { Menu, Search, ChevronRight, FolderKanban } from 'lucide-react';
import { Link } from 'react-router-dom';
import logoUrl from '../../../../../static/img/app_logo/logo.svg';
import { NotificationCenter } from '../layout/NotificationCenter';
import { getBreadcrumbForPath, getSectionGroupIdForPath } from '../automl/navigation';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';

interface LayoutHeaderProps {
  pathname: string;
  isMobile: boolean;
  isDrawerOpen: boolean;
  menuButtonRef: React.RefObject<HTMLButtonElement>;
  openDrawer: () => void;
  openCommandPalette: () => void;
}

/** Persistent AutoML utility header with breadcrumbs, active project selector, and Ctrl+K search. */
export function LayoutHeader({
  pathname, isMobile, isDrawerOpen, menuButtonRef, openDrawer, openCommandPalette,
}: LayoutHeaderProps) {
  const breadcrumb = getBreadcrumbForPath(pathname);
  const { projects, activeProjectId, setActiveProject } = useWorkspaceStore();
  const isCanvas = pathname === '/canvas' || pathname === '/pipeline';
  const showDesktopBrand = !isMobile && !getSectionGroupIdForPath(pathname);

  return (
    <header className="h-14 shrink-0 border-b border-border bg-white dark:bg-slate-900 flex items-center gap-3 px-3 sm:px-5 sticky top-0 z-20">
      {isMobile && (
        <button
          type="button"
          ref={menuButtonRef}
          onClick={openDrawer}
          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors focus-ring"
          aria-label="Open navigation menu"
          aria-expanded={isDrawerOpen}
          aria-controls="app-sidebar"
        >
          <Menu size={18} />
        </button>
      )}

      {(isMobile || showDesktopBrand) && (
        <Link to="/dashboard" className="flex items-center gap-2 shrink-0 pr-2 mr-1 border-r border-border">
          <img src={logoUrl} alt="AutoML logo" width={26} height={26} className="h-6 w-6 object-contain" />
          <span className="text-sm font-semibold text-foreground">AutoML</span>
        </Link>
      )}

      {!isMobile && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs min-w-0">
          <span className="text-muted-foreground truncate">{breadcrumb.section}</span>
          <ChevronRight size={13} className="text-muted-foreground/70 shrink-0" />
          <span className="font-medium text-foreground truncate">{breadcrumb.label}</span>
        </nav>
      )}

      <div className="ml-auto flex items-center gap-2">
        {!isMobile && !isCanvas && (
          <div className="flex items-center gap-1.5 border border-border rounded-md px-2.5 h-8 bg-background">
            <FolderKanban size={13} className="text-muted-foreground shrink-0" />
            <label htmlFor="header-project-select" className="sr-only">Active project</label>
            <select
              id="header-project-select"
              value={activeProjectId}
              onChange={(e) => setActiveProject(e.target.value)}
              className="border-0 rounded-none bg-transparent py-0 pl-0.5 pr-6 text-xs font-medium text-foreground focus:outline-none focus:ring-0 focus:shadow-none max-w-[180px] cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={openCommandPalette}
          className="flex items-center gap-2 h-8 px-2.5 rounded-md border border-border bg-background text-xs text-foreground hover:bg-muted transition-colors focus-ring"
          aria-label="Open command palette"
        >
          <Search size={13} className="text-foreground" />
          {!isMobile && (
            <>
              <span className="font-medium">Search…</span>
              <kbd className="ml-1 px-1.5 py-0.5 text-[10px] font-mono bg-muted rounded text-muted-foreground">
                Ctrl+K
              </kbd>
            </>
          )}
        </button>

        {!isCanvas && <NotificationCenter />}
      </div>
    </header>
  );
}
