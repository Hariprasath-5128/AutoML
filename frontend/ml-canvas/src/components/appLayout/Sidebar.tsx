import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from 'lucide-react';
import logoUrl from '../../../../../static/img/app_logo/logo.svg';
import {
  BOTTOM_NAV_ITEMS,
  NAV_GROUPS,
  NavItem,
  isNavItemActive,
} from '../automl/navigation';

interface SidebarProps {
  pathname: string;
  isMobile: boolean;
  isCollapsed: boolean;
  onToggleCollapse?: (() => void) | undefined;
  isDrawerOpen: boolean;
  asideRef: React.RefObject<HTMLElement>;
  closeDrawer: () => void;
  driftAlert: boolean;
  errorAlert: boolean;
  isDarkMode: boolean;
  toggleTheme: () => void;
}

/** Routes kept visible as direct 1-click icons when the desktop rail is collapsed. */
const COLLAPSED_PRIMARY_ROUTES = new Set([
  '/dashboard',
  '/datasets',
  '/explore',
  '/prepare/cleaning',
  '/features',
  '/pipeline',
  '/models/recommendations',
  '/jobs',
]);

/** Render the persistent white AutoML desktop rail or mobile navigation drawer. */
export function Sidebar({
  pathname, isMobile, isCollapsed, onToggleCollapse, isDrawerOpen, asideRef, closeDrawer,
  driftAlert, errorAlert, isDarkMode, toggleTheme,
}: SidebarProps) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NAV_GROUPS.map((g) => [g.id, true])),
  );

  const toggleGroup = (id: string) =>
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));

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
            ? 'px-2 py-3 space-y-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'px-2 py-3 space-y-1'
        }`}
        aria-label="Primary navigation"
      >
        {isCollapsed ? (
          NAV_GROUPS.map((group, groupIdx) => {
            const visibleItems = group.items.filter(
              (item) => COLLAPSED_PRIMARY_ROUTES.has(item.to) || isNavItemActive(item, pathname),
            );
            if (visibleItems.length === 0) return null;
            return (
              <div
                key={group.id}
                className={
                  groupIdx > 0
                    ? 'pt-2.5 mt-2.5 border-t border-border/80 dark:border-slate-800 space-y-1.5'
                    : 'space-y-1.5'
                }
              >
                {visibleItems.map((item) => (
                  <SidebarLink
                    key={item.to}
                    item={item}
                    active={isNavItemActive(item, pathname)}
                    collapsed
                    badge={
                      (item.badgeKey === 'drift' && driftAlert) ||
                      (item.badgeKey === 'error' && errorAlert)
                    }
                  />
                ))}
              </div>
            );
          })
        ) : (
          NAV_GROUPS.map((group, groupIdx) => {
            const isOpen = expandedGroups[group.id] ?? true;
            const hasActiveChild = group.items.some((item) => isNavItemActive(item, pathname));
            return (
              <div
                key={group.id}
                className={
                  groupIdx > 0
                    ? 'pt-3 mt-3 border-t border-border/80 dark:border-slate-800'
                    : ''
                }
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 mb-1.5 rounded-md border text-[10px] font-bold uppercase tracking-[0.08em] transition-colors focus-ring ${
                    hasActiveChild
                      ? 'bg-[#EAF1F8] border-[#BFD4EB] text-[#2563A6] hover:bg-[#DCE8F5] dark:bg-sky-950/50 dark:border-sky-800/70 dark:text-sky-300 dark:hover:bg-sky-900/50'
                      : 'bg-slate-100/80 border-border/70 text-slate-600 hover:bg-slate-200/70 dark:bg-slate-800/70 dark:border-slate-700/60 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                  aria-expanded={isOpen}
                >
                  <span className="truncate">{group.title}</span>
                  <span className="shrink-0 opacity-75">
                    {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </span>
                </button>
                {isOpen && (
                  <div className="ml-2.5 pl-2.5 border-l-2 border-slate-200 dark:border-slate-700 space-y-0.5 py-0.5">
                    {group.items.map((item) => (
                      <SidebarLink
                        key={item.to}
                        item={item}
                        active={isNavItemActive(item, pathname)}
                        collapsed={false}
                        badge={
                          (item.badgeKey === 'drift' && driftAlert) ||
                          (item.badgeKey === 'error' && errorAlert)
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </nav>

      <div className={`${isCollapsed ? 'p-2 space-y-1.5' : 'p-2.5 space-y-0.5'} border-t border-border`}>
        {BOTTOM_NAV_ITEMS.map((item) => (
          <SidebarLink
            key={item.to}
            item={item}
            active={isNavItemActive(item, pathname)}
            collapsed={isCollapsed}
          />
        ))}
        <button
          type="button"
          onClick={toggleTheme}
          className={`flex items-center ${isCollapsed ? 'justify-center px-2 py-2' : 'gap-2.5 px-2.5 py-2'} w-full text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors focus-ring`}
          title={isDarkMode ? 'Light Mode' : 'Dark Mode'}
          aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
          {!isCollapsed && <span>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>}
        </button>
      </div>
    </aside>
  );
}

function SidebarBrand({
  isCollapsed, isMobile, closeDrawer, onToggleCollapse,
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
      className={`flex items-center ${collapsed ? 'justify-center px-2 py-1.5' : 'gap-2.5 px-2.5 py-2'} rounded-md text-[13px] transition-colors focus-ring ${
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
