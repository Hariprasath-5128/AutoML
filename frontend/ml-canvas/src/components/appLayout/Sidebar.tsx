import React from 'react';
import { Link } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import logoUrl from '../../../../../static/img/app_logo/logo.svg';
import {
  NavItem,
  getNavGroupById,
  isNavItemActive,
} from '../automl/navigation';

interface SidebarProps {
  pathname: string;
  activeSectionId: string | null;
  isMobile: boolean;
  isCollapsed: boolean;
  onToggleCollapse?: (() => void) | undefined;
  isDrawerOpen: boolean;
  asideRef: React.RefObject<HTMLElement>;
  closeDrawer: () => void;
  driftAlert: boolean;
  errorAlert: boolean;
}

/** Contextual left sidebar showing ONLY the sub-items of the active bottom-dock section. */
export function Sidebar({
  pathname,
  activeSectionId,
  isMobile,
  isCollapsed,
  onToggleCollapse,
  isDrawerOpen,
  asideRef,
  closeDrawer,
  driftAlert,
  errorAlert,
}: SidebarProps) {
  const activeGroup = getNavGroupById(activeSectionId);

  // On desktop standalone pages (Dashboard, Projects, Settings, Help), hide the contextual sidebar for full width.
  if (!isMobile && !activeGroup) {
    return null;
  }

  return (
    <aside
      ref={asideRef}
      id="app-sidebar"
      role={isMobile ? 'dialog' : undefined}
      aria-modal={isMobile ? true : undefined}
      aria-label={isMobile ? 'Navigation menu' : undefined}
      className={`${
        isMobile
          ? `fixed inset-y-0 left-0 z-40 w-60 transform transition-transform duration-200 ${
              isDrawerOpen ? 'translate-x-0' : '-translate-x-full'
            }`
          : `${isCollapsed ? 'w-16' : 'w-60'} shrink-0 transition-all duration-200`
      } bg-white dark:bg-slate-900 text-foreground border-r border-border flex flex-col`}
    >
      <SidebarBrand
        isCollapsed={isCollapsed}
        isMobile={isMobile}
        closeDrawer={closeDrawer}
        onToggleCollapse={onToggleCollapse}
      />

      {isCollapsed && !isMobile && onToggleCollapse && (
        <div className="px-2 pt-2.5 pb-1 flex justify-center">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex items-center justify-center w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors focus-ring border border-border/70"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen size={16} />
          </button>
        </div>
      )}

      <nav
        className={`flex-1 overflow-y-auto overflow-x-hidden ${
          isCollapsed
            ? 'px-2 py-3 space-y-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'px-3 py-4 space-y-1.5'
        }`}
        aria-label={activeGroup ? activeGroup.title : 'Section navigation'}
      >
        {activeGroup ? (
          <>
            {!isCollapsed && (
              <div className="px-2.5 py-1.5 mb-2 rounded-md border border-[#BFD4EB] bg-[#EAF1F8] text-[10px] font-bold uppercase tracking-[0.08em] text-[#2563A6] dark:bg-sky-950/50 dark:border-sky-800/70 dark:text-sky-300 truncate">
                {activeGroup.title}
              </div>
            )}
            <div
              className={
                isCollapsed
                  ? 'space-y-1.5'
                  : 'space-y-1'
              }
            >
              {activeGroup.items.map((item) => (
                <SidebarLink
                  key={item.to}
                  item={item}
                  active={isNavItemActive(item, pathname)}
                  collapsed={isCollapsed}
                  badge={
                    (item.badgeKey === 'drift' && driftAlert) ||
                    (item.badgeKey === 'error' && errorAlert)
                  }
                />
              ))}
            </div>
          </>
        ) : (
          <p className="px-2.5 py-4 text-xs text-muted-foreground">
            Choose a section from the taskbar below to browse its tools.
          </p>
        )}
      </nav>
    </aside>
  );
}

function SidebarBrand({
  isCollapsed,
  isMobile,
  closeDrawer,
  onToggleCollapse,
}: Pick<SidebarProps, 'isCollapsed' | 'isMobile' | 'closeDrawer' | 'onToggleCollapse'>) {
  return (
    <div
      className={`h-14 shrink-0 ${isCollapsed ? 'px-2' : 'px-4'} border-b border-border flex items-center ${
        isCollapsed ? 'justify-center' : 'justify-between gap-2'
      }`}
    >
      <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
        <img
          src={logoUrl}
          alt="AutoML logo"
          width={28}
          height={28}
          className="w-7 h-7 object-contain shrink-0"
        />
        {!isCollapsed && (
          <span className="text-sm font-semibold tracking-tight whitespace-nowrap text-foreground">
            AutoML
          </span>
        )}
      </Link>
      {isMobile ? (
        <button
          type="button"
          onClick={closeDrawer}
          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors focus-ring"
          aria-label="Close navigation menu"
        >
          <X size={18} />
        </button>
      ) : (
        onToggleCollapse && !isCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors focus-ring shrink-0"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={16} />
          </button>
        )
      )}
    </div>
  );
}

function SidebarLink({
  item,
  active,
  collapsed,
  badge,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  badge?: boolean;
}) {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={`flex items-center ${
        collapsed ? 'justify-center px-2 py-2' : 'gap-2.5 px-3 py-2.5'
      } rounded-md text-[13px] transition-colors focus-ring ${
        active
          ? 'bg-accent text-primary font-semibold dark:bg-slate-800 dark:text-sky-400'
          : 'text-muted-foreground font-medium hover:text-foreground hover:bg-muted/80'
      }`}
    >
      <span className="relative shrink-0">
        <Icon size={16} />
        {badge && (
          <span
            className="absolute -top-1 -right-1 w-2 h-2 bg-red-600 rounded-full ring-2 ring-white dark:ring-slate-900"
            aria-label="Alert"
          />
        )}
      </span>
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}
