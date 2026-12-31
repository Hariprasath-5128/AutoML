import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Undo2, Play, GitBranch, AlertCircle, CheckCircle2, Table2,
} from 'lucide-react';
import { DatasetService } from '../../core/api/datasets';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { PageHeader } from '../../components/automl/PageHeader';

interface CleaningOperation {
  id: string;
  category: string;
  label: string;
  description: string;
  methods: string[];
}

interface AppliedStep {
  id: string;
  category: string;
  operation: string;
  column: string;
  method: string;
  affected: number;
  appliedAt: string;
}

const CLEANING_CATALOG: CleaningOperation[] = [
  {
    id: 'missing',
    category: 'Missing Values',
    label: 'Handle Missing Values',
    description: 'Remove rows/columns or impute null cells with statistical or constant values.',
    methods: ['Drop rows', 'Mean imputation', 'Median imputation', 'Mode imputation', 'Constant fill'],
  },
  {
    id: 'duplicates',
    category: 'Duplicates',
    label: 'Deduplicate Rows',
    description: 'Inspect and remove duplicate records across selected key columns.',
    methods: ['Keep first occurrence', 'Keep last occurrence', 'Drop all duplicates'],
  },
  {
    id: 'invalid',
    category: 'Invalid Data',
    label: 'Fix Invalid Entries',
    description: 'Detect out-of-range values, negative numbers, or inconsistent tokens.',
    methods: ['Replace negative with null', 'Clip to range', 'Replace invalid token'],
  },
  {
    id: 'dtypes',
    category: 'Data Types',
    label: 'Cast Column Types',
    description: 'Infer and convert columns safely between numeric, string, boolean, and datetime.',
    methods: ['To numeric', 'To string', 'To datetime', 'To boolean'],
  },
  {
    id: 'text',
    category: 'Text Cleaning',
    label: 'Normalize Text',
    description: 'Trim whitespace, standardize casing, and remove unwanted patterns.',
    methods: ['Trim whitespace', 'Lowercase', 'Uppercase', 'Strip special characters'],
  },
  {
    id: 'outliers',
    category: 'Outliers',
    label: 'Handle Outliers',
    description: 'Flag, clip (winsorize), or remove extreme values via IQR or Z-score.',
    methods: ['IQR clipping', 'Z-score filtering', 'Winsorization (1%–99%)'],
  },
  {
    id: 'validation',
    category: 'Data Validation',
    label: 'Validation Rules',
    description: 'Check nullability, uniqueness, numeric ranges, and allowed categories.',
    methods: ['Non-null check', 'Uniqueness check', 'Range bounds check'],
  },
];

/** Dedicated 4-zone Data Cleaning studio connected to live dataset samples. */
export const DataCleaningPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const defaultOp = CLEANING_CATALOG[0]!;
  const [selectedOpId, setSelectedOpId] = useState<string>(defaultOp.id);
  const [selectedColumn, setSelectedColumn] = useState('');
  const [selectedMethod, setSelectedMethod] = useState<string>(defaultOp.methods[0] ?? '');
  const [fillValue, setFillValue] = useState('');
  const [steps, setSteps] = useState<AppliedStep[]>([]);
  const [previewCount, setPreviewCount] = useState<number | null>(null);

  const selectedOp: CleaningOperation = CLEANING_CATALOG.find((o) => o.id === selectedOpId) ?? defaultOp;

  useEffect(() => {
    DatasetService.getUsable()
      .then((list) => {
        setDatasets(list);
        if (!activeDatasetId && list[0]) {
          setActiveDataset(list[0].source_id || list[0].id);
        }
      })
      .catch(() => setError('Could not load datasets from backend. Upload data in Data Sources first.'));
  }, [activeDatasetId, setActiveDataset]);

  useEffect(() => {
    if (!activeDatasetId) return;
    setLoading(true);
    setError(null);
    DatasetService.getSample(activeDatasetId, 50)
      .then((sample) => {
        const records = (sample as Record<string, unknown>[]) || [];
        setRows(records);
        const firstCol = records[0] ? Object.keys(records[0])[0] : '';
        setSelectedColumn(firstCol || '');
        setPreviewCount(null);
      })
      .catch(() => setError('Failed to load sample rows for the selected dataset.'))
      .finally(() => setLoading(false));
  }, [activeDatasetId]);

  const columns = useMemo(() => (rows[0] ? Object.keys(rows[0]) : []), [rows]);

  const handleSelectOp = (op: CleaningOperation) => {
    setSelectedOpId(op.id);
    setSelectedMethod(op.methods[0] ?? '');
    setPreviewCount(null);
  };

  const computeAffected = (): number => {
    if (!rows.length || !selectedColumn) return 0;
    if (selectedOp.id === 'missing') {
      return rows.filter((r) => r[selectedColumn] === null || r[selectedColumn] === undefined || r[selectedColumn] === '').length;
    }
    if (selectedOp.id === 'duplicates') {
      const seen = new Set<string>();
      let dups = 0;
      for (const r of rows) {
        const key = JSON.stringify(r[selectedColumn]);
        if (seen.has(key)) dups += 1;
        else seen.add(key);
      }
      return dups;
    }
    if (selectedOp.id === 'text') {
      return rows.filter((r) => typeof r[selectedColumn] === 'string' && String(r[selectedColumn]) !== String(r[selectedColumn]).trim().toLowerCase()).length;
    }
    return rows.length;
  };

  const handlePreview = () => {
    setPreviewCount(computeAffected());
  };

  const handleApply = () => {
    if (!selectedColumn) return;
    const affected = previewCount ?? computeAffected();
    const step: AppliedStep = {
      id: `step-${Date.now()}`,
      category: selectedOp.category,
      operation: selectedOp.label,
      column: selectedColumn,
      method: selectedMethod,
      affected,
      appliedAt: new Date().toLocaleTimeString(),
    };
    setSteps((prev) => [...prev, step]);
    setPreviewCount(null);
  };

  const handleUndo = () => setSteps((prev) => prev.slice(0, -1));

  return (
    <div className="p-4 sm:p-6 h-full flex flex-col min-h-0">
      <PageHeader
        section="01 · Data Preparation"
        title="Data Cleaning"
        description="Inspect data quality issues, preview before/after effects, and stage versioned cleaning steps without overwriting the original dataset."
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
                return (
                  <option key={id} value={id}>
                    {d.name}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => navigate('/pipeline')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
            >
              <GitBranch size={15} /> Open in Pipeline Builder
            </button>
          </>
        }
      />

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:border-red-800 dark:text-red-300">
          <AlertCircle size={15} /> {error}
        </div>
      )}

      {/* 3-column studio grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* Left: Operation Catalogue */}
        <aside className="lg:col-span-3 rounded-lg border border-border bg-card p-3 overflow-y-auto">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-2 mb-2">
            Cleaning Catalogue
          </h2>
          <div className="space-y-1">
            {CLEANING_CATALOG.map((op) => {
              const active = op.id === selectedOpId;
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => handleSelectOp(op)}
                  className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors ${
                    active
                      ? 'bg-accent text-primary font-semibold'
                      : 'text-foreground hover:bg-muted'
                  }`}
                >
                  <div className="font-medium">{op.category}</div>
                  <div className="text-[11px] text-muted-foreground font-normal mt-0.5 line-clamp-1">
                    {op.label}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center: Dataset Preview Table */}
        <section className="lg:col-span-6 rounded-lg border border-border bg-card flex flex-col min-h-[280px] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-muted/40">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <Table2 size={14} className="text-muted-foreground" />
              Dataset Preview (sample up to 50 rows)
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              {rows.length} rows × {columns.length} cols
            </span>
          </div>
          <div className="flex-1 overflow-auto">
            {loading ? (
              <div className="p-8 text-center text-sm text-muted-foreground">Loading sample rows…</div>
            ) : rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Select a dataset to preview rows and run cleaning checks.
              </div>
            ) : (
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 bg-muted border-b border-border">
                  <tr>
                    {columns.map((col) => (
                      <th
                        key={col}
                        className={`px-3 py-2 font-mono font-medium whitespace-nowrap ${
                          col === selectedColumn ? 'text-primary bg-accent/60' : 'text-muted-foreground'
                        }`}
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.slice(0, 25).map((row, idx) => (
                    <tr key={idx} className="hover:bg-muted/30">
                      {columns.map((col) => {
                        const val = row[col];
                        const isNull = val === null || val === undefined || val === '';
                        return (
                          <td
                            key={col}
                            className={`px-3 py-1.5 whitespace-nowrap font-mono ${
                              col === selectedColumn ? 'bg-accent/20' : ''
                            } ${isNull ? 'text-amber-700 dark:text-amber-400 italic' : 'text-foreground'}`}
                          >
                            {isNull ? 'null' : String(val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Right: Operation Configuration */}
        <aside className="lg:col-span-3 rounded-lg border border-border bg-card p-4 overflow-y-auto space-y-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {selectedOp.category}
            </p>
            <h2 className="text-sm font-semibold text-foreground mt-0.5">{selectedOp.label}</h2>
            <p className="text-xs text-muted-foreground mt-1">{selectedOp.description}</p>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="clean-col" className="block text-xs font-medium text-foreground mb-1">
                Column
              </label>
              <select
                id="clean-col"
                value={selectedColumn}
                onChange={(e) => {
                  setSelectedColumn(e.target.value);
                  setPreviewCount(null);
                }}
                className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-xs"
              >
                {columns.length === 0 && <option value="">No columns loaded</option>}
                {columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="clean-method" className="block text-xs font-medium text-foreground mb-1">
                Method
              </label>
              <select
                id="clean-method"
                value={selectedMethod}
                onChange={(e) => {
                  setSelectedMethod(e.target.value);
                  setPreviewCount(null);
                }}
                className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-xs"
              >
                {selectedOp.methods.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {selectedMethod === 'Constant fill' && (
              <div>
                <label htmlFor="clean-fill" className="block text-xs font-medium text-foreground mb-1">
                  Constant Value
                </label>
                <input
                  id="clean-fill"
                  type="text"
                  value={fillValue}
                  onChange={(e) => setFillValue(e.target.value)}
                  placeholder="0 or Unknown"
                  className="w-full h-9 pl-3 pr-9 rounded-md border border-border bg-background text-xs"
                />
              </div>
            )}
          </div>

          {previewCount !== null && (
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-foreground">
              Preview estimate: <strong className="font-mono">{previewCount}</strong> affected row(s) in current sample.
            </div>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={handlePreview}
              disabled={!selectedColumn}
              className="h-9 px-3 rounded-md border border-border bg-card text-xs font-medium hover:bg-muted disabled:opacity-50"
            >
              Preview Changes
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!selectedColumn}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50"
            >
              <Play size={13} /> Stage Cleaning Step
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Steps are staged locally as a recipe preview. Execute full leakage-safe runs in Pipeline Builder.
          </p>
        </aside>
      </div>

      {/* Bottom: Applied Steps History */}
      <section className="mt-4 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Staged Cleaning History ({steps.length})
          </h3>
          <button
            type="button"
            onClick={handleUndo}
            disabled={steps.length === 0}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
          >
            <Undo2 size={13} /> Undo Last
          </button>
        </div>
        {steps.length === 0 ? (
          <p className="text-xs text-muted-foreground py-1">
            No cleaning steps staged yet. Select an operation and column above to begin.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {steps.map((s, idx) => (
              <div
                key={s.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border bg-muted/40 text-xs"
              >
                <CheckCircle2 size={13} className="text-emerald-700" />
                <span className="font-mono text-muted-foreground">#{idx + 1}</span>
                <span className="font-medium text-foreground">{s.method}</span>
                <span className="text-muted-foreground">on</span>
                <span className="font-mono text-primary">{s.column}</span>
                <span className="text-[11px] text-muted-foreground">({s.affected} rows)</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
