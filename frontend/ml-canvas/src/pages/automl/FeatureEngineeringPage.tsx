import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, GitBranch, Trash2, CheckCircle2, AlertCircle, Copy, Check } from 'lucide-react';
import { DatasetService } from '../../core/api/datasets';
import { Dataset } from '../../core/types/api';
import { useWorkspaceStore } from '../../core/store/useWorkspaceStore';
import { PageHeader } from '../../components/automl/PageHeader';

interface EngineeredFeature {
  id: string;
  name: string;
  category: string;
  expression: string;
  inferredType: string;
  description: string;
  sources: string[];
}

const CATEGORIES = [
  'Mathematical',
  'Statistical',
  'Date & Time',
  'Categorical',
  'Text',
  'Interaction',
  'Binning',
  'Feature Selection',
] as const;

const EXAMPLES: Record<string, string> = {
  Mathematical: 'col_a / (col_b + 1e-6)',
  Statistical: 'mean(col_a)',
  'Date & Time': 'year(created_at)',
  Categorical: 'freq(category)',
  Text: 'word_count(text_col)',
  Interaction: 'col_a * col_b',
  Binning: 'bin(age, [0, 18, 35, 60, 100])',
  'Feature Selection': 'mutual_info(target, top_k=10)',
};

/** Dedicated Feature Engineering studio with formula builder, validation, and lineage tracking. */
export const FeatureEngineeringPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeDatasetId, setActiveDataset } = useWorkspaceStore();

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [featureName, setFeatureName] = useState('');
  const [expression, setExpression] = useState<string>(EXAMPLES.Mathematical ?? '');
  const [description, setDescription] = useState('');
  const [features, setFeatures] = useState<EngineeredFeature[]>([]);
  const [copied, setCopied] = useState(false);

  const handleCopyExpression = async () => {
    if (!expression.trim()) return;
    try {
      await navigator.clipboard.writeText(expression);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Fallback for restricted clipboard contexts
      const el = document.createElement('textarea');
      el.value = expression;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  useEffect(() => {
    DatasetService.getUsable().then((list) => {
      setDatasets(list);
      if (!activeDatasetId && list[0]) setActiveDataset(list[0].source_id || list[0].id);
    }).catch(() => undefined);
  }, [activeDatasetId, setActiveDataset]);

  useEffect(() => {
    if (!activeDatasetId) return;
    DatasetService.getProfile(activeDatasetId)
      .then((profile) => setColumns(profile.columns.map((c) => c.name)))
      .catch(() => setColumns([]));
  }, [activeDatasetId]);

  const balancedParens = (expr: string) => {
    let depth = 0;
    for (const ch of expr) {
      if (ch === '(') depth += 1;
      if (ch === ')') depth -= 1;
      if (depth < 0) return false;
    }
    return depth === 0;
  };

  const validName = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(featureName.trim());
  const validExpr = expression.trim().length > 0 && balancedParens(expression);
  const detectedSources = columns.filter((col) => expression.includes(col));

  const inferType = () => {
    if (category === 'Date & Time' || category === 'Text') return 'int64';
    if (category === 'Binning') return 'category';
    return 'float64';
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validName || !validExpr) return;
    setFeatures((prev) => [
      {
        id: `feat-${Date.now()}`,
        name: featureName.trim(),
        category,
        expression: expression.trim(),
        inferredType: inferType(),
        description: description.trim(),
        sources: detectedSources,
      },
      ...prev,
    ]);
    setFeatureName('');
    setDescription('');
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      <PageHeader
        section="01 · Data Preparation"
        title="Feature Engineering"
        description="Build, validate, and track derived features with clear lineage. Supervised feature selection must run inside training partitions to avoid leakage."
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
              <GitBranch size={15} /> Open in Pipeline Builder
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Categories */}
        <aside className="lg:col-span-3 rounded-lg border border-border bg-card p-3 space-y-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-2 mb-2">
            Feature Categories
          </h2>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setExpression(EXAMPLES[cat] ?? '');
              }}
              className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors ${
                category === cat ? 'bg-accent text-primary font-semibold' : 'text-foreground hover:bg-muted'
              }`}
            >
              {cat}
            </button>
          ))}
        </aside>

        {/* Right: Formula Builder & Lineage */}
        <div className="lg:col-span-9 space-y-4">
          <form onSubmit={handleAdd} className="rounded-lg border border-border bg-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">{category} Feature Builder</h2>
              <span className="text-[11px] font-mono text-muted-foreground">
                Inferred dtype: {inferType()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="feat-name" className="block text-xs font-medium text-foreground mb-1">
                  Output Column Name
                </label>
                <input
                  id="feat-name"
                  type="text"
                  value={featureName}
                  onChange={(e) => setFeatureName(e.target.value)}
                  placeholder="e.g. price_per_sqft"
                  className="w-full h-9 px-3 rounded-md border border-border bg-background text-xs font-mono"
                />
                {featureName && !validName && (
                  <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                    <AlertCircle size={12} /> Use letters, numbers, and underscores only.
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="feat-desc" className="block text-xs font-medium text-foreground mb-1">
                  Description (optional)
                </label>
                <input
                  id="feat-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What does this feature capture?"
                  className="w-full h-9 px-3 rounded-md border border-border bg-background text-xs"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="feat-expr" className="block text-xs font-medium text-foreground">
                  Formula / Expression
                </label>
                <button
                  type="button"
                  onClick={handleCopyExpression}
                  disabled={!expression.trim()}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded border border-border bg-background text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 transition-colors"
                  aria-label="Copy formula expression"
                >
                  {copied ? (
                    <>
                      <Check size={12} className="text-emerald-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy size={12} /> Copy
                    </>
                  )}
                </button>
              </div>
              <textarea
                id="feat-expr"
                rows={2}
                spellCheck={false}
                value={expression}
                onChange={(e) => setExpression(e.target.value)}
                className="w-full p-2.5 rounded-md border border-border bg-background text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                {validExpr ? (
                  <span className="text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 size={12} /> Syntax OK
                  </span>
                ) : (
                  <span className="text-red-600 inline-flex items-center gap-1">
                    <AlertCircle size={12} /> Check expression / balanced parentheses
                  </span>
                )}
                {detectedSources.length > 0 && (
                  <span className="text-muted-foreground font-mono">
                    Source columns: {detectedSources.join(', ')}
                  </span>
                )}
              </div>
            </div>

            {columns.length > 0 && (
              <div>
                <p className="text-[11px] font-medium text-muted-foreground mb-1.5">Insert column:</p>
                <div className="flex flex-wrap gap-1.5">
                  {columns.slice(0, 18).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setExpression((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${col}`)}
                      className="px-2 py-0.5 rounded border border-border bg-muted/50 hover:bg-accent text-[11px] font-mono text-foreground"
                    >
                      {col}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!validName || !validExpr}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50"
              >
                <Plus size={14} /> Save Feature Spec
              </button>
            </div>
          </form>

          {/* Generated Feature History & Lineage */}
          <section className="rounded-lg border border-border bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-muted/40">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Engineered Feature Lineage ({features.length})
              </h3>
            </div>
            {features.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                No derived features added yet. Create your first feature spec above.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/30 border-b border-border text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2">Feature</th>
                    <th className="px-4 py-2">Category</th>
                    <th className="px-4 py-2">Expression</th>
                    <th className="px-4 py-2">Sources</th>
                    <th className="px-4 py-2 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {features.map((f) => (
                    <tr key={f.id} className="hover:bg-muted/30">
                      <td className="px-4 py-2 font-mono font-medium text-primary">{f.name}</td>
                      <td className="px-4 py-2 text-muted-foreground">{f.category}</td>
                      <td className="px-4 py-2 font-mono text-foreground">{f.expression}</td>
                      <td className="px-4 py-2 font-mono text-muted-foreground">
                        {f.sources.length ? f.sources.join(', ') : '—'}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setFeatures((prev) => prev.filter((item) => item.id !== f.id))}
                          className="p-1 text-muted-foreground hover:text-red-600"
                          aria-label={`Remove ${f.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
