import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Moon, Sun, X } from 'lucide-react';
import logoUrl from '../../../../../static/img/app_logo/logo.png';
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
  isDrawerOpen: boolean;
  asideRef: React.RefObject<HTMLElement>;
  closeDrawer: () => void;
  driftAlert: boolean;
  errorAlert: boolean;
  isDarkMode: boolean;
  toggleTheme: () => void;
}

/** Render the persistent white AutoML desktop rail or mobile navigation drawer. */
export function Sidebar({
  pathname, isMobile, isCollapsed, isDrawerOpen, asideRef, closeDrawer,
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
      <SidebarBrand isCollapsed={isCollapsed} isMobile={isMobile} closeDrawer={closeDrawer} />

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-3" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => {
          const isOpen = expandedGroups[group.id] ?? true;
          return (
            <div key={group.id} className="space-y-0.5">
              {!isCollapsed && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors rounded"
                  aria-expanded={isOpen}
                >
                  <span className="truncate">{group.title}</span>
                  {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
              )}
              {(isCollapsed || isOpen) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => (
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
              )}
            </div>
          );
        })}
      </nav>

      <div className={`${isCollapsed ? 'p-2' : 'p-2.5'} border-t border-border space-y-0.5`}>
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
          className={`flex items-center ${isCollapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'} w-full py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors focus-ring`}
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
  isCollapsed, isMobile, closeDrawer,
}: Pick<SidebarProps, 'isCollapsed' | 'isMobile' | 'closeDrawer'>) {
  return (
    <div
      className={`h-14 shrink-0 ${isCollapsed ? 'px-3' : 'px-4'} border-b border-border flex items-center ${
        isCollapsed ? 'justify-center' : 'gap-2.5'
      } ${isMobile ? 'justify-between' : ''}`}
    >
      <Link to="/dashboard" className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'}`}>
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
      {isMobile && (
        <button
          type="button"
          onClick={closeDrawer}
          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors focus-ring"
          aria-label="Close navigation menu"
        >
          <X size={18} />
        </button>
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
      className={`flex items-center ${collapsed ? 'justify-center px-2' : 'gap-2.5 px-2.5'} py-2 rounded-md text-[13px] transition-colors focus-ring ${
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
