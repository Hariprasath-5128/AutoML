import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Loader2,
  Play,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { RunCard, RunCardStatus, RunCardStep } from '@/components/ui/run-card';
import { DatasetService } from '../../core/api/datasets';
import {
  RecommendationResponse,
  RecommendationService,
  RecommendationStatus,
} from '../../core/api/recommendations';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';

const ANALYSIS_STEPS: RunCardStep[] = [
  { id: 'extract', title: 'Extracting dataset metadata', icon: 'search' },
  { id: 'knn', title: 'Matching similar datasets', icon: 'spark' },
  { id: 'validate', title: 'Validating leakage & rules', icon: 'lock' },
  { id: 'explain', title: 'Generating explanation', icon: 'chat' },
];

const STEP_ADVANCE_MS = 550;

function useIsDarkMode(): boolean {
  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setDark(document.documentElement.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  return dark;
}

/** Floating bottom-right AI Assistant triggering the two-model Gower KNN + Validator + Qwen3.5-4B recommender. */
export const AIAssistantWidget: React.FC = () => {
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();
  const isDark = useIsDarkMode();
  const [open, setOpen] = useState(false);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [status, setStatus] = useState<RecommendationStatus | null>(null);
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // RunCard controlled state
  const [runStatus, setRunStatus] = useState<RunCardStatus>('idle');
  const [runSteps, setRunSteps] = useState<RunCardStep[]>(ANALYSIS_STEPS);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [runResult, setRunResult] = useState('');
  const runIdRef = useRef(0);
  const stepStartRef = useRef<number>(0);
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const cardWrapRef = useRef<HTMLDivElement | null>(null);
  const [cardScale, setCardScale] = useState(1.26);

  useEffect(() => {
    if (!open) return;
    DatasetService.getUsable()
      .then((list) => {
        setDatasets(list);
        if (!activeDatasetId && list[0]) setActiveDataset(list[0].source_id || list[0].id);
      })
      .catch(() => undefined);
    RecommendationService.getStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, [open, activeDatasetId, setActiveDataset]);

  useEffect(() => {
    if (!open || !activeDatasetId) return;
    DatasetService.getProfile(activeDatasetId)
      .then((profile) => {
        const cols = profile.columns.map((c) => c.name);
        setColumns(cols);
        setTarget(cols[cols.length - 1] ?? '');
      })
      .catch(() => setColumns([]));
  }, [open, activeDatasetId]);

  useEffect(() => {
    const el = cardWrapRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setCardScale(Math.max(0.95, Math.min(1.42, (w - 4) / 260)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open, runStatus]);

  // Step the visible stage forward while awaiting the real backend response.
  // The final stage ("explain") remains running until the API actually resolves.
  useEffect(() => {
    if (runStatus !== 'running' || !loading) return;
    if (activeStepIdx >= ANALYSIS_STEPS.length - 1) return;

    const timer = window.setTimeout(() => {
      const now = performance.now();
      const elapsedSec = Math.max(0.1, Math.round(((now - stepStartRef.current) / 1000) * 10) / 10);
      stepStartRef.current = now;
      const nextIdx = activeStepIdx + 1;
      setRunSteps((prev) =>
        prev.map((s, i) => {
          if (i === activeStepIdx) return { ...s, state: 'done', duration: elapsedSec };
          if (i === nextIdx) return { ...s, state: 'running' };
          return s;
        }),
      );
      setActiveStepIdx(nextIdx);
    }, STEP_ADVANCE_MS);

    return () => window.clearTimeout(timer);
  }, [runStatus, loading, activeStepIdx]);

  const runAnalysis = async () => {
    if (!activeDatasetId) return;
    const runId = ++runIdRef.current;
    setLoading(true);
    setError(null);
    setResult(null);
    setRunResult('');
    stepStartRef.current = performance.now();
    setActiveStepIdx(0);
    setRunSteps(
      ANALYSIS_STEPS.map((s, i) => ({
        ...s,
        state: i === 0 ? 'running' : 'pending',
        duration: undefined,
      })),
    );
    setRunStatus('running');

    try {
      const resp = await RecommendationService.recommend({
        dataset_id: activeDatasetId,
        target_column: target || undefined,
        k: 5,
        top_n_workflows: 5,
        use_llm: true,
      });
      if (runIdRef.current !== runId) return;

      const finalElapsed = Math.max(
        0.1,
        Math.round(((performance.now() - stepStartRef.current) / 1000) * 10) / 10,
      );
      setRunSteps((prev) =>
        prev.map((s) => {
          if (s.state === 'done') return s;
          return { ...s, state: 'done', duration: s.state === 'running' ? finalElapsed : 0.1 };
        }),
      );
      setRunResult(`${resp.workflows.length} workflows`);
      setRunStatus('finished');
      setResult(resp);
    } catch (err) {
      if (runIdRef.current !== runId) return;
      const finalElapsed = Math.max(
        0.1,
        Math.round(((performance.now() - stepStartRef.current) / 1000) * 10) / 10,
      );
      setRunSteps((prev) =>
        prev.map((s) => (s.state === 'running' ? { ...s, state: 'failed', duration: finalElapsed } : s)),
      );
      setRunStatus('stopped');
      setError(err instanceof Error ? err.message : 'Failed to run assistant.');
      setResult(null);
    } finally {
      if (runIdRef.current === runId) {
        setLoading(false);
      }
    }
  };

  const handlePause = () => {
    setRunStatus('paused');
  };

  const handleResume = () => {
    if (!loading) return;
    stepStartRef.current = performance.now();
    setRunStatus('running');
  };

  const handleStop = () => {
    runIdRef.current += 1;
    setLoading(false);
    setRunSteps((prev) => prev.map((s) => (s.state === 'running' ? { ...s, state: 'pending' } : s)));
    setRunStatus('stopped');
  };

  const handleReview = () => {
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentStepId = ANALYSIS_STEPS[activeStepIdx]?.id;

  const cardThemeProps = isDark
    ? {
        background: '#0f172a',
        border: '#334155',
        surface: '#1e293b',
        idleSurface: '#1e293b',
        color: '#f1f5f9',
        muted: '#94a3b8',
        iconColor: '#94a3b8',
        accent: '#2563a6',
        accentText: '#ffffff',
        secondary: '#1e293b',
        danger: '#f87171',
        dangerSurface: '#450a0a',
        askSurface: '#431407',
        askColor: '#fb923c',
        success: '#15803d',
        successText: '#ffffff',
      }
    : {
        background: '#ffffff',
        border: '#e5e7eb',
        surface: '#eaf1f8',
        idleSurface: '#f1f5f9',
        color: '#1f2937',
        muted: '#64748b',
        iconColor: '#64748b',
        accent: '#2563a6',
        accentText: '#ffffff',
        secondary: '#f1f5f9',
        danger: '#b91c1c',
        dangerSurface: '#fef2f2',
        askSurface: '#fff7ed',
        askColor: '#b45309',
        success: '#15803d',
        successText: '#ffffff',
      };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="fixed bottom-5 right-5 z-40 h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 flex items-center justify-center transition-colors focus-ring"
        aria-label={open ? 'Close AI assistant' : 'Open AI assistant'}
        title="AI Assistant (Workflow Recommender)"
      >
        {open ? <X size={20} /> : <Bot size={22} />}
      </button>

      {open && (
        <aside
          role="dialog"
          aria-label="AI Assistant"
          className="fixed bottom-20 right-5 z-40 w-[min(420px,calc(100vw-2.5rem))] max-h-[min(620px,calc(100vh-7rem))] rounded-xl border border-border bg-card shadow-xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-border bg-muted/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="p-1.5 rounded-md bg-primary/10 text-primary shrink-0">
                <Bot size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-foreground truncate">AI Assistant</div>
                <div className="text-[11px] text-muted-foreground truncate">
                  Weighted KNN · Rule Validator · Qwen3.5-4B
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted"
              aria-label="Close panel"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            <div className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-emerald-600" />
                {status
                  ? `${status.knowledge_base_size} KB datasets · PyMFE: ${status.pymfe_available ? 'on' : 'custom'}`
                  : 'Ready'}
              </span>
              <span className="font-mono">
                {status?.qwen_endpoint_configured ? 'Qwen live' : 'Fallback'}
              </span>
            </div>

            <div className="space-y-2.5">
              <div>
                <label htmlFor="ai-ds" className="block font-medium text-foreground mb-1">
                  Dataset
                </label>
                <select
                  id="ai-ds"
                  value={activeDatasetId ?? ''}
                  onChange={(e) => setActiveDataset(e.target.value || null)}
                  className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-xs"
                >
                  <option value="">Select dataset…</option>
                  {datasets.map((d) => {
                    const id = d.source_id || d.id;
                    return (
                      <option key={id} value={id}>
                        {d.name}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label htmlFor="ai-target" className="block font-medium text-foreground mb-1">
                  Target Column (Optional)
                </label>
                <select
                  id="ai-target"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-xs"
                >
                  <option value="">None</option>
                  {columns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => void runAnalysis()}
                disabled={!activeDatasetId || loading}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-primary text-primary-foreground font-medium hover:bg-primary/90 disabled:opacity-50"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                Recommend Preprocessing Workflows
              </button>
            </div>

            {runStatus !== 'idle' && (
              <div ref={cardWrapRef} className="w-full py-1">
                <RunCard
                  steps={runSteps}
                  status={runStatus}
                  current={currentStepId}
                  result={runResult}
                  size={cardScale}
                  maxRows={4}
                  title="Recommendation analysis run"
                  labels={{
                    idle: 'Ready to analyze',
                    finished: 'Finished',
                    stopped: 'Stopped',
                    review: 'View results',
                    rerun: 'Run again',
                  }}
                  onPause={handlePause}
                  onResume={handleResume}
                  onStop={handleStop}
                  onReview={handleReview}
                  onRerun={() => void runAnalysis()}
                  {...cardThemeProps}
                />
              </div>
            )}

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-700 dark:bg-red-950/30 dark:border-red-800 dark:text-red-300">
                {error}
              </div>
            )}

            {result && (
              <div ref={resultsRef} className="space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Top {result.workflows.length} Validated Workflows ({result.explanation_source})
                </div>
                {result.workflows.map((wf) => (
                  <div
                    key={wf.workflow_id}
                    className="rounded-lg border border-border bg-background p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-foreground">
                          #{wf.rank} {wf.workflow_name}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Score {(wf.weighted_score * 100).toFixed(1)}% · CV{' '}
                          {wf.avg_cv_score.toFixed(3)} ({wf.primary_metric})
                        </div>
                      </div>
                      {wf.validation.status === 'passed' ? (
                        <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                      ) : wf.validation.status === 'warnings' ? (
                        <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                      ) : (
                        <XCircle size={15} className="text-red-600 shrink-0" />
                      )}
                    </div>
                    {wf.explanation && (
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {wf.explanation.summary}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {wf.steps.map((s) => (
                        <span
                          key={s.step_id}
                          className="px-1.5 py-0.5 rounded border border-border bg-card font-mono text-[10px] text-foreground"
                        >
                          {s.automl_node}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
};
