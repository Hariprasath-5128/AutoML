import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Code2,
  Copy,
  Database,
  Lightbulb,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { DatasetService, DatasetProfile } from '../../core/api/datasets';
import {
  ModelCandidate,
  ModelRecommendationResponse,
  RecommendationService,
} from '../../core/api/recommendations';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { PageHeader } from '../../components/automl/PageHeader';
import { generateTrainingCode } from '../../components/automl/trainingCode';

/** Dynamic, dataset-driven model recommendations powered by real metadata + Gower KNN + Groq AI. */
export const ModelRecommendationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [target, setTarget] = useState('');
  const [taskOverride, setTaskOverride] = useState<'auto' | 'classification' | 'regression'>('auto');
  const [recData, setRecData] = useState<ModelRecommendationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedModel, setExpandedModel] = useState<string | null>(null);
  const [copiedModel, setCopiedModel] = useState<string | null>(null);

  useEffect(() => {
    DatasetService.getUsable()
      .then((list) => {
        setDatasets(list);
        if (!activeDatasetId && list[0]) {
          setActiveDataset(list[0].source_id || list[0].id);
        }
      })
      .catch(() => undefined);
  }, [activeDatasetId, setActiveDataset]);

  useEffect(() => {
    if (!activeDatasetId) {
      setProfile(null);
      setTarget('');
      setRecData(null);
      setExpandedModel(null);
      return;
    }
    DatasetService.getProfile(activeDatasetId)
      .then((p) => {
        setProfile(p);
        const lastCol = p.columns[p.columns.length - 1]?.name ?? '';
        setTarget(lastCol);
      })
      .catch(() => {
        setProfile(null);
        setTarget('');
      });
  }, [activeDatasetId]);

  const fetchRecommendations = useCallback(async () => {
    if (!activeDatasetId) return;
    setLoading(true);
    setError(null);
    setExpandedModel(null);
    try {
      const resp = await RecommendationService.recommendModels({
        dataset_id: activeDatasetId,
        target_column: target || undefined,
        task_type: taskOverride === 'auto' ? undefined : taskOverride,
      });
      setRecData(resp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load model recommendations.');
      setRecData(null);
    } finally {
      setLoading(false);
    }
  }, [activeDatasetId, target, taskOverride]);

  useEffect(() => {
    if (!activeDatasetId) return;
    void fetchRecommendations();
  }, [activeDatasetId, target, taskOverride, fetchRecommendations]);

  const summary = recData?.dataset_summary;
  const detectedTask: 'classification' | 'regression' =
    summary?.task_type === 'regression' || taskOverride === 'regression'
      ? 'regression'
      : 'classification';
  const activeDataset = datasets.find((d) => (d.source_id || d.id) === activeDatasetId);
  const imbalanced = Boolean(
    summary?.class_imbalance_ratio && summary.class_imbalance_ratio >= 2.0,
  );

  const handleTrainWithModel = (candidate: ModelCandidate) => {
    navigate('/models/train', {
      state: {
        datasetId: activeDatasetId,
        datasetName: summary?.name ?? activeDataset?.name ?? activeDatasetId,
        targetColumn: target || summary?.target_column || '',
        taskType: detectedTask,
        modelName: candidate.name,
        imbalanced,
      },
    });
  };

  const handleCopyCode = async (modelName: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedModel(modelName);
      window.setTimeout(() => {
        setCopiedModel((prev) => (prev === modelName ? null : prev));
      }, 1800);
    } catch {
      // Clipboard may be blocked in insecure contexts
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <PageHeader
        section="02 · Model Training"
        title="Model Recommendations"
        description="Dynamic shortlist tailored to the selected dataset's size, feature mix, missingness, outliers, skewness, and target distribution."
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchRecommendations()}
              disabled={!activeDatasetId || loading}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-border bg-card text-foreground text-sm font-medium hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => navigate('/models/train')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
            >
              Proceed to Training <ArrowRight size={15} />
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6 rounded-lg border border-border bg-card p-4">
        <div>
          <label htmlFor="rec-ds" className="block text-xs font-medium text-foreground mb-1">
            Dataset
          </label>
          <select
            id="rec-ds"
            value={activeDatasetId ?? ''}
            onChange={(e) => setActiveDataset(e.target.value || null)}
            className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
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
          <label htmlFor="rec-target" className="block text-xs font-medium text-foreground mb-1">
            Target Column
          </label>
          <select
            id="rec-target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
          >
            {!profile && <option value="">No schema loaded</option>}
            {profile?.columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="rec-task" className="block text-xs font-medium text-foreground mb-1">
            Task Type
          </label>
          <select
            id="rec-task"
            value={taskOverride}
            onChange={(e) =>
              setTaskOverride(e.target.value as 'auto' | 'classification' | 'regression')
            }
            className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
          >
            <option value="auto">Auto-detected ({detectedTask})</option>
            <option value="classification">Classification</option>
            <option value="regression">Regression</option>
          </select>
        </div>
      </div>

      {(summary || profile) && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
          {[
            {
              label: 'Rows',
              value: (summary?.rows ?? profile?.metrics.row_count ?? 0).toLocaleString(),
            },
            {
              label: 'Features',
              value: String(summary?.columns ?? profile?.metrics.column_count ?? 0),
            },
            {
              label: 'Missing',
              value: `${summary?.missing_pct ?? profile?.metrics.missing_percentage ?? 0}%`,
            },
            {
              label: 'Duplicates',
              value: String(summary?.duplicate_rows ?? '—'),
            },
            {
              label: 'Outlier Cols',
              value: String(summary?.outlier_cols ?? '—'),
            },
            {
              label: 'Task',
              value: detectedTask.charAt(0).toUpperCase() + detectedTask.slice(1),
            },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-border bg-card px-4 py-3">
              <div className="text-[11px] text-muted-foreground uppercase tracking-wide">
                {stat.label}
              </div>
              <div className="text-lg font-semibold font-mono text-foreground mt-0.5">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      )}

      {recData && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-4 py-2.5 text-xs">
          <p className="text-foreground">{recData.summary}</p>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground shrink-0">
            <Sparkles size={11} className="text-primary" />
            {recData.provider === 'groq' ? `Groq · ${recData.model_id}` : 'Metadata engine'}
          </span>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        {!activeDatasetId ? (
          <div className="p-12 text-center space-y-2">
            <Database size={26} className="mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium text-foreground">
              Select a dataset to get recommendations
            </p>
            <p className="text-xs text-muted-foreground">
              Model suggestions are computed dynamically from the selected dataset&apos;s metadata.
            </p>
          </div>
        ) : loading ? (
          <div className="p-12 text-center space-y-2">
            <Loader2 size={22} className="mx-auto animate-spin text-primary" />
            <p className="text-sm font-medium text-foreground">Analyzing dataset metadata…</p>
            <p className="text-xs text-muted-foreground">
              Evaluating rows, feature types, missingness, outliers, skewness, and target balance.
            </p>
          </div>
        ) : recData && recData.candidates.length > 0 ? (
          <table className="w-full text-sm text-left">
            <thead className="bg-muted/50 border-b border-border text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Recommended Model</th>
                <th className="px-4 py-3">Complexity</th>
                <th className="px-4 py-3">Interpretability</th>
                <th className="px-4 py-3">Suggested Validation</th>
                <th className="px-4 py-3">Why Recommended</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {recData.candidates.map((c) => {
                const isExpanded = expandedModel === c.name;
                const code = generateTrainingCode({
                  datasetName: summary?.name ?? activeDataset?.name,
                  datasetId: activeDatasetId,
                  targetColumn: target || summary?.target_column,
                  taskType: detectedTask,
                  modelName: c.name,
                  imbalanced,
                });

                return (
                  <React.Fragment key={c.name}>
                    <tr className="hover:bg-muted/30 align-top">
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-foreground flex items-center gap-1.5">
                          <Lightbulb size={14} className="text-primary shrink-0" />
                          <span>{c.name}</span>
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">{c.family}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">{c.complexity}</td>
                      <td className="px-4 py-3.5 text-xs">{c.interpretability}</td>
                      <td className="px-4 py-3.5 text-xs font-mono text-muted-foreground">
                        {c.validation}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-muted-foreground max-w-sm space-y-1">
                        <p className="text-foreground/90 leading-relaxed">{c.rationale}</p>
                        {c.preprocessing_hint && (
                          <p className="text-[11px] text-muted-foreground">
                            <span className="font-medium text-foreground">Prep:</span>{' '}
                            {c.preprocessing_hint}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex flex-col items-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTrainWithModel(c)}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 whitespace-nowrap"
                          >
                            <Play size={12} /> Train via this method
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedModel(isExpanded ? null : c.name)}
                            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border bg-card text-foreground text-[11px] font-medium hover:bg-muted whitespace-nowrap"
                          >
                            <Code2 size={12} /> {isExpanded ? 'Hide code' : 'Training code'}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-muted/20">
                        <td colSpan={6} className="px-4 py-3">
                          <div className="rounded-lg border border-border bg-background overflow-hidden">
                            <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/40">
                              <span className="text-[11px] font-mono text-muted-foreground">
                                train_{c.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.py
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopyCode(c.name, code)}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-border bg-card text-[11px] font-medium text-foreground hover:bg-muted"
                              >
                                {copiedModel === c.name ? (
                                  <>
                                    <Check size={12} className="text-emerald-600" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy size={12} /> Copy code
                                  </>
                                )}
                              </button>
                            </div>
                            <pre className="p-3.5 text-[11.5px] leading-relaxed font-mono text-foreground overflow-x-auto max-h-96">
                              <code>{code}</code>
                            </pre>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No model recommendations available yet. Click Refresh to retry.
          </div>
        )}
      </div>

      <p className="mt-3 text-[11px] text-muted-foreground">
        No accuracy scores are predicted before training. Recommendations update automatically when you switch datasets, target columns, or task type.
      </p>
    </div>
  );
};
