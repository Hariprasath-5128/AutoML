import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GitMerge,
  Loader2,
  MessageSquareText,
  Play,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { DatasetService } from '../../core/api/datasets';
import {
  RecommendationResponse,
  RecommendationService,
  RecommendationStatus,
  WorkflowCandidate,
} from '../../core/api/recommendations';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { PageHeader } from '../../components/automl/PageHeader';

/** Two-model AutoML preprocessing workflow recommender (Weighted KNN Gower + Deterministic Validator + Qwen3.5-4B). */
export const ModelRecommendationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [taskOverride, setTaskOverride] = useState<'auto' | 'classification' | 'regression'>('auto');
  const [status, setStatus] = useState<RecommendationStatus | null>(null);
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [expandedWorkflow, setExpandedWorkflow] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    DatasetService.getUsable()
      .then((list) => {
        setDatasets(list);
        if (!activeDatasetId && list[0]) setActiveDataset(list[0].source_id || list[0].id);
      })
      .catch(() => undefined);

    RecommendationService.getStatus()
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  useEffect(() => {
    if (!activeDatasetId) return;
    DatasetService.getProfile(activeDatasetId)
      .then((profile) => {
        const cols = profile.columns.map((c) => c.name);
        setColumns(cols);
        setTarget(cols[cols.length - 1] ?? '');
      })
      .catch(() => setColumns([]));
  }, [activeDatasetId]);

  const runRecommend = async () => {
    if (!activeDatasetId) return;
    setLoading(true);
    setError(null);
    try {
      const resp = await RecommendationService.recommend({
        dataset_id: activeDatasetId,
        target_column: target || undefined,
        task_type: taskOverride === 'auto' ? undefined : taskOverride,
        k: 5,
        top_n_workflows: 5,
        use_llm: true,
      });
      setResult(resp);
      setExpandedWorkflow(resp.workflows[0]?.workflow_id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recommendation request failed.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  const statusBadge = (w: WorkflowCandidate) => {
    if (w.validation.status === 'passed') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-medium dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300">
          <CheckCircle2 size={12} /> Valid · Leakage-safe
        </span>
      );
    }
    if (w.validation.status === 'warnings') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-700 text-[11px] font-medium dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-300">
          <AlertTriangle size={12} /> {w.validation.warnings_count} warning(s)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-200 bg-red-50 text-red-700 text-[11px] font-medium dark:bg-red-950/40 dark:border-red-800 dark:text-red-300">
        <XCircle size={12} /> {w.validation.errors_count} error(s)
      </span>
    );
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        section="02 · Model Training"
        title="Workflow & Model Recommendations"
        description="Analyze a dataset to retrieve, validate, and explain top preprocessing workflows."
        actions={
          <button
            type="button"
            onClick={() => navigate('/pipeline')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-border bg-card text-xs font-medium hover:bg-muted"
          >
            Open Pipeline Builder <ArrowRight size={14} />
          </button>
        }
      />

      {/* Canvas-style connected pipeline flow */}
      <section
        aria-label="Recommendation pipeline flow"
        className="rounded-lg border border-border bg-[#f9fafb] dark:bg-slate-900/50 p-4 sm:p-5 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px]"
      >
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-center gap-3 lg:gap-0">
          {/* Node 1: Weighted KNN */}
          <div className="relative flex-1 max-w-sm lg:max-w-none rounded-lg border-2 border-border bg-card shadow-sm overflow-hidden">
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-border bg-muted/40">
              <span className="p-1.5 rounded bg-primary/10 text-primary shrink-0">
                <GitMerge size={15} />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-foreground truncate">Weighted KNN</div>
                <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Step 01 · Gower Distance
                </div>
              </div>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-mono text-muted-foreground truncate">
                {status ? `${status.knowledge_base_size} KB datasets` : 'Connecting…'}
              </span>
              <span className="px-1.5 py-0.5 rounded border border-border bg-background font-mono text-[10px] text-foreground shrink-0">
                {status?.pymfe_available ? 'PyMFE' : 'Custom'}
              </span>
            </div>
          </div>

          {/* Connector 1 -> 2 */}
          <div className="flex lg:flex-row flex-col items-center justify-center lg:w-12 shrink-0 text-slate-400 dark:text-slate-500">
            <span className="hidden lg:block w-2 h-2 rounded-full bg-primary/70 -mr-1 z-10" />
            <span className="hidden lg:block flex-1 h-0.5 bg-slate-300 dark:bg-slate-600" />
            <ArrowRight size={14} className="hidden lg:block -ml-1.5 text-slate-400" />
            <span className="lg:hidden h-4 w-0.5 bg-slate-300 dark:bg-slate-600" />
          </div>

          {/* Node 2: Rule Validator */}
          <div className="relative flex-1 max-w-sm lg:max-w-none rounded-lg border-2 border-border bg-card shadow-sm overflow-hidden">
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-border bg-muted/40">
              <span className="p-1.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 shrink-0">
                <ShieldCheck size={15} />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-foreground truncate">Rule Validator</div>
                <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Step 02 · Safety Gate
                </div>
              </div>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-muted-foreground truncate">Ordering &amp; leakage</span>
              <span className="px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300 font-mono text-[10px] shrink-0">
                Deterministic
              </span>
            </div>
          </div>

          {/* Connector 2 -> 3 */}
          <div className="flex lg:flex-row flex-col items-center justify-center lg:w-12 shrink-0 text-slate-400 dark:text-slate-500">
            <span className="hidden lg:block w-2 h-2 rounded-full bg-primary/70 -mr-1 z-10" />
            <span className="hidden lg:block flex-1 h-0.5 bg-slate-300 dark:bg-slate-600" />
            <ArrowRight size={14} className="hidden lg:block -ml-1.5 text-slate-400" />
            <span className="lg:hidden h-4 w-0.5 bg-slate-300 dark:bg-slate-600" />
          </div>

          {/* Node 3: Qwen3.5-4B */}
          <div className="relative flex-1 max-w-sm lg:max-w-none rounded-lg border-2 border-border bg-card shadow-sm overflow-hidden">
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-border bg-muted/40">
              <span className="p-1.5 rounded bg-sky-500/10 text-primary dark:text-sky-400 shrink-0">
                <MessageSquareText size={15} />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-foreground truncate">Qwen3.5-4B</div>
                <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Step 03 · Reasoning
                </div>
              </div>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-muted-foreground truncate">Grounded explanations</span>
              <span className="px-1.5 py-0.5 rounded border border-border bg-background font-mono text-[10px] text-foreground shrink-0">
                {status?.qwen_endpoint_configured ? 'Live' : 'Fallback'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Dataset Selector Form */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end rounded-lg border border-border bg-card p-4">
        <div>
          <label htmlFor="rec-ds" className="block text-xs font-medium text-foreground mb-1">Dataset</label>
          <select
            id="rec-ds"
            value={activeDatasetId ?? ''}
            onChange={(e) => setActiveDataset(e.target.value || null)}
            className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
          >
            <option value="">Select dataset…</option>
            {datasets.map((d) => {
              const id = d.source_id || d.id;
              return <option key={id} value={id}>{d.name}</option>;
            })}
          </select>
        </div>
        <div>
          <label htmlFor="rec-target" className="block text-xs font-medium text-foreground mb-1">Target Column (Optional)</label>
          <select
            id="rec-target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
          >
            <option value="">None</option>
            {columns.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="rec-task" className="block text-xs font-medium text-foreground mb-1">Task Type</label>
          <select
            id="rec-task"
            value={taskOverride}
            onChange={(e) => setTaskOverride(e.target.value as 'auto' | 'classification' | 'regression')}
            className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
          >
            <option value="auto">Auto-detect</option>
            <option value="classification">Classification</option>
            <option value="regression">Regression</option>
          </select>
        </div>
        <button
          type="button"
          onClick={runRecommend}
          disabled={!activeDatasetId || loading}
          className="h-9 inline-flex items-center justify-center gap-2 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
          Run Recommendations
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:bg-red-950/30 dark:border-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      {result && (
        <>
          {/* Extracted Metadata */}
          <section className="rounded-lg border border-border bg-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Extracted Meta-Features
              </h2>
              <span className="text-[11px] font-mono text-muted-foreground">
                Sources: {result.meta_features.extractor_sources.join(' + ')}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {[
                { label: 'Rows', value: result.meta_features.n_rows.toLocaleString() },
                { label: 'Features', value: String(result.meta_features.n_features) },
                { label: 'Missing', value: `${(result.meta_features.missing_ratio * 100).toFixed(1)}%` },
                { label: 'Outliers', value: `${(result.meta_features.outlier_ratio * 100).toFixed(1)}%` },
                { label: 'Mean |Skew|', value: result.meta_features.mean_abs_skewness.toFixed(2) },
                { label: 'Task', value: result.meta_features.task_type },
              ].map((m) => (
                <div key={m.label} className="rounded border border-border bg-background px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{m.label}</div>
                  <div className="text-sm font-semibold font-mono text-foreground mt-0.5">{m.value}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Top 5 Ranked Workflows */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">
                Top {result.workflows.length} Ranked Preprocessing Workflows
              </h2>
              <span className="text-[11px] text-muted-foreground">
                Explanation source:{' '}
                <strong className="font-mono text-foreground">{result.explanation_source}</strong>
              </span>
            </div>

            {result.workflows.map((wf) => {
              const isOpen = expandedWorkflow === wf.workflow_id;
              return (
                <article key={wf.workflow_id} className="rounded-lg border border-border bg-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedWorkflow(isOpen ? null : wf.workflow_id)}
                    className="w-full px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-muted/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-accent text-primary text-xs font-bold flex items-center justify-center shrink-0">
                        {wf.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-foreground truncate">
                          {wf.workflow_name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Model family: {wf.model_family} · Score: <span className="font-mono">{(wf.weighted_score * 100).toFixed(1)}%</span> · Historical CV ({wf.primary_metric}): <span className="font-mono">{wf.avg_cv_score.toFixed(3)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {statusBadge(wf)}
                      {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-border p-4 space-y-4 bg-background/50">
                      {wf.explanation && (
                        <div className="rounded-md border border-border bg-card p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold uppercase tracking-wider text-muted-foreground">
                              Reasoning Summary ({wf.explanation.model_id})
                            </span>
                            <span className="font-mono text-muted-foreground">
                              {wf.explanation.llm_used ? 'Live LLM' : 'Deterministic fallback'}
                            </span>
                          </div>
                          <p className="text-xs text-foreground leading-relaxed">{wf.explanation.summary}</p>
                        </div>
                      )}

                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                          Ordered Workflow Steps ({wf.steps.length})
                        </h3>
                        <ol className="space-y-1.5">
                          {wf.steps.map((step, idx) => {
                            const exp = wf.explanation?.step_explanations.find((e) => e.step_id === step.step_id);
                            return (
                              <li key={step.step_id} className="rounded border border-border bg-card px-3 py-2 text-xs">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-muted-foreground">{idx + 1}.</span>
                                  <span className="font-medium text-foreground">{step.label}</span>
                                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                                    {step.automl_node}
                                  </span>
                                  {step.fit_on_train_only && (
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-accent text-primary">
                                      train-only
                                    </span>
                                  )}
                                </div>
                                {exp && (
                                  <p className="text-[11px] text-muted-foreground mt-1">{exp.why_recommended}</p>
                                )}
                              </li>
                            );
                          })}
                        </ol>
                      </div>

                      {wf.validation.checks.length > 0 && (
                        <div>
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                            Deterministic Validation Checks
                          </h3>
                          <ul className="space-y-1 text-xs">
                            {wf.validation.checks.map((chk, idx) => (
                              <li key={`${chk.rule_id}-${idx}`} className="flex items-start gap-2">
                                {chk.passed ? (
                                  <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                                ) : chk.severity === 'error' ? (
                                  <XCircle size={14} className="text-red-600 shrink-0 mt-0.5" />
                                ) : (
                                  <AlertTriangle size={14} className="text-amber-600 shrink-0 mt-0.5" />
                                )}
                                <span className="text-foreground">{chk.message}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>

          {/* Top 5 Similar Historical Datasets */}
          <section className="rounded-lg border border-border bg-card overflow-x-auto">
            <div className="px-4 py-3 border-b border-border bg-muted/40">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Top {result.neighbors.length} Similar Historical Datasets (Gower Distance)
              </h2>
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/30 border-b border-border text-muted-foreground uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-2.5">Historical Dataset</th>
                  <th className="px-4 py-2.5">Domain</th>
                  <th className="px-4 py-2.5">Similarity</th>
                  <th className="px-4 py-2.5">Distance</th>
                  <th className="px-4 py-2.5">CV Score</th>
                  <th className="px-4 py-2.5">Matching Features</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.neighbors.map((n) => (
                  <tr key={n.dataset_id} className="hover:bg-muted/30">
                    <td className="px-4 py-2.5 font-medium text-foreground">{n.name}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{n.domain}</td>
                    <td className="px-4 py-2.5 font-mono text-primary font-semibold">
                      {(n.similarity * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5 font-mono text-muted-foreground">{n.distance.toFixed(4)}</td>
                    <td className="px-4 py-2.5 font-mono text-foreground">
                      {n.cv_score.toFixed(2)} ({n.primary_metric})
                    </td>
                    <td className="px-4 py-2.5 font-mono text-muted-foreground">
                      {n.top_matching_features.join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
};
