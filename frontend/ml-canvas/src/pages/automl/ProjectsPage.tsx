import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FolderPlus, Search, Copy, Archive, ArrowRight, Database, GitBranch, Pencil, Check,
} from 'lucide-react';
import { PageHeader } from '../../components/automl/PageHeader';
import { useWorkspaceStore, WorkspaceProject } from '../../core/store/useWorkspaceStore';

/** Projects workspace for organizing datasets, preparation workflows, and pipelines. */
export const ProjectsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    projects,
    activeProjectId,
    setActiveProject,
    createProject,
    renameProject,
    duplicateProject,
    archiveProject,
  } = useWorkspaceStore();

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name'>('updated');
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q),
      )
      .sort((a, b) =>
        sortBy === 'name'
          ? a.name.localeCompare(b.name)
          : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
  }, [projects, query, sortBy]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createProject(newName, newDesc);
    setNewName('');
    setNewDesc('');
    setShowCreate(false);
  };

  const startEdit = (p: WorkspaceProject) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditDesc(p.description);
  };

  const saveEdit = () => {
    if (editingId && editName.trim()) {
      renameProject(editingId, editName, editDesc);
    }
    setEditingId(null);
  };

  const statusClasses: Record<WorkspaceProject['status'], string> = {
    Active: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    Draft: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    Archived: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <PageHeader
        section="Workspace"
        title="Projects"
        description="Organize datasets, data preparation workflows, feature sets, and pipelines into isolated projects."
        actions={
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            <FolderPlus size={16} />
            Create Project
          </button>
        }
      />

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="mb-6 rounded-lg border border-border bg-card p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-project-name" className="block text-xs font-medium text-foreground mb-1">
                Project Name
              </label>
              <input
                id="new-project-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Customer Churn Prep"
                className="w-full h-9 px-3 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label htmlFor="new-project-desc" className="block text-xs font-medium text-foreground mb-1">
                Description
              </label>
              <input
                id="new-project-desc"
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Optional summary of this project"
                className="w-full h-9 px-3 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="h-8 px-3 rounded-md border border-border bg-card text-xs font-medium hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 px-3.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90"
            >
              Create
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects…"
            className="w-full h-9 pl-8 pr-3 rounded-md border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'updated' | 'name')}
          aria-label="Sort projects"
          className="h-9 pl-3 pr-9 rounded-md border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="updated">Sort: Last modified</option>
          <option value="name">Sort: Name</option>
        </select>
        <span className="text-xs text-muted-foreground sm:ml-auto">
          Stored locally in workspace context
        </span>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 border-b border-border text-xs font-medium text-muted-foreground uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">Project</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Datasets</th>
              <th className="px-4 py-3">Last Modified</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((project) => {
              const isSelected = project.id === activeProjectId;
              const isEditing = editingId === project.id;
              return (
                <tr
                  key={project.id}
                  className={isSelected ? 'bg-accent/50' : 'hover:bg-muted/40 transition-colors'}
                >
                  <td className="px-4 py-3">
                    {isEditing ? (
                      <div className="space-y-1.5 max-w-md">
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full h-8 px-2 rounded border border-border bg-background text-sm"
                        />
                        <input
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          className="w-full h-8 px-2 rounded border border-border bg-background text-xs"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveProject(project.id)}
                        className="text-left"
                      >
                        <div className="font-medium text-foreground flex items-center gap-2">
                          {project.name}
                          {isSelected && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                              Active
                            </span>
                          )}
                        </div>
                        {project.description && (
                          <div className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
                            {project.description}
                          </div>
                        )}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex px-2 py-0.5 rounded border text-xs font-medium ${statusClasses[project.status]}`}>
                      {project.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {project.datasetIds.length}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {new Date(project.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {isEditing ? (
                        <button
                          type="button"
                          onClick={saveEdit}
                          className="p-1.5 rounded hover:bg-muted text-emerald-700"
                          aria-label="Save project changes"
                        >
                          <Check size={15} />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(project)}
                          className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                          aria-label="Rename project"
                        >
                          <Pencil size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => duplicateProject(project.id)}
                        className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                        aria-label="Duplicate project"
                      >
                        <Copy size={15} />
                      </button>
                      {project.status !== 'Archived' && (
                        <button
                          type="button"
                          onClick={() => archiveProject(project.id)}
                          className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                          aria-label="Archive project"
                        >
                          <Archive size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No projects match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {activeProject && (
        <section className="mt-6 rounded-lg border border-border bg-card p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Active Project Workspace
              </p>
              <h2 className="text-base font-semibold text-foreground mt-0.5">{activeProject.name}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">{activeProject.description}</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => navigate('/datasets')}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border text-xs font-medium hover:bg-muted"
              >
                <Database size={14} /> Data Sources
              </button>
              <button
                type="button"
                onClick={() => navigate('/prepare/cleaning')}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border text-xs font-medium hover:bg-muted"
              >
                Data Cleaning <ArrowRight size={13} />
              </button>
              <button
                type="button"
                onClick={() => navigate('/pipeline')}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90"
              >
                <GitBranch size={14} /> Open Pipeline Builder
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
