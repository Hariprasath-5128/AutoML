import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  status: 'Active' | 'Draft' | 'Archived';
  datasetIds: string[];
  updatedAt: string;
}

interface WorkspaceState {
  projects: WorkspaceProject[];
  activeProjectId: string;
  activeDatasetId: string | null;
  setActiveProject: (id: string) => void;
  setActiveDataset: (id: string | null) => void;
  createProject: (name: string, description: string) => WorkspaceProject;
  renameProject: (id: string, name: string, description: string) => void;
  duplicateProject: (id: string) => WorkspaceProject | null;
  archiveProject: (id: string) => void;
  linkDatasetToActiveProject: (datasetId: string) => void;
}

const DEFAULT_PROJECT: WorkspaceProject = {
  id: 'default-workspace',
  name: 'Default Project',
  description: 'Primary AutoML workspace for dataset preparation, feature engineering, and modeling.',
  status: 'Active',
  datasetIds: [],
  updatedAt: new Date().toISOString(),
};

/** Client-side project/dataset context persisted locally until a backend projects API is added. */
export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      projects: [DEFAULT_PROJECT],
      activeProjectId: DEFAULT_PROJECT.id,
      activeDatasetId: null,
      setActiveProject: (id) => set({ activeProjectId: id }),
      setActiveDataset: (id) => set({ activeDatasetId: id }),
      createProject: (name, description) => {
        const project: WorkspaceProject = {
          id: `proj-${Date.now()}`,
          name: name.trim(),
          description: description.trim(),
          status: 'Active',
          datasetIds: [],
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({
          projects: [project, ...state.projects],
          activeProjectId: project.id,
        }));
        return project;
      },
      renameProject: (id, name, description) =>
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id
              ? { ...p, name: name.trim() || p.name, description: description.trim(), updatedAt: new Date().toISOString() }
              : p,
          ),
        })),
      duplicateProject: (id) => {
        const orig = get().projects.find((p) => p.id === id);
        if (!orig) return null;
        const copy: WorkspaceProject = {
          ...orig,
          id: `proj-${Date.now()}`,
          name: `${orig.name} (Copy)`,
          status: 'Draft',
          updatedAt: new Date().toISOString(),
        };
        set((state) => ({ projects: [copy, ...state.projects] }));
        return copy;
      },
      archiveProject: (id) =>
        set((state) => ({
          projects: state.projects.map((p) =>
            p.id === id ? { ...p, status: 'Archived', updatedAt: new Date().toISOString() } : p,
          ),
        })),
      linkDatasetToActiveProject: (datasetId) =>
        set((state) => ({
          activeDatasetId: datasetId,
          projects: state.projects.map((p) =>
            p.id === state.activeProjectId && !p.datasetIds.includes(datasetId)
              ? { ...p, datasetIds: [...p.datasetIds, datasetId], updatedAt: new Date().toISOString() }
              : p,
          ),
        })),
    }),
    { name: 'automl-workspace-context' },
  ),
);
