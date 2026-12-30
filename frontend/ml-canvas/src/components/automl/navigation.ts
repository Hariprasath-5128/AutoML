import {
  LucideIcon,
  LayoutDashboard,
  FolderKanban,
  Database,
  BarChart2,
  Sparkles,
  SlidersHorizontal,
  Wand2,
  GitBranch,
  Lightbulb,
  PlayCircle,
  FlaskConical,
  Activity,
  Archive,
  TrendingUp,
  ScrollText,
  Stethoscope,
  Settings,
  HelpCircle,
  Rocket,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  aliases?: string[];
  icon: LucideIcon;
  badgeKey?: 'drift' | 'error';
  keywords?: string;
}

export interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'workspace',
    title: 'Workspace',
    items: [
      { label: 'Dashboard', to: '/dashboard', aliases: ['/'], icon: LayoutDashboard, keywords: 'home overview summary' },
      { label: 'Projects', to: '/projects', icon: FolderKanban, keywords: 'organize workspace folders' },
    ],
  },
  {
    id: 'data-preparation',
    title: '01 · Data Preparation',
    items: [
      { label: 'Data Sources', to: '/datasets', aliases: ['/data'], icon: Database, keywords: 'upload csv parquet json datasets' },
      { label: 'Data Explorer', to: '/explore', aliases: ['/eda'], icon: BarChart2, keywords: 'eda profile distributions correlations' },
      { label: 'Data Cleaning', to: '/prepare/cleaning', icon: Sparkles, keywords: 'missing duplicates outliers invalid types' },
      { label: 'Transformations', to: '/prepare/transformations', icon: SlidersHorizontal, keywords: 'scale encode normalize bin filter' },
      { label: 'Feature Engineering', to: '/features', icon: Wand2, keywords: 'formula derive interaction selection' },
      { label: 'Pipeline Builder', to: '/pipeline', aliases: ['/canvas'], icon: GitBranch, keywords: 'canvas visual graph workflow' },
    ],
  },
  {
    id: 'model-training',
    title: '02 · Model Training',
    items: [
      { label: 'Model Recommendations', to: '/models/recommendations', icon: Lightbulb, keywords: 'suggest shortlist classification regression' },
      { label: 'Training & Evaluation', to: '/models/train', icon: PlayCircle, keywords: 'fit cv hyperparameters metrics' },
      { label: 'Experiments', to: '/experiments', icon: FlaskConical, keywords: 'compare runs metrics' },
      { label: 'Jobs', to: '/jobs', icon: Activity, keywords: 'queue running completed failed' },
      { label: 'Model Registry', to: '/registry', icon: Archive, keywords: 'versions artifacts export' },
    ],
  },
  {
    id: 'monitoring',
    title: 'Monitoring & Management',
    items: [
      { label: 'Data Quality & Drift', to: '/monitoring', aliases: ['/drift'], icon: TrendingUp, badgeKey: 'drift', keywords: 'psi ks schema drift' },
      { label: 'Activity & Audit', to: '/activity', aliases: ['/audit'], icon: ScrollText, keywords: 'history log changes' },
      { label: 'Diagnostics', to: '/diagnostics', aliases: ['/errors', '/slow-nodes'], icon: Stethoscope, badgeKey: 'error', keywords: 'errors performance slow nodes' },
      { label: 'Deployments', to: '/deployments', icon: Rocket, keywords: 'inference endpoints serve' },
    ],
  },
];

export const BOTTOM_NAV_ITEMS: NavItem[] = [
  { label: 'Settings', to: '/settings', icon: Settings, keywords: 'preferences workspace theme storage' },
  { label: 'Help & Documentation', to: '/help', icon: HelpCircle, keywords: 'guide shortcuts troubleshooting' },
];

export const ALL_NAV_ITEMS: NavItem[] = [
  ...NAV_GROUPS.flatMap((g) => g.items),
  ...BOTTOM_NAV_ITEMS,
];

/** Workspaces that auto-collapse the desktop sidebar for maximum horizontal room. */
export const WIDE_WORKSPACE_PATHS = new Set([
  '/canvas',
  '/pipeline',
  '/eda',
  '/explore',
  '/prepare/cleaning',
  '/prepare/transformations',
  '/features',
]);

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (pathname === item.to) return true;
  return Boolean(item.aliases?.includes(pathname));
}

export function getBreadcrumbForPath(pathname: string): { section: string; label: string } {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavItemActive(item, pathname)) {
        return { section: group.title, label: item.label };
      }
    }
  }
  for (const item of BOTTOM_NAV_ITEMS) {
    if (isNavItemActive(item, pathname)) {
      return { section: 'System', label: item.label };
    }
  }
  return { section: 'Workspace', label: 'Dashboard' };
}

/** Return the contextual sidebar section ID for the given route, or null for standalone pages. */
export function getSectionGroupIdForPath(pathname: string): string | null {
  for (const group of NAV_GROUPS) {
    if (group.id === 'workspace') continue;
    if (group.items.some((item) => isNavItemActive(item, pathname))) {
      return group.id;
    }
  }
  return null;
}

export function getNavGroupById(id: string | null): NavGroup | undefined {
  if (!id) return undefined;
  return NAV_GROUPS.find((g) => g.id === id);
}
