import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Layers, ShieldAlert, Sparkles } from 'lucide-react';
import type {
  DatasetMetaFeatures,
  ModelCandidate,
  ModelRecommendationResponse,
} from '../../core/api/recommendations';
import type { DatasetProfile } from '../../core/api/datasets';
import { useChartTheme } from '../../core/hooks/useChartTheme';

interface DatasetSummaryVisualsProps {
  summary?: ModelRecommendationResponse['dataset_summary'] | undefined;
  meta?: DatasetMetaFeatures | undefined;
  profile?: DatasetProfile | null | undefined;
  candidates?: ModelCandidate[] | undefined;
  taskType: 'classification' | 'regression';
}

const SERIES_COLORS = ['#2563eb', '#10b981', '#7c3aed', '#f59e0b', '#e11d48'] as const;
const LEVEL_TO_NUM: Record<'Low' | 'Medium' | 'High', number> = { Low: 1, Medium: 2, High: 3 };
const NUM_TO_LEVEL: Record<number, string> = { 1: 'Low', 2: 'Medium', 3: 'High' };

function getSeriesColor(idx: number): string {
  return SERIES_COLORS[idx % SERIES_COLORS.length] ?? '#2563eb';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const DatasetSummaryVisuals: React.FC<DatasetSummaryVisualsProps> = ({
  summary,
  meta,
  profile,
  candidates = [],
  taskType,
}) => {
  const theme = useChartTheme();

  const rows = summary?.rows ?? meta?.n_rows ?? profile?.metrics.row_count ?? 0;
  const features = summary?.columns ?? meta?.n_features ?? profile?.metrics.column_count ?? 0;
  const missingPct = Number(
    (summary?.missing_pct ?? (meta ? meta.missing_ratio * 100 : profile?.metrics.missing_percentage ?? 0)).toFixed(1),
  );
  const duplicates = summary?.duplicate_rows ?? (meta ? Math.round(meta.duplicate_ratio * rows) : 0);
  const outlierCols = summary?.outlier_cols ?? 0;
  const dupPct = rows > 0 ? Number(clamp((duplicates / rows) * 100, 0, 100).toFixed(1)) : 0;
  const outlierColPct =
    features > 0 ? Number(clamp((outlierCols / features) * 100, 0, 100).toFixed(1)) : 0;
  const completenessPct = Number(clamp(100 - missingPct, 0, 100).toFixed(1));

  // Feature composition counts (exact from metadata when available, otherwise inferred from profile)
  const featureMix = (() => {
    if (meta) {
      return [
        { name: 'Numeric', count: meta.numeric_count, color: '#2563eb' },
        { name: 'Categor.', count: meta.categorical_count, color: '#7c3aed' },
        { name: 'Datetime', count: meta.datetime_count, color: '#0d9488' },
        { name: 'Text', count: meta.text_count, color: '#d97706' },
        { name: 'Boolean', count: meta.boolean_count, color: '#db2777' },
      ].filter((item) => item.count > 0);
    }
    if (summary) {
      return [
        { name: 'Numeric', count: summary.numeric_count ?? 0, color: '#2563eb' },
        { name: 'Categor.', count: summary.categorical_count ?? 0, color: '#7c3aed' },
        { name: 'Datetime', count: summary.datetime_count ?? 0, color: '#0d9488' },
      ].filter((item) => item.count > 0);
    }
    return features > 0 ? [{ name: 'Features', count: features, color: '#2563eb' }] : [];
  })();

  const issueBars = [
    {
      label: 'Missing',
      pct: missingPct,
      detail: `${missingPct}% cells`,
      color: missingPct > 15 ? '#ef4444' : missingPct > 0 ? '#f59e0b' : '#10b981',
    },
    {
      label: 'Duplicates',
      pct: dupPct,
      detail: `${duplicates.toLocaleString()} row${duplicates === 1 ? '' : 's'}`,
      color: dupPct > 5 ? '#ef4444' : duplicates > 0 ? '#f59e0b' : '#10b981',
    },
    {
      label: 'Outlier cols',
      pct: outlierColPct,
      detail: `${outlierCols} of ${features} col${features === 1 ? '' : 's'}`,
      color: outlierColPct > 40 ? '#ef4444' : outlierCols > 0 ? '#f59e0b' : '#10b981',
    },
  ];

  const hasIssues = missingPct > 0 || duplicates > 0 || outlierCols > 0;
  const taskLabel = taskType === 'regression' ? 'Regression' : 'Classification';
  const taskAccent = taskType === 'regression' ? '#7c3aed' : '#2563eb';

  // Scatter data for recommended models
  const slotCounts: Record<string, number> = {};
  const scatterData = candidates.map((c, idx) => {
    const cx = LEVEL_TO_NUM[c.complexity];
    const cy = LEVEL_TO_NUM[c.interpretability];
    const key = `${cx}-${cy}`;
    const slot = slotCounts[key] ?? 0;
    slotCounts[key] = slot + 1;
    return {
      idx: idx + 1,
      name: c.name,
      family: c.family,
      complexity: c.complexity,
      interpretability: c.interpretability,
      x: cx + (slot === 0 ? 0 : slot % 2 === 1 ? -0.14 : 0.14),
      y: cy + (slot < 2 ? 0 : 0.12),
      color: getSeriesColor(idx),
    };
  });

  const tooltipStyle: React.CSSProperties = {
    ...theme.tooltipContentStyle,
    fontSize: 12,
    padding: '8px 10px',
  };

  return (
    <div
      data-testid="dataset-summary-visuals"
      className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5"
    >
      {/* Card 1: Dataset Scale, Task & Feature Mix */}
      <section className="rounded-lg border border-border bg-card p-4 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Layers size={14} className="text-primary" aria-hidden="true" />
              <span>Dataset Profile</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
              {rows.toLocaleString()} rows · {features} features
            </p>
          </div>
          <span
            style={{ color: taskAccent, backgroundColor: `${taskAccent}18` }}
            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0"
          >
            {taskLabel}
            {summary?.n_classes ? ` · ${summary.n_classes} cls` : ''}
          </span>
        </div>

        <div className="w-full flex-1 min-h-[168px]" style={{ height: 168 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={featureMix} margin={{ top: 8, right: 8, left: -20, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={theme.gridColor} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: theme.axisColor }}
                axisLine={{ stroke: theme.gridColor }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: theme.axisColor }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: theme.gridColor }}
                contentStyle={tooltipStyle}
                itemStyle={theme.tooltipItemStyle}
                labelStyle={theme.tooltipLabelStyle}
                formatter={(value) => [`${value} col${Number(value) === 1 ? '' : 's'}`, 'Count']}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={44} animationDuration={350}>
                {featureMix.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Card 2: Data Health & Issue Rates */}
      <section className="rounded-lg border border-border bg-card p-4 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              {hasIssues ? (
                <ShieldAlert size={14} className="text-amber-500" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={14} className="text-emerald-500" aria-hidden="true" />
              )}
              <span>Data Quality Signals</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
              {completenessPct}% complete overall
            </p>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
              missingPct > 15 || dupPct > 5
                ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                : hasIssues
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {missingPct > 15 || dupPct > 5 ? 'High risk' : hasIssues ? 'Needs review' : 'Clean'}
          </span>
        </div>

        <div className="w-full" style={{ height: 132 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={issueBars}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 2 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={theme.gridColor} />
              <XAxis
                type="number"
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 10, fill: theme.axisColor }}
                axisLine={{ stroke: theme.gridColor }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={76}
                tick={{ fontSize: 11, fill: theme.axisColor }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: theme.gridColor }}
                contentStyle={tooltipStyle}
                itemStyle={theme.tooltipItemStyle}
                labelStyle={theme.tooltipLabelStyle}
                formatter={(_value, _name, item) => {
                  const payload = item?.payload as (typeof issueBars)[number] | undefined;
                  return [`${payload?.pct ?? 0}% (${payload?.detail ?? ''})`, payload?.label ?? ''];
                }}
              />
              <Bar dataKey="pct" radius={[0, 4, 4, 0]} maxBarSize={18} animationDuration={350}>
                {issueBars.map((entry) => (
                  <Cell key={entry.label} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-2 pt-2 border-t border-border grid grid-cols-3 gap-2 text-center text-[11px]">
          {issueBars.map((item) => (
            <div key={item.label}>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide">
                {item.label}
              </div>
              <div className="font-semibold font-mono text-foreground mt-0.5">{item.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Card 3: Recommended Models Map (or Completeness Donut while loading) */}
      <section className="rounded-lg border border-border bg-card p-4 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Sparkles size={14} className="text-primary" aria-hidden="true" />
              <span>{scatterData.length > 0 ? 'Model Tradeoff Map' : 'Cell Completeness'}</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {scatterData.length > 0
                ? 'Complexity vs interpretability'
                : 'Non-missing vs missing values'}
            </p>
          </div>
          {scatterData.length > 0 && (
            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground shrink-0">
              {scatterData.length} models
            </span>
          )}
        </div>

        {scatterData.length > 0 ? (
          <>
            <div className="w-full" style={{ height: 152 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 14, bottom: 18, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={theme.gridColor} />
                  <XAxis
                    type="number"
                    dataKey="x"
                    domain={[0.6, 3.4]}
                    ticks={[1, 2, 3]}
                    tickFormatter={(v) => NUM_TO_LEVEL[Math.round(Number(v))] ?? ''}
                    tick={{ fontSize: 10, fill: theme.axisColor }}
                    axisLine={{ stroke: theme.gridColor }}
                    tickLine={false}
                    label={{
                      value: 'Complexity',
                      position: 'insideBottom',
                      offset: -11,
                      style: { fontSize: 10, fill: theme.axisColor, fontWeight: 600 },
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    domain={[0.6, 3.4]}
                    ticks={[1, 2, 3]}
                    width={54}
                    tickFormatter={(v) => NUM_TO_LEVEL[Math.round(Number(v))] ?? ''}
                    tick={{ fontSize: 10, fill: theme.axisColor }}
                    axisLine={{ stroke: theme.gridColor }}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: theme.axisColor }}
                    contentStyle={tooltipStyle}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as (typeof scatterData)[number];
                      return (
                        <div style={tooltipStyle}>
                          <div className="font-semibold mb-1">{d.name}</div>
                          <div className="text-[11px] opacity-80">
                            {d.family} · Comp: {d.complexity} · Interp: {d.interpretability}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter data={scatterData} animationDuration={350}>
                    {scatterData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-[10px]">
              {scatterData.map((d) => (
                <span key={d.name} className="inline-flex items-center gap-1 min-w-0">
                  <span
                    style={{ backgroundColor: d.color }}
                    className="w-2 h-2 rounded-full shrink-0"
                  />
                  <span className="truncate text-muted-foreground max-w-[125px]" title={d.name}>
                    {d.name}
                  </span>
                </span>
              ))}
            </div>
          </>
        ) : (
          <div className="w-full flex-1 flex items-center justify-center" style={{ height: 168 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: 'Complete', value: completenessPct },
                    { name: 'Missing', value: Math.max(0, 100 - completenessPct) },
                  ]}
                  dataKey="value"
                  innerRadius={44}
                  outerRadius={66}
                  paddingAngle={missingPct > 0 ? 2 : 0}
                  animationDuration={350}
                >
                  <Cell fill="#10b981" />
                  <Cell fill="#ef4444" />
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={theme.tooltipItemStyle}
                  labelStyle={theme.tooltipLabelStyle}
                  formatter={(value) => [`${Number(value).toFixed(1)}%`, '']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
};
