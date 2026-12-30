import { create } from 'zustand';
import type { CanvasBuildStep } from '../../components/automl/workflowToCanvas';

export type WorkflowBuildStatus = 'idle' | 'building' | 'paused' | 'done';

interface WorkflowBuildState {
  status: WorkflowBuildStatus;
  workflowName: string;
  steps: CanvasBuildStep[];
  completedCount: number;
  startBuild: (workflowName: string, steps: CanvasBuildStep[]) => void;
  setCompletedCount: (count: number) => void;
  setStatus: (status: WorkflowBuildStatus) => void;
  reset: () => void;
}

export const useWorkflowBuildStore = create<WorkflowBuildState>((set) => ({
  status: 'idle',
  workflowName: '',
  steps: [],
  completedCount: 0,
  startBuild: (workflowName, steps) =>
    set({
      workflowName,
      steps,
      completedCount: 0,
      status: steps.length > 0 ? 'building' : 'idle',
    }),
  setCompletedCount: (completedCount) => set({ completedCount }),
  setStatus: (status) => set({ status }),
  reset: () =>
    set({
      status: 'idle',
      workflowName: '',
      steps: [],
      completedCount: 0,
    }),
}));
