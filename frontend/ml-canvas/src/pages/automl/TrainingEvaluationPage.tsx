import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitBranch, Activity, Lightbulb } from 'lucide-react';
import { DatasetService } from '../../core/api/datasets';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { PageHeader } from '../../components/automl/PageHeader';

/** Guided Training & Evaluation configuration routing execution through the real Pipeline Builder & Jobs backend. */
export const TrainingEvaluationPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [task, setTask] = useState<'classification' | 'regression'>('classification');
  const [splitRatio, setSplitRatio] = useState('80 / 20');
  const [cvFolds, setCvFolds] = useState(5);
  const [strategy, setStrategy] = useState('random');
  const [modelFamily, setModelFamily] = useState('Random Forest');

  useEffect(() => {
    DatasetService.getUsable().then((list) => {
      setDatasets(list);
      if (!activeDatasetId && list[0]) setActiveDataset(list[0].source_id || list[0].id);
    }).catch(() => undefined);
  }, []);

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto">
      <PageHeader
        section="02 · Model Training"
        title="Training & Evaluation"
        description="Configure leakage-safe splits, cross-validation, and model family before launching execution in the Pipeline Builder."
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

      <div className="rounded-lg border border-border bg-card p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="train-ds" className="block text-xs font-medium text-foreground mb-1">Dataset</label>
            <select
              id="train-ds"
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
            <label htmlFor="train-task" className="block text-xs font-medium text-foreground mb-1">Task Type</label>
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
            <label htmlFor="train-model" className="block text-xs font-medium text-foreground mb-1">Algorithm</label>
            <select
              id="train-model"
              value={modelFamily}
              onChange={(e) => setModelFamily(e.target.value)}
              className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
            >
              <option>Logistic / Linear Baseline</option>
              <option>Random Forest</option>
              <option>Gradient Boosting</option>
              <option>XGBoost / LightGBM</option>
            </select>
          </div>
          <div>
            <label htmlFor="train-split" className="block text-xs font-medium text-foreground mb-1">Train / Test Split</label>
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
            <label htmlFor="train-cv" className="block text-xs font-medium text-foreground mb-1">Cross-Validation Folds</label>
            <input
              id="train-cv"
              type="number"
              min={2}
              max={10}
              value={cvFolds}
              onChange={(e) => setCvFolds(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-md border border-border bg-background text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="train-strategy" className="block text-xs font-medium text-foreground mb-1">Hyperparameter Search</label>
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
            onClick={() => navigate('/pipeline')}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
          >
            <GitBranch size={15} /> Configure &amp; Run in Pipeline Builder
          </button>
        </div>
      </div>
    </div>
  );
};
