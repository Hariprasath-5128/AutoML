import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Activity, Check, Code2, Copy, GitBranch, Lightbulb } from 'lucide-react';
import { DatasetService, DatasetProfile } from '../../core/api/datasets';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { PageHeader } from '../../components/automl/PageHeader';
import { generateTrainingCode } from '../../components/automl/trainingCode';

interface IncomingTrainState {
  datasetId?: string | null;
  datasetName?: string | null;
  targetColumn?: string;
  taskType?: 'classification' | 'regression';
  modelName?: string;
  imbalanced?: boolean;
}

const DEFAULT_MODELS = [
  'Logistic Regression',
  'Random Forest',
  'Gradient Boosting',
  'LightGBM / HistGradientBoosting',
  'Support Vector Machine (RBF)',
  'K-Nearest Neighbors (KNN)',
  'Ridge Regression',
];

/** Guided Training & Evaluation configuration with pre-filled model selection and copyable Python code. */
export const TrainingEvaluationPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const incoming = (location.state as IncomingTrainState | null) ?? null;
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [target, setTarget] = useState(incoming?.targetColumn ?? '');
  const [task, setTask] = useState<'classification' | 'regression'>(
    incoming?.taskType ?? 'classification',
  );
  const [splitRatio, setSplitRatio] = useState('80 / 20');
  const [cvFolds, setCvFolds] = useState(5);
  const [strategy, setStrategy] = useState('random');
  const [modelFamily, setModelFamily] = useState(incoming?.modelName ?? 'Random Forest');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (incoming?.datasetId) {
      setActiveDataset(incoming.datasetId);
    }
    if (incoming?.taskType) setTask(incoming.taskType);
    if (incoming?.modelName) setModelFamily(incoming.modelName);
    if (incoming?.targetColumn) setTarget(incoming.targetColumn);
  }, [incoming?.datasetId, incoming?.taskType, incoming?.modelName, incoming?.targetColumn, setActiveDataset]);

  useEffect(() => {
    DatasetService.getUsable()
      .then((list) => {
        setDatasets(list);
        if (!activeDatasetId && !incoming?.datasetId && list[0]) {
          setActiveDataset(list[0].source_id || list[0].id);
        }
      })
      .catch(() => undefined);
  }, [activeDatasetId, incoming?.datasetId, setActiveDataset]);

  useEffect(() => {
    if (!activeDatasetId) {
      setProfile(null);
      return;
    }
    DatasetService.getProfile(activeDatasetId)
      .then((p) => {
        setProfile(p);
        setTarget((prev) => prev || p.columns[p.columns.length - 1]?.name || '');
      })
      .catch(() => setProfile(null));
  }, [activeDatasetId]);

  const modelOptions = useMemo(() => {
    if (DEFAULT_MODELS.includes(modelFamily)) return DEFAULT_MODELS;
    return [modelFamily, ...DEFAULT_MODELS];
  }, [modelFamily]);

  const activeDataset = datasets.find((d) => (d.source_id || d.id) === activeDatasetId);

  const trainingCode = useMemo(
    () =>
      generateTrainingCode({
        datasetName: incoming?.datasetName ?? activeDataset?.name,
        datasetId: activeDatasetId,
        targetColumn: target || undefined,
        taskType: task,
        modelName: modelFamily,
        splitRatio,
        cvFolds,
        searchStrategy: strategy,
        imbalanced: incoming?.imbalanced ?? false,
      }),
    [incoming?.datasetName, incoming?.imbalanced, activeDataset?.name, activeDatasetId, target, task, modelFamily, splitRatio, cvFolds, strategy],
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(trainingCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in insecure contexts
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <PageHeader
        section="02 · Model Training"
        title="Training & Evaluation"
        description="Configure leakage-safe splits, cross-validation, and model family — run in Pipeline Builder or copy the generated Python training code."
        actions={
          <button
            type="button"
            onClick={() => navigate('/models/recommendations')}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-border bg-card text-xs font-medium hover:bg-muted"
          >
            <Lightbulb size={14} /> View Recommendations
          </button>
        }
      />

      {incoming?.modelName && (
        <div className="rounded-lg border border-primary/30 bg-accent/60 px-4 py-2.5 text-xs text-foreground">
          Pre-filled from recommendations: <span className="font-semibold">{incoming.modelName}</span>
          {incoming.datasetName ? ` on ${incoming.datasetName}` : ''}
          {incoming.targetColumn ? ` (target: ${incoming.targetColumn})` : ''}.
        </div>
      )}

      <div className="rounded-lg border border-border bg-card p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="train-ds" className="block text-xs font-medium text-foreground mb-1">
              Dataset
            </label>
            <select
              id="train-ds"
              value={activeDatasetId ?? ''}
              onChange={(e) => {
                setActiveDataset(e.target.value || null);
                setTarget('');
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
            <label htmlFor="train-target" className="block text-xs font-medium text-foreground mb-1">
              Target Column
            </label>
            <select
              id="train-target"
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
            <label htmlFor="train-task" className="block text-xs font-medium text-foreground mb-1">
              Task Type
            </label>
            <select
              id="train-task"
              value={task}
              onChange={(e) => setTask(e.target.value as 'classification' | 'regression')}
              className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
            >
              <option value="classification">Classification</option>
              <option value="regression">Regression</option>
            </select>
          </div>
          <div>
            <label htmlFor="train-model" className="block text-xs font-medium text-foreground mb-1">
              Algorithm
            </label>
            <select
              id="train-model"
              value={modelFamily}
              onChange={(e) => setModelFamily(e.target.value)}
              className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
            >
              {modelOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="train-split" className="block text-xs font-medium text-foreground mb-1">
              Train / Test Split
            </label>
            <select
              id="train-split"
              value={splitRatio}
              onChange={(e) => setSplitRatio(e.target.value)}
              className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
            >
              <option>80 / 20</option>
              <option>70 / 30</option>
              <option>75 / 25</option>
            </select>
          </div>
          <div>
            <label htmlFor="train-cv" className="block text-xs font-medium text-foreground mb-1">
              Cross-Validation Folds
            </label>
            <input
              id="train-cv"
              type="number"
              min={2}
              max={10}
              value={cvFolds}
              onChange={(e) => setCvFolds(Math.min(10, Math.max(2, Number(e.target.value) || 5)))}
              className="w-full h-9 px-3 rounded-md border border-border bg-background text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="train-strategy" className="block text-xs font-medium text-foreground mb-1">
              Hyperparameter Search
            </label>
            <select
              id="train-strategy"
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
              className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
            >
              <option value="none">Default parameters</option>
              <option value="random">Random search</option>
              <option value="grid">Grid search</option>
            </select>
          </div>
        </div>

        <div className="rounded-md border border-border bg-muted/40 p-4 text-xs text-muted-foreground space-y-1">
          <div className="font-semibold text-foreground">
            Evaluation metrics ({task === 'classification' ? 'Classification' : 'Regression'})
          </div>
          <p>
            {task === 'classification'
              ? 'Accuracy, Precision, Recall, F1, ROC-AUC, confusion matrix, and ROC/PR curves.'
              : 'MAE, MSE, RMSE, R², and residual analysis.'}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => navigate('/jobs')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-border bg-card text-sm font-medium hover:bg-muted"
          >
            <Activity size={15} /> View Jobs
          </button>
          <button
            type="button"
            onClick={() =>
              navigate(activeDatasetId ? `/pipeline?source_id=${activeDatasetId}` : '/pipeline')
            }
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
          >
            <GitBranch size={15} /> Configure &amp; Run in Pipeline Builder
          </button>
        </div>
      </div>

      {/* Live copyable Python training script */}
      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/40">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Code2 size={14} className="text-primary" />
            <span>
              Generated Training Code —{' '}
              <span className="font-mono font-normal text-muted-foreground">
                train_{modelFamily.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.py
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-border bg-background text-xs font-medium text-foreground hover:bg-muted"
          >
            {copied ? (
              <>
                <Check size={13} className="text-emerald-600" /> Copied
              </>
            ) : (
              <>
                <Copy size={13} /> Copy code
              </>
            )}
          </button>
        </div>
        <pre className="p-4 text-xs leading-relaxed font-mono text-foreground bg-background overflow-x-auto max-h-[32rem]">
          <code>{trainingCode}</code>
        </pre>
      </div>
    </div>
  );
};
