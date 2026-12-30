import React, { useCallback, useEffect, useRef } from 'react';
import type { Edge, Node } from '@xyflow/react';
import { v4 as uuidv4 } from 'uuid';
import { Check, FastForward, Pause, Play, Sparkles, X } from 'lucide-react';
import { registry } from '../../core/registry/NodeRegistry';
import { useGraphStore } from '../../core/store/useGraphStore';
import { useWorkflowBuildStore } from '../../core/store/useWorkflowBuildStore';
import {
  FIT_VIEW_EVENT,
  FOCUS_NODE_EVENT,
  type FocusNodeDetail,
} from '../../core/hooks/useKeyboardShortcuts';

const STEP_INTERVAL_MS = 700;

/**
 * Animates a validated AI workflow onto the Pipeline Canvas one component
 * at a time, connecting each step in sequence and tracking progress in a
 * compact floating HUD.
 */
export const WorkflowBuildOverlay: React.FC = () => {
  const status = useWorkflowBuildStore((s) => s.status);
  const workflowName = useWorkflowBuildStore((s) => s.workflowName);
  const steps = useWorkflowBuildStore((s) => s.steps);
  const completedCount = useWorkflowBuildStore((s) => s.completedCount);
  const setCompletedCount = useWorkflowBuildStore((s) => s.setCompletedCount);
  const setStatus = useWorkflowBuildStore((s) => s.setStatus);
  const reset = useWorkflowBuildStore((s) => s.reset);

  const placedIdsRef = useRef<Array<{ nodeId: string; outputHandle: string }>>([]);
  const initializedForRef = useRef<string>('');

  const createNode = useCallback((index: number): { node: Node; outputHandle: string } | null => {
    const step = steps[index];
    if (!step) return null;
    const def = registry.get(step.nodeType);
    if (!def) return null;
    const id = `${step.nodeType}-${uuidv4()}`;
    const node: Node = {
      id,
      type: 'custom',
      position: step.position,
      selected: true,
      data: {
        definitionType: step.nodeType,
        catalogType: step.nodeType,
        ...(def.getDefaultConfig() as object),
        ...step.configOverrides,
      },
    };
    return { node, outputHandle: step.outputHandle };
  }, [steps]);

  const appendSingleStep = useCallback(
    (index: number) => {
      const step = steps[index];
      if (!step) return;
      const created = createNode(index);
      if (!created) {
        setCompletedCount(index + 1);
        return;
      }

      const graph = useGraphStore.getState();
      if (index === 0) placedIdsRef.current = [];
      const prevNodes = index === 0 ? [] : graph.nodes.map((n) => (n.selected ? { ...n, selected: false } : n));
      const prevEdges = index === 0 ? [] : graph.edges;
      const prevEntry = index > 0 ? placedIdsRef.current[placedIdsRef.current.length - 1] : undefined;

      const nextEdges: Edge[] = [...prevEdges];
      if (prevEntry && step.inputHandle) {
        nextEdges.push({
          id: `e-${prevEntry.nodeId}-${created.node.id}-${uuidv4().slice(0, 8)}`,
          source: prevEntry.nodeId,
          target: created.node.id,
          sourceHandle: prevEntry.outputHandle,
          targetHandle: step.inputHandle,
          type: 'custom',
          animated: true,
        });
      }

      placedIdsRef.current.push({ nodeId: created.node.id, outputHandle: created.outputHandle });
      graph.setGraph([...prevNodes, created.node], nextEdges);
      setCompletedCount(index + 1);

      window.dispatchEvent(
        new CustomEvent<FocusNodeDetail>(FOCUS_NODE_EVENT, {
          detail: {
            id: created.node.id,
            ...(prevEntry ? { relatedNodeIds: [prevEntry.nodeId] } : {}),
            focusWrapper: false,
          },
        }),
      );
    },
    [createNode, setCompletedCount, steps],
  );

  const finalizeEdges = useCallback(() => {
    const graph = useGraphStore.getState();
    const placedIds = new Set(placedIdsRef.current.map((p) => p.nodeId));
    graph.setGraph(
      graph.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
      graph.edges.map((e) => (placedIds.has(e.target) ? { ...e, animated: false } : e)),
    );
    window.dispatchEvent(new Event(FIT_VIEW_EVENT));
  }, []);

  const finishImmediately = useCallback(() => {
    const graph = useGraphStore.getState();
    const isFresh = completedCount === 0;
    if (isFresh) placedIdsRef.current = [];
    const nextNodes: Node[] = isFresh
      ? []
      : graph.nodes.map((n) => (n.selected ? { ...n, selected: false } : n));
    const nextEdges: Edge[] = isFresh ? [] : [...graph.edges];

    for (let i = completedCount; i < steps.length; i++) {
      const step = steps[i];
      if (!step) continue;
      const created = createNode(i);
      if (!created) continue;
      const prevEntry = placedIdsRef.current[placedIdsRef.current.length - 1];
      if (prevEntry && step.inputHandle) {
        nextEdges.push({
          id: `e-${prevEntry.nodeId}-${created.node.id}-${uuidv4().slice(0, 8)}`,
          source: prevEntry.nodeId,
          target: created.node.id,
          sourceHandle: prevEntry.outputHandle,
          targetHandle: step.inputHandle,
          type: 'custom',
          animated: false,
        });
      }
      placedIdsRef.current.push({ nodeId: created.node.id, outputHandle: created.outputHandle });
      nextNodes.push({ ...created.node, selected: false });
    }

    graph.setGraph(nextNodes, nextEdges);
    setCompletedCount(steps.length);
    setStatus('done');
    window.setTimeout(() => window.dispatchEvent(new Event(FIT_VIEW_EVENT)), 60);
  }, [completedCount, createNode, setCompletedCount, setStatus, steps]);

  // Reset local refs whenever a brand-new workflow plan starts
  useEffect(() => {
    const key = `${workflowName}|${steps.map((s) => s.id).join(',')}`;
    if (status === 'building' && completedCount === 0 && initializedForRef.current !== key) {
      initializedForRef.current = key;
      placedIdsRef.current = [];
    }
    if (status === 'idle') {
      initializedForRef.current = '';
      placedIdsRef.current = [];
    }
  }, [status, workflowName, steps, completedCount]);

  // Step-by-step timer
  useEffect(() => {
    if (status !== 'building' || steps.length === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      finishImmediately();
      return;
    }

    if (completedCount >= steps.length) {
      const doneTimer = window.setTimeout(() => {
        finalizeEdges();
        setStatus('done');
      }, 320);
      return () => window.clearTimeout(doneTimer);
    }

    const delay = completedCount === 0 ? 180 : STEP_INTERVAL_MS;
    const timer = window.setTimeout(() => {
      appendSingleStep(completedCount);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [status, steps.length, completedCount, appendSingleStep, finalizeEdges, finishImmediately, setStatus]);

  if (status === 'idle' || steps.length === 0) return null;

  const pct = Math.min(100, Math.round((completedCount / steps.length) * 100));
  const currentStep = steps[Math.min(completedCount, steps.length - 1)];

  return (
    <div
      role="status"
      aria-live="polite"
      className="relative shrink-0 w-full border-b border-border bg-card/95 backdrop-blur-md shadow-sm text-card-foreground z-30"
    >
      <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {/* Status & Workflow Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          {status === 'done' ? (
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Check size={11} />
            </span>
          ) : (
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles size={11} />
            </span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {status === 'done' ? 'Workflow Implemented' : 'Building on Canvas'}
              </span>
              <span className="text-[12.5px] font-semibold truncate">{workflowName}</span>
            </div>
            <div className="text-[11px] text-muted-foreground truncate">
              {status === 'done'
                ? `${steps.length} components placed and connected`
                : status === 'paused'
                  ? `Paused at step ${completedCount + 1} of ${steps.length}`
                  : `Step ${completedCount + 1}/${steps.length}: ${currentStep?.label ?? ''}`}
            </div>
          </div>
        </div>

        {/* Step chips */}
        <div className="flex flex-wrap items-center gap-1 min-w-0">
          {steps.map((step, i) => {
            const isDone = i < completedCount;
            const isCurrent = status !== 'done' && i === completedCount;
            return (
              <span
                key={step.id}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  isDone
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                }`}
              >
                {isDone && <Check size={9} />}
                {i + 1}. {step.subtitle}
              </span>
            );
          })}
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {status !== 'done' ? (
            <>
              <button
                type="button"
                onClick={() => setStatus(status === 'paused' ? 'building' : 'paused')}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-border bg-background text-[11px] font-medium hover:bg-muted transition-colors"
              >
                {status === 'paused' ? <Play size={11} /> : <Pause size={11} />}
                {status === 'paused' ? 'Resume' : 'Pause'}
              </button>
              <button
                type="button"
                onClick={finishImmediately}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-medium hover:opacity-90 transition-opacity"
              >
                <FastForward size={11} />
                Place all
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 h-7 px-3 rounded-lg bg-primary text-primary-foreground text-[11px] font-medium hover:opacity-90 transition-opacity"
            >
              Done
            </button>
          )}
          <button
            type="button"
            onClick={reset}
            aria-label="Dismiss workflow builder"
            className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted transition-colors shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Slim integrated progress bar along bottom edge */}
      <div className="h-0.5 w-full bg-muted overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            status === 'done' ? 'bg-emerald-500' : 'bg-primary'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};
