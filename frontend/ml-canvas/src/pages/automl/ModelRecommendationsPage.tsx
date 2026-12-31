import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Code2,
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
import { DatasetSummaryVisuals } from '../../components/automl/DatasetSummaryVisuals';
import { PythonCodeBlock } from '../../components/automl/PythonCodeBlock';
import { generateTrainingCode } from '../../components/automl/trainingCode';
import { TypewriterText } from '@/components/ui/typewriter-text';

/** Dynamic, dataset-driven model recommendations powered by real metadata + Gower KNN + Groq AI. */
export const ModelRecommendationsPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setActiveDataset } = useWorkspaceStore();

  const routeState = (location.state ?? null) as
    | { datasetId?: string; targetColumn?: string }
    | null;
  const initialDatasetId = routeState?.datasetId ?? '';
  const initialTargetColumn = routeState?.targetColumn ?? '';

  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(initialDatasetId);
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [target, setTarget] = useState(initialTargetColumn);
  const preferredTargetRef = React.useRef<string>(initialTargetColumn);
  const [taskOverride, setTaskOverride] = useState<'auto' | 'classification' | 'regression'>('auto');
  const [recData, setRecData] = useState<ModelRecommendationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedModel, setExpandedModel] = useState<string | null>(null);
  const lastAutoKeyRef = React.useRef<string>('');
  const [schemaReadyForId, setSchemaReadyForId] = useState<string>('');

  useEffect(() => {
    DatasetService.getUsable()
      .then((list) => setDatasets(list))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (routeState?.datasetId) {
      preferredTargetRef.current = routeState.targetColumn ?? '';
      setSelectedDatasetId(routeState.datasetId);
      setActiveDataset(routeState.datasetId);
      if (routeState.targetColumn) {
        setTarget(routeState.targetColumn);
      }
    }
  }, [routeState?.datasetId, routeState?.targetColumn, setActiveDataset]);

  useEffect(() => {
    if (!selectedDatasetId) {
      setProfile(null);
      setTarget('');
      setRecData(null);
      setExpandedModel(null);
      setSchemaReadyForId('');
      lastAutoKeyRef.current = '';
      return;
    }
    let cancelled = false;
    const matched = datasets.find((d) => (d.source_id || d.id) === selectedDatasetId);
    const profileKey = matched?.id || selectedDatasetId;
    DatasetService.getProfile(profileKey)
      .then((p) => {
        if (cancelled) return;
        setProfile(p);
        const preferred = preferredTargetRef.current;
        preferredTargetRef.current = '';
        if (preferred && p.columns.some((c) => c.name === preferred)) {
          setTarget(preferred);
        } else {
          const lastCol = p.columns[p.columns.length - 1]?.name ?? '';
          setTarget(lastCol);
        }
        setSchemaReadyForId(selectedDatasetId);
      })
      .catch(() => {
        if (cancelled) return;
        setProfile(null);
        setTarget('');
        setSchemaReadyForId(selectedDatasetId);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedDatasetId, datasets]);

  const fetchRecommendations = useCallback(async () => {
    if (!selectedDatasetId) return;
    setLoading(true);
    setError(null);
    setExpandedModel(null);
    try {
      const resp = await RecommendationService.recommendModels({
        dataset_id: selectedDatasetId,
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
  }, [selectedDatasetId, target, taskOverride]);

  useEffect(() => {
    // Wait until schema/target settles before calling Groq so we send 1 request instead of 2.
    if (!selectedDatasetId || schemaReadyForId !== selectedDatasetId) return;
    const key = `${selectedDatasetId}:${target}:${taskOverride}`;
    if (lastAutoKeyRef.current === key) return;
    lastAutoKeyRef.current = key;
    void fetchRecommendations();
  }, [selectedDatasetId, schemaReadyForId, target, taskOverride, fetchRecommendations]);

  const summary = recData?.dataset_summary;
  const detectedTask: 'classification' | 'regression' =
    summary?.task_type === 'regression' || taskOverride === 'regression'
      ? 'regression'
      : 'classification';
  const activeDataset = datasets.find((d) => (d.source_id || d.id) === selectedDatasetId);
  const imbalanced = Boolean(
    summary?.class_imbalance_ratio && summary.class_imbalance_ratio >= 2.0,
  );

  const handleTrainWithModel = (candidate: ModelCandidate) => {
    setActiveDataset(selectedDatasetId || null);
    navigate('/models/train', {
      state: {
        datasetId: selectedDatasetId,
        datasetName: summary?.name ?? activeDataset?.name ?? selectedDatasetId,
        targetColumn: target || summary?.target_column || '',
        taskType: detectedTask,
        modelName: candidate.name,
        imbalanced,
      },
    });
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
              disabled={!selectedDatasetId || loading}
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
            value={selectedDatasetId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedDatasetId(id);
              setError(null);
              if (id) setActiveDataset(id);
            }}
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
        <DatasetSummaryVisuals
          summary={summary}
          meta={recData?.meta_features}
          profile={profile}
          candidates={recData?.candidates}
          taskType={detectedTask}
        />
      )}

      {recData && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-4 py-2.5 text-xs">
          <p className="text-foreground">
            <TypewriterText key={recData.summary} speed={12}>
              {recData.summary}
            </TypewriterText>
          </p>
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
        {!selectedDatasetId ? (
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
                  datasetId: selectedDatasetId,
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
                          <PythonCodeBlock
                            code={code}
                            filename={`train_${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.py`}
                            maxHeightClass="max-h-96"
                          />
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
