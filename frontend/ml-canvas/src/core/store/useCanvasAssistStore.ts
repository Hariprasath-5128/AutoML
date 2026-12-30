import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import {
  requestCanvasAssistFix,
  type CanvasFixAction,
} from '../api/canvasAssist';
import { useGraphStore, type GraphValidationIssue } from './useGraphStore';
import { registry } from '../registry/NodeRegistry';
import { FOCUS_NODE_EVENT } from '../hooks/useKeyboardShortcuts';

export type AssistSessionStatus = 'idle' | 'analyzing' | 'asking' | 'done' | 'error';
export type ActionDecision = 'applied' | 'skipped';

export interface AssistLogEntry {
  action: CanvasFixAction;
  decision: ActionDecision;
}

interface CanvasAssistState {
  status: AssistSessionStatus;
  summary: string;
  provider: 'groq' | 'deterministic_fallback' | null;
  modelId: string;
  actions: CanvasFixAction[];
  currentIndex: number;
  log: AssistLogEntry[];
  error: string | null;
  activeIssueLabel: string;
  startAssist: (issue: GraphValidationIssue) => Promise<void>;
  startAssistAll: (issues: GraphValidationIssue[]) => Promise<void>;
  allowCurrent: () => void;
  skipCurrent: () => void;
  reset: () => void;
}

function buildRequestForIssue(issue: GraphValidationIssue) {
  const state = useGraphStore.getState();
  const node = state.nodes.find((n) => n.id === issue.nodeId);
  const nodeData = (node?.data ?? {}) as Record<string, unknown>;
  const nodeType = typeof nodeData.definitionType === 'string' ? nodeData.definitionType : '';

  const datasetNode = state.nodes.find((n) => n.data?.definitionType === 'dataset_node');
  const datasetId =
    (typeof nodeData.datasetId === 'string' && nodeData.datasetId) ||
    (typeof datasetNode?.data?.datasetId === 'string' ? (datasetNode.data.datasetId as string) : null);

  const splitterNode = state.nodes.find((n) => n.data?.definitionType === 'TrainTestSplitter');
  const targetColumn =
    typeof splitterNode?.data?.target_column === 'string' && splitterNode.data.target_column
      ? (splitterNode.data.target_column as string)
      : null;

  // Gather upstream schema if available
  const incomingEdge = state.edges.find((e) => e.target === issue.nodeId);
  const upstreamSchema = incomingEdge
    ? state.predictedSchemas[incomingEdge.source]
    : datasetNode
      ? state.predictedSchemas[datasetNode.id]
      : null;

  const availableCols = upstreamSchema?.columns ?? [];
  const dtypes = upstreamSchema?.dtypes ?? {};
  const numericCols = availableCols.filter((c) => /int|float|double|number/i.test(dtypes[c] ?? ''));
  const categoricalCols = availableCols.filter(
    (c) => /object|str|cat|bool/i.test(dtypes[c] ?? ''),
  );

  // Pick a likely upstream node for connection fixes (last node before orphan, or dataset node)
  let upstreamNodeId: string | null = null;
  let upstreamOutputHandle: string | null = null;
  const candidateSources = state.nodes.filter((n) => n.id !== issue.nodeId);
  const nodeIndex = state.nodes.findIndex((n) => n.id === issue.nodeId);
  const preferredSource =
    (nodeIndex > 0 ? state.nodes[nodeIndex - 1] : undefined) ??
    datasetNode ??
    candidateSources[candidateSources.length - 1];

  if (preferredSource) {
    upstreamNodeId = preferredSource.id;
    const def = registry.get(preferredSource.data?.definitionType as string);
    upstreamOutputHandle =
      preferredSource.data?.definitionType === 'TrainTestSplitter'
        ? 'train'
        : def?.outputs?.[0]?.id ?? 'out';
  }

  return {
    dataset_id: datasetId,
    issue: {
      node_id: issue.nodeId,
      node_type: nodeType,
      node_label: issue.nodeLabel,
      category: issue.category,
      field: issue.field ?? null,
      message: issue.message,
    },
    node_config: nodeData,
    available_columns: availableCols,
    numeric_columns: numericCols,
    categorical_columns: categoricalCols,
    target_column: targetColumn,
    upstream_node_id: upstreamNodeId,
    upstream_output_handle: upstreamOutputHandle,
    dataset_node_id: datasetNode?.id ?? null,
  };
}

function executeActionOnCanvas(action: CanvasFixAction) {
  const graph = useGraphStore.getState();

  if (action.type === 'update_node_data') {
    graph.updateNodeData(action.node_id, action.patch);
    graph.selectNode(action.node_id);
    window.dispatchEvent(
      new CustomEvent(FOCUS_NODE_EVENT, {
        detail: { id: action.node_id, focusWrapper: false },
      }),
    );
    return;
  }

  if (action.type === 'connect_nodes' && action.source_node_id) {
    const exists = graph.edges.some(
      (e) => e.source === action.source_node_id && e.target === action.node_id,
    );
    if (!exists) {
      graph.setGraph(graph.nodes, [
        ...graph.edges,
        {
          id: `e-${action.source_node_id}-${action.node_id}-${uuidv4().slice(0, 8)}`,
          source: action.source_node_id,
          target: action.node_id,
          sourceHandle: action.source_handle ?? 'out',
          targetHandle: action.target_handle ?? 'in',
          type: 'custom',
        },
      ]);
    }
    graph.selectNode(action.node_id);
    window.dispatchEvent(
      new CustomEvent(FOCUS_NODE_EVENT, {
        detail: {
          id: action.node_id,
          relatedNodeIds: [action.source_node_id],
          focusWrapper: false,
        },
      }),
    );
    return;
  }

  if (action.type === 'remove_node') {
    graph.setGraph(
      graph.nodes.filter((n) => n.id !== action.node_id),
      graph.edges.filter((e) => e.source !== action.node_id && e.target !== action.node_id),
    );
  }
}

export const useCanvasAssistStore = create<CanvasAssistState>((set, get) => ({
  status: 'idle',
  summary: '',
  provider: null,
  modelId: '',
  actions: [],
  currentIndex: 0,
  log: [],
  error: null,
  activeIssueLabel: '',

  startAssist: async (issue) => {
    set({
      status: 'analyzing',
      summary: '',
      provider: null,
      modelId: '',
      actions: [],
      currentIndex: 0,
      log: [],
      error: null,
      activeIssueLabel: issue.nodeLabel,
    });
    try {
      const resp = await requestCanvasAssistFix(buildRequestForIssue(issue));
      if (resp.actions.length === 0) {
        set({
          status: 'done',
          summary: resp.summary || 'No safe automated actions available for this issue.',
          provider: resp.provider,
          modelId: resp.model_id,
        });
        return;
      }
      set({
        status: 'asking',
        summary: resp.summary,
        provider: resp.provider,
        modelId: resp.model_id,
        actions: resp.actions,
        currentIndex: 0,
      });
    } catch (err) {
      set({
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to prepare AI fix.',
      });
    }
  },

  startAssistAll: async (issues) => {
    if (issues.length === 0) return;
    set({
      status: 'analyzing',
      summary: '',
      provider: null,
      modelId: '',
      actions: [],
      currentIndex: 0,
      log: [],
      error: null,
      activeIssueLabel: `${issues.length} issue${issues.length === 1 ? '' : 's'}`,
    });
    try {
      const responses = await Promise.all(
        issues.map((issue) => requestCanvasAssistFix(buildRequestForIssue(issue))),
      );
      const mergedActions: CanvasFixAction[] = [];
      let provider: 'groq' | 'deterministic_fallback' = 'deterministic_fallback';
      let modelId = '';
      for (const r of responses) {
        if (r.provider === 'groq') {
          provider = 'groq';
          modelId = r.model_id;
        } else if (!modelId) {
          modelId = r.model_id;
        }
        for (const a of r.actions) {
          mergedActions.push({ ...a, action_id: `${mergedActions.length}-${a.action_id}` });
        }
      }
      if (mergedActions.length === 0) {
        set({
          status: 'done',
          summary: 'No automated actions available for the current issues.',
          provider,
          modelId,
        });
        return;
      }
      set({
        status: 'asking',
        summary: `Prepared ${mergedActions.length} action${mergedActions.length === 1 ? '' : 's'} requiring your approval.`,
        provider,
        modelId,
        actions: mergedActions,
        currentIndex: 0,
      });
    } catch (err) {
      set({
        status: 'error',
        error: err instanceof Error ? err.message : 'Failed to prepare AI fixes.',
      });
    }
  },

  allowCurrent: () => {
    const { actions, currentIndex, log } = get();
    const current = actions[currentIndex];
    if (!current) return;
    executeActionOnCanvas(current);
    const nextLog: AssistLogEntry[] = [...log, { action: current, decision: 'applied' }];
    const nextIndex = currentIndex + 1;
    set({
      log: nextLog,
      currentIndex: nextIndex,
      status: nextIndex >= actions.length ? 'done' : 'asking',
    });
  },

  skipCurrent: () => {
    const { actions, currentIndex, log } = get();
    const current = actions[currentIndex];
    if (!current) return;
    const nextLog: AssistLogEntry[] = [...log, { action: current, decision: 'skipped' }];
    const nextIndex = currentIndex + 1;
    set({
      log: nextLog,
      currentIndex: nextIndex,
      status: nextIndex >= actions.length ? 'done' : 'asking',
    });
  },

  reset: () =>
    set({
      status: 'idle',
      summary: '',
      provider: null,
      modelId: '',
      actions: [],
      currentIndex: 0,
      log: [],
      error: null,
      activeIssueLabel: '',
    }),
}));
