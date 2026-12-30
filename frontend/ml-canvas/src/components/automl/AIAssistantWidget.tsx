import React, { useEffect, useState } from 'react';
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
import { DatasetService } from '../../core/api/datasets';
import {
  RecommendationResponse,
  RecommendationService,
  RecommendationStatus,
} from '../../core/api/recommendations';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';

/** Floating bottom-right AI Assistant triggering the two-model Gower KNN + Validator + Qwen3.5-4B recommender. */
export const AIAssistantWidget: React.FC = () => {
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();
  const [open, setOpen] = useState(false);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [status, setStatus] = useState<RecommendationStatus | null>(null);
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
  }, [open]);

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

  const runAnalysis = async () => {
    if (!activeDatasetId) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await RecommendationService.recommend({
        dataset_id: activeDatasetId,
        target_column: target || undefined,
        k: 5,
        top_n_workflows: 5,
        use_llm: true,
      });
      setResult(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run assistant.');
      setResult(null);
    } finally {
      setLoading(false);
    }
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
                {status ? `${status.knowledge_base_size} KB datasets · PyMFE: ${status.pymfe_available ? 'on' : 'custom'}` : 'Ready'}
              </span>
              <span className="font-mono">
                {status?.qwen_endpoint_configured ? 'Qwen live' : 'Fallback'}
              </span>
            </div>

            <div className="space-y-2.5">
              <div>
                <label htmlFor="ai-ds" className="block font-medium text-foreground mb-1">Dataset</label>
                <select
                  id="ai-ds"
                  value={activeDatasetId ?? ''}
                  onChange={(e) => setActiveDataset(e.target.value || null)}
                  className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-xs"
                >
                  <option value="">Select dataset…</option>
                  {datasets.map((d) => {
                    const id = d.source_id || d.id;
                    return <option key={id} value={id}>{d.name}</option>;
                  })}
                </select>
              </div>
              <div>
                <label htmlFor="ai-target" className="block font-medium text-foreground mb-1">Target Column (Optional)</label>
                <select
                  id="ai-target"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-xs"
                >
                  <option value="">None</option>
                  {columns.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <button
                type="button"
                onClick={runAnalysis}
                disabled={!activeDatasetId || loading}
                className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-md bg-primary text-primary-foreground font-medium hover:bg-primary/90 disabled:opacity-50"
              >
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                Recommend Preprocessing Workflows
              </button>
            </div>

            {error && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-700 dark:bg-red-950/30 dark:border-red-800 dark:text-red-300">
                {error}
              </div>
            )}

            {result && (
              <div className="space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Top {result.workflows.length} Validated Workflows ({result.explanation_source})
                </div>
                {result.workflows.map((wf) => (
                  <div key={wf.workflow_id} className="rounded-lg border border-border bg-background p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-foreground">
                          #{wf.rank} {wf.workflow_name}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Score {(wf.weighted_score * 100).toFixed(1)}% · CV {wf.avg_cv_score.toFixed(3)} ({wf.primary_metric})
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
