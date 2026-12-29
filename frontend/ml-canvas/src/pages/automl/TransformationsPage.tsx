import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GitBranch, Undo2, Plus, CheckCircle2 } from 'lucide-react';
import { DatasetService } from '../../core/api/datasets';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { PageHeader } from '../../components/automl/PageHeader';

interface TransformSpec {
  id: string;
  group: string;
  name: string;
  description: string;
  paramsHint: string;
}

const TRANSFORMS: TransformSpec[] = [
  { id: 'standard', group: 'Scaling', name: 'Standardization (Z-score)', description: 'Zero mean and unit variance scaling for numeric columns.', paramsHint: 'with_mean=true, with_std=true' },
  { id: 'minmax', group: 'Scaling', name: 'Min-Max Scaling', description: 'Rescales values into a target range (default [0, 1]).', paramsHint: 'feature_range=[0, 1]' },
  { id: 'robust', group: 'Scaling', name: 'Robust Scaling', description: 'Scales using median and IQR; resistant to extreme outliers.', paramsHint: 'quantile_range=[25, 75]' },
  { id: 'log', group: 'Numeric', name: 'Log Transformation', description: 'Reduces right skewness using log(1 + x) for non-negative values.', paramsHint: 'method=log1p' },
  { id: 'power', group: 'Numeric', name: 'Power Transformation', description: 'Yeo-Johnson / Box-Cox variance stabilization.', paramsHint: 'method=yeo-johnson' },
  { id: 'onehot', group: 'Encoding', name: 'One-Hot Encoding', description: 'Expands categorical values into binary indicator columns.', paramsHint: 'handle_unknown=ignore' },
  { id: 'ordinal', group: 'Encoding', name: 'Ordinal Encoding', description: 'Maps ordered categories to integer ranks.', paramsHint: 'order=auto' },
  { id: 'label', group: 'Encoding', name: 'Label Encoding', description: 'Encodes target/category labels as compact integer IDs.', paramsHint: 'fit_on=train' },
  { id: 'freq', group: 'Encoding', name: 'Frequency Encoding', description: 'Replaces categories with their observed frequency.', paramsHint: 'normalize=true' },
  { id: 'datetime', group: 'Date & Time', name: 'Date/Time Extraction', description: 'Extracts year, month, day, weekday, and elapsed features.', paramsHint: 'parts=year,month,weekday' },
  { id: 'binning', group: 'Discretization', name: 'Binning & Discretization', description: 'Groups continuous features into equal-width or quantile bins.', paramsHint: 'n_bins=5, strategy=quantile' },
  { id: 'sampling', group: 'Rows', name: 'Row Filtering & Sampling', description: 'Filters rows or draws stratified/random samples.', paramsHint: 'fraction=0.8' },
];

interface AppliedTransform {
  id: string;
  name: string;
  column: string;
  params: string;
}

/** Dedicated Transformations studio keeping original datasets intact. */
export const TransformationsPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const defaultTransform = TRANSFORMS[0]!;
  const [selectedId, setSelectedId] = useState<string>(defaultTransform.id);
  const [selectedColumn, setSelectedColumn] = useState('');
  const [params, setParams] = useState<string>(defaultTransform.paramsHint);
  const [history, setHistory] = useState<AppliedTransform[]>([]);

  const selected: TransformSpec = TRANSFORMS.find((t) => t.id === selectedId) ?? defaultTransform;

  useEffect(() => {
    DatasetService.getUsable().then((list) => {
      setDatasets(list);
      if (!activeDatasetId && list[0]) setActiveDataset(list[0].source_id || list[0].id);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!activeDatasetId) return;
    DatasetService.getProfile(activeDatasetId)
      .then((profile) => {
        const cols = profile.columns.map((c) => c.name);
        setColumns(cols);
        setSelectedColumn(cols[0] ?? '');
      })
      .catch(() => setColumns([]));
  }, [activeDatasetId]);

  const handleSelect = (t: TransformSpec) => {
    setSelectedId(t.id);
    setParams(t.paramsHint);
  };

  const applyTransform = () => {
    if (!selectedColumn) return;
    setHistory((prev) => [
      ...prev,
      { id: `tf-${Date.now()}`, name: selected.name, column: selectedColumn, params },
    ]);
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <PageHeader
        section="01 · Data Preparation"
        title="Transformations"
        description="Configure scaling, encoding, power transforms, binning, and date extraction. Original datasets are always preserved."
        actions={
          <>
            <select
              value={activeDatasetId ?? ''}
              onChange={(e) => setActiveDataset(e.target.value || null)}
              aria-label="Select dataset"
              className="h-9 pl-3 pr-9 rounded-md border border-border bg-card text-sm min-w-[180px] max-w-[260px]"
            >
              <option value="">Select dataset…</option>
              {datasets.map((d) => {
                const id = d.source_id || d.id;
                return <option key={id} value={id}>{d.name}</option>;
              })}
            </select>
            <button
              type="button"
              onClick={() => navigate('/pipeline')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
            >
              <GitBranch size={15} /> Open Pipeline Builder
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 rounded-lg border border-border bg-card divide-y divide-border overflow-hidden">
          {TRANSFORMS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSelect(t)}
              className={`w-full text-left px-4 py-3 transition-colors ${
                t.id === selectedId ? 'bg-accent/60' : 'hover:bg-muted/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">{t.name}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground px-1.5 py-0.5 rounded bg-muted">
                  {t.group}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <section className="rounded-lg border border-border bg-card p-5 space-y-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{selected.group}</p>
              <h2 className="text-base font-semibold text-foreground mt-0.5">{selected.name}</h2>
              <p className="text-xs text-muted-foreground mt-1">{selected.description}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="tf-col" className="block text-xs font-medium text-foreground mb-1">Target Column</label>
                <select
                  id="tf-col"
                  value={selectedColumn}
                  onChange={(e) => setSelectedColumn(e.target.value)}
                  className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-sm"
                >
                  {columns.length === 0 && <option value="">Select a dataset with columns</option>}
                  {columns.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="tf-params" className="block text-xs font-medium text-foreground mb-1">Parameters</label>
                <input
                  id="tf-params"
                  type="text"
                  value={params}
                  onChange={(e) => setParams(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-md border border-border bg-background text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-muted-foreground">
                Creates a new transformation step in your versioned recipe (source unchanged).
              </span>
              <button
                type="button"
                onClick={applyTransform}
                disabled={!selectedColumn}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50"
              >
                <Plus size={14} /> Add Step
              </button>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Transformation History ({history.length})
              </h3>
              <button
                type="button"
                onClick={() => setHistory((prev) => prev.slice(0, -1))}
                disabled={history.length === 0}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                <Undo2 size={13} /> Revert Last
              </button>
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-muted-foreground">No transformations staged yet.</p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {history.map((item, idx) => (
                  <li key={item.id} className="py-2 flex items-center gap-2">
                    <CheckCircle2 size={14} className="text-emerald-700 shrink-0" />
                    <span className="font-mono text-muted-foreground">v{idx + 1}</span>
                    <span className="font-medium text-foreground">{item.name}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-mono text-primary">{item.column}</span>
                    <span className="ml-auto font-mono text-[11px] text-muted-foreground">{item.params}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
