import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Lightbulb } from 'lucide-react';
import { DatasetService, DatasetProfile } from '../../core/api/datasets';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { PageHeader } from '../../components/automl/PageHeader';

interface ModelCandidate {
  name: string;
  family: string;
  complexity: 'Low' | 'Medium' | 'High';
  interpretability: 'High' | 'Medium' | 'Low';
  validation: string;
  rationale: string;
}

/** Evidence-based model shortlist driven by real dataset profile metrics (no invented scores). */
export const ModelRecommendationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [target, setTarget] = useState('');
  const [taskOverride, setTaskOverride] = useState<'auto' | 'classification' | 'regression'>('auto');

  useEffect(() => {
    DatasetService.getUsable().then((list) => {
      setDatasets(list);
      if (!activeDatasetId && list[0]) setActiveDataset(list[0].source_id || list[0].id);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!activeDatasetId) return;
    DatasetService.getProfile(activeDatasetId)
      .then((p) => {
        setProfile(p);
        const lastCol = p.columns[p.columns.length - 1]?.name ?? '';
        setTarget(lastCol);
      })
      .catch(() => setProfile(null));
  }, [activeDatasetId]);

  const targetCol = profile?.columns.find((c) => c.name === target);
  const detectedTask: 'classification' | 'regression' = useMemo(() => {
    if (taskOverride !== 'auto') return taskOverride;
    if (!targetCol) return 'classification';
    if (targetCol.numeric_summary && targetCol.distinct_count > 15) return 'regression';
    return 'classification';
  }, [targetCol, taskOverride]);

  const rows = profile?.metrics.row_count ?? 0;
  const cols = profile?.metrics.column_count ?? 0;
  const hasMissing = (profile?.metrics.missing_cells ?? 0) > 0;

  const candidates: ModelCandidate[] = useMemo(() => {
    if (detectedTask === 'classification') {
      return [
        {
          name: 'Logistic Regression',
          family: 'Linear baseline',
          complexity: 'Low',
          interpretability: 'High',
          validation: 'Stratified 5-fold CV',
          rationale: 'Strong, fast baseline with clear coefficients. Scale numeric features before fitting.',
        },
        {
          name: 'Random Forest Classifier',
          family: 'Bagged trees',
          complexity: 'Medium',
          interpretability: 'Medium',
          validation: 'Stratified 5-fold CV',
          rationale: `Handles mixed feature types and non-linear interactions across ${cols || 'tabular'} features without heavy scaling.`,
        },
        {
          name: rows > 5000 ? 'LightGBM / Gradient Boosting' : 'Gradient Boosting Classifier',
          family: 'Boosted trees',
          complexity: 'Medium',
          interpretability: 'Low',
          validation: 'Stratified 5-fold CV with early stopping',
          rationale: hasMissing
            ? 'Effective on tabular data and tolerant of missing values with strong predictive capacity.'
            : 'Top-performing tabular family when tuned conservatively to avoid overfitting.',
        },
      ];
    }
    return [
      {
        name: 'Ridge / Linear Regression',
        family: 'Linear baseline',
        complexity: 'Low',
        interpretability: 'High',
        validation: '5-fold CV',
        rationale: 'Fast, stable benchmark that reveals linear signal and checks feature scaling.',
      },
      {
        name: 'Random Forest Regressor',
        family: 'Bagged trees',
        complexity: 'Medium',
        interpretability: 'Medium',
        validation: '5-fold CV',
        rationale: 'Captures non-linear relationships and is resilient to moderate outliers.',
      },
      {
        name: 'Gradient Boosting Regressor',
        family: 'Boosted trees',
        complexity: 'Medium',
        interpretability: 'Low',
        validation: '5-fold CV with early stopping',
        rationale: 'Often strongest on structured tabular regression when regularized properly.',
      },
    ];
  }, [detectedTask, rows, cols, hasMissing]);

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto">
      <PageHeader
        section="02 · Model Training"
        title="Model Recommendations"
        description="A concise, reasoned shortlist based on your dataset size, feature composition, missing values, and task type."
        actions={
          <button
            type="button"
            onClick={() => navigate('/models/train')}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
          >
            Proceed to Training <ArrowRight size={15} />
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6 rounded-lg border border-border bg-card p-4">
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
          <label htmlFor="rec-target" className="block text-xs font-medium text-foreground mb-1">Target Column</label>
          <select
            id="rec-target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
          >
            {!profile && <option value="">No schema loaded</option>}
            {profile?.columns.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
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
            <option value="auto">Auto-detected ({detectedTask})</option>
            <option value="classification">Classification</option>
            <option value="regression">Regression</option>
          </select>
        </div>
      </div>

      {profile && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          {[
            { label: 'Rows', value: profile.metrics.row_count.toLocaleString() },
            { label: 'Columns', value: String(profile.metrics.column_count) },
            { label: 'Missing Cells', value: `${profile.metrics.missing_percentage}%` },
            { label: 'Task', value: detectedTask.charAt(0).toUpperCase() + detectedTask.slice(1) },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-border bg-card px-4 py-3">
              <div className="text-[11px] text-muted-foreground uppercase tracking-wide">{stat.label}</div>
              <div className="text-lg font-semibold font-mono text-foreground mt-0.5">{stat.value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-lg border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-muted/50 border-b border-border text-xs font-medium text-muted-foreground uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">Recommended Model</th>
              <th className="px-4 py-3">Complexity</th>
              <th className="px-4 py-3">Interpretability</th>
              <th className="px-4 py-3">Suggested Validation</th>
              <th className="px-4 py-3">Why Recommended</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {candidates.map((c) => (
              <tr key={c.name} className="hover:bg-muted/30">
                <td className="px-4 py-3">
                  <div className="font-medium text-foreground flex items-center gap-1.5">
                    <Lightbulb size={14} className="text-primary shrink-0" />
                    {c.name}
                  </div>
                  <div className="text-xs text-muted-foreground">{c.family}</div>
                </td>
                <td className="px-4 py-3 text-xs">{c.complexity}</td>
                <td className="px-4 py-3 text-xs">{c.interpretability}</td>
                <td className="px-4 py-3 text-xs font-mono text-muted-foreground">{c.validation}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground max-w-sm">{c.rationale}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">
        No accuracy scores are predicted before training. For automated preprocessing workflow recommendations and grounded explanations, open the AI Assistant button in the bottom-right corner.
      </p>
    </div>
  );
};
