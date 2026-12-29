import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { PageHeader } from '../../components/automl/PageHeader';
import { useLayoutTheme } from '../../components/appLayout/useLayoutTheme';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';

/** Workspace Settings & preferences page. */
export const SettingsPage: React.FC = () => {
  const { isDarkMode, toggleTheme } = useLayoutTheme();
  const { projects, activeProjectId } = useWorkspaceStore();
  const activeProject = projects.find((p) => p.id === activeProjectId);

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      <PageHeader
        section="System"
        title="Settings"
        description="Manage workspace appearance, local context preferences, and runtime information."
      />

      <section className="rounded-lg border border-border bg-card p-5 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Appearance</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Switch between the light neutral engineering workspace and dark mode.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-md border border-border bg-background text-xs font-medium hover:bg-muted"
        >
          {isDarkMode ? <Sun size={15} /> : <Moon size={15} />}
          {isDarkMode ? 'Light Mode' : 'Dark Mode'}
        </button>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 space-y-2 text-sm">
        <h2 className="text-sm font-semibold text-foreground">Workspace Context</h2>
        <div className="text-xs text-muted-foreground">
          Active Project: <span className="font-medium text-foreground">{activeProject?.name ?? 'Default Project'}</span>
        </div>
        <div className="text-xs text-muted-foreground">
          Total Local Projects: <span className="font-mono text-foreground">{projects.length}</span>
        </div>
        <p className="text-[11px] text-muted-foreground pt-1">
          Project organization is currently persisted in browser local storage (`automl-workspace-context`). Datasets, jobs, pipelines, and models are served directly by the backend API.
        </p>
      </section>
    </div>
  );
};
