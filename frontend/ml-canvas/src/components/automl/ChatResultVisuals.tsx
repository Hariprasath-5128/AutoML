import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  DataQualitySummary,
  DatasetMetaFeatures,
  ModelCandidate,
  TargetSummary,
  WorkflowCandidate,
} from '../../core/api/recommendations';

export type ChatVisualIntent = 'quality' | 'workflows' | 'models' | null;

export interface VisualPalette {
  background: string;
  border: string;
  surface: string;
  idleSurface: string;
  color: string;
  muted: string;
  accent: string;
  accentText: string;
  danger: string;
  askColor: string;
  success: string;
}

export function detectPromptIntent(promptText?: string): ChatVisualIntent {
  if (!promptText) return null;
  const q = promptText.toLowerCase();
  if (
    q.includes('check data quality') ||
    q.includes('data quality') ||
    q.includes('missing') ||
    q.includes('outlier') ||
    q.includes('duplicate') ||
    q.includes('correlat') ||
    q.includes('skew')
  ) {
    return 'quality';
  }
  if (
    q.includes('recommend top workflows') ||
    q.includes('workflow') ||
    q.includes('pipeline') ||
    q.includes('preprocess') ||
    q.includes('recipe') ||
    q.includes('knn')
  ) {
    return 'workflows';
  }
  if (
    q.includes('best model') ||
    q.includes('validation') ||
    q.includes('which model') ||
    q.includes('recommend model') ||
    q.includes('algorithm') ||
    q.includes('classifier') ||
    q.includes('regressor') ||
    q.includes('cross-validation')
  ) {
    return 'models';
  }
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function truncateLabel(value: string, maxLen = 16): string {
  const s = String(value ?? '');
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

function computeQualityScore(
  meta: DatasetMetaFeatures,
  dq: DataQualitySummary,
): number {
  const missingPenalty = Math.min(40, meta.missing_ratio * 100 * 1.5);
  const dupPenalty = Math.min(20, meta.duplicate_ratio * 100 * 1.2);
  const outlierPenalty = Math.min(20, meta.outlier_ratio * 100 * 0.8);
  const constPenalty = Math.min(15, meta.constant_col_count * 5);
  const casingPenalty = Math.min(10, (dq.whitespace_or_casing_issues?.length ?? 0) * 3);
  return Math.round(
    clamp(100 - missingPenalty - dupPenalty - outlierPenalty - constPenalty - casingPenalty, 0, 100),
  );
}

const CHART_PALETTE = ['#2563eb', '#10b981', '#7c3aed', '#f59e0b', '#e11d48', '#0891b2'] as const;

function getSeriesColor(idx: number): string {
  return CHART_PALETTE[idx % CHART_PALETTE.length] ?? '#2563eb';
}

const FEATURE_META = [
  { key: 'numeric_count', label: 'Numeric', color: '#2563eb' },
  { key: 'categorical_count', label: 'Categorical', color: '#7c3aed' },
  { key: 'datetime_count', label: 'Datetime', color: '#0d9488' },
  { key: 'text_count', label: 'Text', color: '#d97706' },
  { key: 'boolean_count', label: 'Boolean', color: '#db2777' },
] as const;

const LEVEL_TO_NUM: Record<'Low' | 'Medium' | 'High', number> = {
  Low: 1,
  Medium: 2,
  High: 3,
};

const NUM_TO_LEVEL: Record<number, string> = {
  1: 'Low',
  2: 'Medium',
  3: 'High',
};

const ChartTooltipBox: React.FC<{
  palette: VisualPalette;
  title?: string | undefined;
  rows: Array<{ label: string; value: string; color?: string | undefined }>;
}> = ({ palette, title, rows }) => (
  <div
    style={{
      background: palette.background,
      borderColor: palette.border,
      color: palette.color,
      boxShadow: '0 6px 18px rgba(0,0,0,0.14)',
    }}
    className="rounded-lg border px-2.5 py-2 text-[10.5px] leading-snug max-w-[240px]"
  >
    {title && (
      <div className="font-semibold mb-1 break-words">{title}</div>
    )}
    <div className="space-y-0.5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-3">
          <span style={{ color: palette.muted }} className="inline-flex items-center gap-1.5">
            {r.color && (
              <span
                style={{ background: r.color }}
                className="w-2 h-2 rounded-sm shrink-0"
              />
            )}
            {r.label}
          </span>
          <span className="font-semibold tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  </div>
);

const SectionHeading: React.FC<{
  title: string;
  subtitle?: string | undefined;
  palette: VisualPalette;
}> = ({ title, subtitle, palette }) => (
  <div className="flex items-baseline justify-between gap-2">
    <h4 className="text-[11px] font-semibold tracking-tight" style={{ color: palette.color }}>
      {title}
    </h4>
    {subtitle && (
      <span className="text-[9.5px] tabular-nums" style={{ color: palette.muted }}>
        {subtitle}
      </span>
    )}
  </div>
);

const TargetDistributionChart: React.FC<{
  target: TargetSummary;
  palette: VisualPalette;
}> = ({ target, palette }) => {
  if (target.class_distribution && Object.keys(target.class_distribution).length > 0) {
    const data = Object.entries(target.class_distribution)
      .slice(0, 6)
      .map(([name, count]) => ({
        name: truncateLabel(name, 12),
        fullName: name,
        count,
      }));
    const total = data.reduce((sum, d) => sum + d.count, 0) || 1;

    return (
      <div className="space-y-1.5">
        <SectionHeading
          title={`Target Distribution (${target.column || 'class'})`}
          subtitle={`${data.length} classes · ${total} rows`}
          palette={palette}
        />
        <div className="w-full" style={{ height: 150 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={palette.border} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: palette.muted }}
                axisLine={{ stroke: palette.border }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: palette.muted }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: palette.idleSurface }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0]?.payload as { fullName: string; count: number };
                  const pct = ((item.count / total) * 100).toFixed(1);
                  return (
                    <ChartTooltipBox
                      palette={palette}
                      title={item.fullName}
                      rows={[
                        { label: 'Rows', value: String(item.count), color: '#2563eb' },
                        { label: 'Share', value: `${pct}%` },
                      ]}
                    />
                  );
                }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={42} animationDuration={350}>
                {data.map((entry, idx) => (
                  <Cell key={entry.fullName} fill={getSeriesColor(idx)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  }

  if (
    target.quantiles &&
    target.quantiles.min !== null &&
    target.quantiles.max !== null &&
    target.quantiles.max > target.quantiles.min
  ) {
    const { min, q25, median, q75, max } = target.quantiles;
    const span = max - min;
    const pct = (v: number | null) => (v === null ? 0 : clamp(((v - min) / span) * 100, 0, 100));

    return (
      <div className="space-y-2">
        <SectionHeading
          title={`Target Summary (${target.column || 'numeric'})`}
          subtitle="5-number summary"
          palette={palette}
        />
        <div className="relative h-6 flex items-center px-1">
          <div style={{ background: palette.border }} className="w-full h-[2px] rounded-full" />
          <div
            style={{
              left: `${pct(q25)}%`,
              width: `${Math.max(4, pct(q75) - pct(q25))}%`,
              background: '#2563eb33',
              borderColor: '#2563eb',
            }}
            className="absolute h-3.5 rounded-sm border"
          />
          <div
            style={{ left: `${pct(median)}%`, background: '#2563eb' }}
            className="absolute w-[2px] h-5 -translate-x-1/2 rounded-full"
          />
        </div>
        <div
          style={{ borderColor: palette.border }}
          className="grid grid-cols-5 border-t pt-1.5 text-center text-[9.5px] tabular-nums"
        >
          {[
            ['Min', min],
            ['Q1', q25],
            ['Median', median],
            ['Q3', q75],
            ['Max', max],
          ].map(([lbl, val]) => (
            <div key={String(lbl)}>
              <div style={{ color: palette.muted }} className="text-[8.5px] uppercase tracking-wide">
                {lbl}
              </div>
              <div className="font-semibold">
                {typeof val === 'number' ? val.toFixed(2) : '—'}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
};

export const DataQualityVisual: React.FC<{
  meta: DatasetMetaFeatures;
  quality?: DataQualitySummary | undefined;
  palette: VisualPalette;
}> = ({ meta, quality = {}, palette }) => {
  const score = computeQualityScore(meta, quality);
  const scoreColor =
    score >= 85 ? palette.success : score >= 65 ? palette.askColor : palette.danger;

  const dupRows = quality.exact_duplicate_rows ?? Math.round(meta.duplicate_ratio * meta.n_rows);
  const casingCount = quality.whitespace_or_casing_issues?.length ?? 0;

  const featureData = FEATURE_META.map((seg) => ({
    type: seg.label,
    count: meta[seg.key],
    color: seg.color,
  })).filter((s) => s.count > 0);

  const missingData = (quality.columns_with_missing ?? [])
    .slice(0, 5)
    .sort((a, b) => b.missing_pct - a.missing_pct)
    .map((m) => ({
      name: truncateLabel(m.column, 15),
      fullName: m.column,
      value: Number(m.missing_pct.toFixed(1)),
      count: m.missing_count,
    }));

  const outlierData = (quality.columns_with_outliers ?? [])
    .slice(0, 5)
    .sort((a, b) => b.outlier_count - a.outlier_count)
    .map((o) => ({
      name: truncateLabel(o.column, 15),
      fullName: o.column,
      count: o.outlier_count,
    }));

  const corrData = (quality.top_correlations ?? []).slice(0, 5).map((c) => ({
    pair: truncateLabel(`${c.col_a} / ${c.col_b}`, 18),
    fullPair: `${c.col_a} ↔ ${c.col_b}`,
    r: Number(c.pearson_r.toFixed(2)),
  }));

  const hasAnyIssue =
    missingData.length > 0 ||
    outlierData.length > 0 ||
    dupRows > 0 ||
    meta.constant_col_count > 0 ||
    meta.high_cardinality_count > 0 ||
    casingCount > 0;

  return (
    <div
      data-testid="visual-data-quality"
      style={{ background: palette.background, borderColor: palette.border }}
      className="mt-3 rounded-[14px] border p-3.5 space-y-4 text-[11px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: palette.border }}>
        <span className="text-[11.5px] font-semibold" style={{ color: palette.color }}>
          Data Quality Overview
        </span>
        <span
          style={{ color: scoreColor, background: `${scoreColor}18` }}
          className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold"
        >
          {score >= 85 ? 'Healthy' : score >= 65 ? 'Needs cleanup' : 'High risk'}
        </span>
      </div>

      {/* Standard 4-column KPI strip */}
      <div
        className="grid grid-cols-4 divide-x text-center"
        style={{ borderColor: palette.border }}
      >
        {[
          { label: 'Score', value: `${score}/100`, color: scoreColor },
          { label: 'Shape', value: `${meta.n_rows}×${meta.n_features}`, color: palette.color },
          {
            label: 'Missing',
            value: `${(meta.missing_ratio * 100).toFixed(1)}%`,
            color: meta.missing_ratio > 0 ? palette.danger : palette.success,
          },
          {
            label: 'Dupes',
            value: String(dupRows),
            color: dupRows > 0 ? palette.askColor : palette.success,
          },
        ].map((kpi) => (
          <div key={kpi.label} className="px-1.5" style={{ borderColor: palette.border }}>
            <div className="text-[9px] uppercase tracking-wider" style={{ color: palette.muted }}>
              {kpi.label}
            </div>
            <div className="mt-0.5 text-[12px] font-bold tabular-nums" style={{ color: kpi.color }}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Feature Type Composition (Standard Vertical Bar Chart) */}
      {featureData.length > 0 && (
        <div className="space-y-1.5">
          <SectionHeading
            title="Feature Types"
            subtitle={`${meta.n_features} total`}
            palette={palette}
          />
          <div className="w-full" style={{ height: 140 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={featureData} margin={{ top: 8, right: 12, left: -16, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={palette.border} />
                <XAxis
                  dataKey="type"
                  tick={{ fontSize: 10, fill: palette.muted }}
                  axisLine={{ stroke: palette.border }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: palette.muted }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: palette.idleSurface }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0]?.payload as { type: string; count: number; color: string };
                    return (
                      <ChartTooltipBox
                        palette={palette}
                        title={item.type}
                        rows={[{ label: 'Columns', value: String(item.count), color: item.color }]}
                      />
                    );
                  }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={44} animationDuration={350}>
                  {featureData.map((entry) => (
                    <Cell key={entry.type} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Missing Values by Column (Horizontal Bar Chart) */}
      {missingData.length > 0 && (
        <div className="space-y-1.5">
          <SectionHeading
            title="Missing Values by Column"
            subtitle="% missing"
            palette={palette}
          />
          <div className="w-full" style={{ height: Math.max(110, missingData.length * 32 + 34) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={missingData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={palette.border} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 10, fill: palette.muted }}
                  axisLine={{ stroke: palette.border }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={106}
                  tick={{ fontSize: 10, fill: palette.color }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: palette.idleSurface }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0]?.payload as { fullName: string; value: number; count: number };
                    return (
                      <ChartTooltipBox
                        palette={palette}
                        title={item.fullName}
                        rows={[
                          { label: 'Missing', value: `${item.value}%`, color: palette.danger },
                          { label: 'Rows', value: String(item.count) },
                        ]}
                      />
                    );
                  }}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={18} animationDuration={350}>
                  {missingData.map((entry) => (
                    <Cell
                      key={entry.fullName}
                      fill={entry.value >= 25 ? palette.danger : palette.askColor}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Outliers by Column (Horizontal Bar Chart) */}
      {outlierData.length > 0 && (
        <div className="space-y-1.5">
          <SectionHeading
            title="Outliers by Column (IQR)"
            subtitle="count"
            palette={palette}
          />
          <div className="w-full" style={{ height: Math.max(96, outlierData.length * 32 + 34) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={outlierData}
                layout="vertical"
                margin={{ top: 4, right: 18, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={palette.border} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: palette.muted }}
                  axisLine={{ stroke: palette.border }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={106}
                  tick={{ fontSize: 10, fill: palette.color }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: palette.idleSurface }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0]?.payload as { fullName: string; count: number };
                    return (
                      <ChartTooltipBox
                        palette={palette}
                        title={item.fullName}
                        rows={[{ label: 'IQR outliers', value: String(item.count), color: palette.askColor }]}
                      />
                    );
                  }}
                />
                <Bar
                  dataKey="count"
                  fill={palette.askColor}
                  radius={[0, 4, 4, 0]}
                  maxBarSize={18}
                  animationDuration={350}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Top Correlations (Standard Diverging Horizontal Bar Chart, domain [-1, 1]) */}
      {corrData.length > 0 && (
        <div className="space-y-1.5">
          <SectionHeading
            title="Top Correlations"
            subtitle="Pearson r (−1 to +1)"
            palette={palette}
          />
          <div className="w-full" style={{ height: Math.max(115, corrData.length * 32 + 36) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={corrData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={palette.border} />
                <XAxis
                  type="number"
                  domain={[-1, 1]}
                  ticks={[-1, -0.5, 0, 0.5, 1]}
                  tick={{ fontSize: 9.5, fill: palette.muted }}
                  axisLine={{ stroke: palette.border }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="pair"
                  width={118}
                  tick={{ fontSize: 9.5, fill: palette.color }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine x={0} stroke={palette.muted} strokeWidth={1} />
                <Tooltip
                  cursor={{ fill: palette.idleSurface }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0]?.payload as { fullPair: string; r: number };
                    const color = item.r >= 0 ? '#2563eb' : '#e11d48';
                    return (
                      <ChartTooltipBox
                        palette={palette}
                        title={item.fullPair}
                        rows={[
                          {
                            label: 'Pearson r',
                            value: `${item.r >= 0 ? '+' : ''}${item.r.toFixed(2)}`,
                            color,
                          },
                        ]}
                      />
                    );
                  }}
                />
                <Bar dataKey="r" radius={[3, 3, 3, 3]} maxBarSize={16} animationDuration={350}>
                  {corrData.map((entry) => (
                    <Cell key={entry.fullPair} fill={entry.r >= 0 ? '#2563eb' : '#e11d48'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Target Distribution */}
      {quality.target_summary && (
        <div className="pt-3 border-t" style={{ borderColor: palette.border }}>
          <TargetDistributionChart target={quality.target_summary} palette={palette} />
        </div>
      )}

      {/* Issue Summary Row */}
      <div
        className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t text-[9.5px]"
        style={{ borderColor: palette.border }}
      >
        {!hasAnyIssue ? (
          <span
            style={{ color: palette.success, background: `${palette.success}15` }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium"
          >
            <CheckCircle2 size={11} /> No critical data quality issues detected
          </span>
        ) : (
          <>
            <span
              style={{
                background: palette.idleSurface,
                color: meta.constant_col_count > 0 ? palette.askColor : palette.muted,
              }}
              className="px-2 py-0.5 rounded-full font-medium tabular-nums"
            >
              Constant cols: {meta.constant_col_count}
            </span>
            <span
              style={{
                background: palette.idleSurface,
                color: meta.high_cardinality_count > 0 ? palette.askColor : palette.muted,
              }}
              className="px-2 py-0.5 rounded-full font-medium tabular-nums"
            >
              High-cardinality: {meta.high_cardinality_count}
            </span>
            <span
              style={{
                background: palette.idleSurface,
                color: casingCount > 0 ? palette.askColor : palette.muted,
              }}
              className="px-2 py-0.5 rounded-full font-medium tabular-nums"
            >
              Casing issues: {casingCount}
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export const WorkflowRankingVisual: React.FC<{
  workflows: WorkflowCandidate[];
  palette: VisualPalette;
}> = ({ workflows, palette }) => {
  if (workflows.length === 0) return null;

  const chartData = workflows.map((wf) => ({
    label: `#${wf.rank} ${truncateLabel(wf.workflow_name, 14)}`,
    fullName: `#${wf.rank} ${wf.workflow_name}`,
    weighted: Number((wf.weighted_score * 100).toFixed(1)),
    cv: Number((wf.avg_cv_score * 100).toFixed(1)),
    metric: wf.primary_metric,
    status: wf.validation.status,
    leakageSafe: wf.validation.leakage_safe,
  }));

  return (
    <div
      data-testid="visual-workflow-ranking"
      style={{ background: palette.background, borderColor: palette.border }}
      className="mt-3 rounded-[14px] border p-3.5 space-y-3.5 text-[11px]"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: palette.border }}>
        <span className="text-[11.5px] font-semibold" style={{ color: palette.color }}>
          Workflow Score Comparison
        </span>
        <span className="text-[9.5px]" style={{ color: palette.muted }}>
          Top {workflows.length} ranked
        </span>
      </div>

      {/* Standard Grouped Horizontal Bar Chart */}
      <div className="w-full" style={{ height: Math.max(164, workflows.length * 48 + 58) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
            barGap={3}
          >
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={palette.border} />
            <XAxis
              type="number"
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tickFormatter={(v) => `${v}%`}
              tick={{ fontSize: 10, fill: palette.muted }}
              axisLine={{ stroke: palette.border }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={116}
              tick={{ fontSize: 10, fill: palette.color }}
              axisLine={false}
              tickLine={false}
            />
            <Legend
              wrapperStyle={{ fontSize: 10, paddingTop: 4 }}
              iconType="square"
              iconSize={8}
            />
            <Tooltip
              cursor={{ fill: palette.idleSurface }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0]?.payload as (typeof chartData)[number];
                return (
                  <ChartTooltipBox
                    palette={palette}
                    title={item.fullName}
                    rows={[
                      { label: 'Weighted score', value: `${item.weighted.toFixed(1)}%`, color: '#10b981' },
                      { label: `Avg CV (${item.metric})`, value: `${item.cv.toFixed(1)}%`, color: '#2563eb' },
                      { label: 'Leakage-safe', value: item.leakageSafe ? 'Yes' : 'Risk' },
                    ]}
                  />
                );
              }}
            />
            <Bar
              dataKey="weighted"
              name="Weighted Score"
              fill="#10b981"
              radius={[0, 3, 3, 0]}
              maxBarSize={14}
              animationDuration={350}
            />
            <Bar
              dataKey="cv"
              name="Avg CV Score"
              fill="#2563eb"
              radius={[0, 3, 3, 0]}
              maxBarSize={14}
              animationDuration={350}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Standard Comparison Table */}
      <div className="overflow-x-auto border rounded-[10px]" style={{ borderColor: palette.border }}>
        <table className="w-full text-left text-[10px] border-collapse">
          <thead>
            <tr style={{ background: palette.idleSurface, color: palette.muted }}>
              <th className="py-1.5 px-2 font-semibold">Workflow</th>
              <th className="py-1.5 px-2 font-semibold text-right">Steps</th>
              <th className="py-1.5 px-2 font-semibold text-center">Leakage</th>
              <th className="py-1.5 px-2 font-semibold text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {workflows.map((wf) => (
              <tr
                key={wf.workflow_id}
                className="border-t"
                style={{ borderColor: palette.border }}
              >
                <td className="py-1.5 px-2 font-medium max-w-[140px] truncate" title={wf.workflow_name}>
                  #{wf.rank} {wf.workflow_name}
                </td>
                <td className="py-1.5 px-2 text-right tabular-nums" style={{ color: palette.muted }}>
                  {wf.steps.length}
                </td>
                <td className="py-1.5 px-2 text-center">
                  {wf.validation.leakage_safe ? (
                    <span
                      style={{ color: palette.success }}
                      className="inline-flex items-center gap-0.5 font-medium"
                    >
                      <ShieldCheck size={11} /> Safe
                    </span>
                  ) : (
                    <span
                      style={{ color: palette.danger }}
                      className="inline-flex items-center gap-0.5 font-medium"
                    >
                      <XCircle size={11} /> Risk
                    </span>
                  )}
                </td>
                <td className="py-1.5 px-2 text-right">
                  {wf.validation.status === 'passed' ? (
                    <span style={{ color: palette.success }} className="font-semibold">
                      Passed
                    </span>
                  ) : wf.validation.status === 'warnings' ? (
                    <span
                      style={{ color: palette.askColor }}
                      className="inline-flex items-center gap-0.5 font-semibold"
                    >
                      <AlertTriangle size={10} /> {wf.validation.warnings_count} warn
                    </span>
                  ) : (
                    <span style={{ color: palette.danger }} className="font-semibold">
                      Failed
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const LevelBadge: React.FC<{
  level: 'Low' | 'Medium' | 'High';
  palette: VisualPalette;
  positiveHigh?: boolean;
}> = ({ level, palette, positiveHigh = false }) => {
  const tone =
    level === 'High'
      ? positiveHigh
        ? palette.success
        : palette.danger
      : level === 'Low'
        ? positiveHigh
          ? palette.danger
          : palette.success
        : '#2563eb';
  return (
    <span
      style={{ color: tone, background: `${tone}16` }}
      className="inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold"
    >
      {level}
    </span>
  );
};

export const ModelValidationVisual: React.FC<{
  candidates: ModelCandidate[];
  meta?: DatasetMetaFeatures | null | undefined;
  target?: TargetSummary | null | undefined;
  palette: VisualPalette;
  onOpenRecommendations?: () => void;
}> = ({ candidates, meta, target, palette, onOpenRecommendations }) => {
  if (candidates.length === 0) return null;

  // Offset colliding points slightly so every model dot stays clearly visible on the standard ScatterChart.
  const slotCounts: Record<string, number> = {};
  const scatterData = candidates.map((c, idx) => {
    const cx = LEVEL_TO_NUM[c.complexity];
    const cy = LEVEL_TO_NUM[c.interpretability];
    const key = `${cx}-${cy}`;
    const slot = slotCounts[key] ?? 0;
    slotCounts[key] = slot + 1;
    const dx = slot === 0 ? 0 : slot % 2 === 1 ? -0.14 : 0.14;
    const dy = slot < 2 ? 0 : 0.12;
    return {
      idx: idx + 1,
      name: c.name,
      family: c.family,
      complexity: c.complexity,
      interpretability: c.interpretability,
      validation: c.validation,
      x: cx + dx,
      y: cy + dy,
      color: getSeriesColor(idx),
    };
  });

  return (
    <div
      data-testid="visual-model-validation"
      style={{ background: palette.background, borderColor: palette.border }}
      className="mt-3 rounded-[14px] border p-3.5 space-y-3.5 text-[11px]"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: palette.border }}>
        <span className="text-[11.5px] font-semibold" style={{ color: palette.color }}>
          Model Fit & Validation Map
        </span>
        {meta && (
          <span
            style={{ background: palette.idleSurface, color: palette.color }}
            className="px-2 py-0.5 rounded-full text-[9.5px] font-medium capitalize"
          >
            {meta.task_type}
            {meta.n_classes ? ` · ${meta.n_classes} classes` : ''}
          </span>
        )}
      </div>

      {/* Standard Recharts Scatter Plot: Complexity (X) vs Interpretability (Y) */}
      <div className="space-y-1">
        <div className="w-full" style={{ height: 210 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 18, bottom: 24, left: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={palette.border} />
              <XAxis
                type="number"
                dataKey="x"
                domain={[0.6, 3.4]}
                ticks={[1, 2, 3]}
                tickFormatter={(v) => NUM_TO_LEVEL[Math.round(Number(v))] ?? ''}
                tick={{ fontSize: 10, fill: palette.muted }}
                axisLine={{ stroke: palette.border }}
                tickLine={false}
                label={{
                  value: 'Complexity',
                  position: 'insideBottom',
                  offset: -14,
                  style: { fontSize: 10, fill: palette.muted, fontWeight: 600 },
                }}
              />
              <YAxis
                type="number"
                dataKey="y"
                domain={[0.6, 3.4]}
                ticks={[1, 2, 3]}
                width={68}
                tickFormatter={(v) => NUM_TO_LEVEL[Math.round(Number(v))] ?? ''}
                tick={{ fontSize: 10, fill: palette.muted }}
                axisLine={{ stroke: palette.border }}
                tickLine={false}
                label={{
                  value: 'Interpretability',
                  angle: -90,
                  position: 'insideLeft',
                  offset: 2,
                  style: { fontSize: 10, fill: palette.muted, fontWeight: 600, textAnchor: 'middle' },
                }}
              />
              <Tooltip
                cursor={{ strokeDasharray: '3 3', stroke: palette.muted }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0]?.payload as (typeof scatterData)[number];
                  return (
                    <ChartTooltipBox
                      palette={palette}
                      title={`${item.idx}. ${item.name}`}
                      rows={[
                        { label: 'Family', value: item.family },
                        { label: 'Complexity', value: item.complexity, color: item.color },
                        { label: 'Interpretability', value: item.interpretability },
                        { label: 'Validation', value: truncateLabel(item.validation, 24) },
                      ]}
                    />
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

        {/* Clean Horizontal Legend */}
        <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-[9.5px]">
          {scatterData.map((d) => (
            <span key={d.name} className="inline-flex items-center gap-1.5 min-w-0">
              <span
                style={{ background: d.color }}
                className="w-2.5 h-2.5 rounded-full shrink-0"
              />
              <span className="truncate font-medium" title={d.name}>
                {d.idx}. {d.name}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Standard Model Comparison Table */}
      <div className="overflow-x-auto border rounded-[10px]" style={{ borderColor: palette.border }}>
        <table className="w-full text-left text-[10px] border-collapse">
          <thead>
            <tr style={{ background: palette.idleSurface, color: palette.muted }}>
              <th className="py-1.5 px-2 font-semibold">Model</th>
              <th className="py-1.5 px-1.5 font-semibold text-center">Comp</th>
              <th className="py-1.5 px-1.5 font-semibold text-center">Interp</th>
              <th className="py-1.5 px-2 font-semibold">Validation</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((c, idx) => (
              <tr key={c.name} className="border-t align-top" style={{ borderColor: palette.border }}>
                <td className="py-1.5 px-2">
                  <div className="flex items-center gap-1.5 font-semibold leading-tight">
                    <span
                      style={{ background: getSeriesColor(idx) }}
                      className="w-2 h-2 rounded-full shrink-0"
                    />
                    <span>{c.name}</span>
                  </div>
                  <div className="text-[9px] pl-3.5 mt-0.5" style={{ color: palette.muted }}>
                    {c.family}
                  </div>
                </td>
                <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                  <LevelBadge level={c.complexity} palette={palette} />
                </td>
                <td className="py-1.5 px-1.5 text-center whitespace-nowrap">
                  <LevelBadge level={c.interpretability} palette={palette} positiveHigh />
                </td>
                <td className="py-1.5 px-2 leading-tight text-[9.5px]" style={{ color: palette.muted }}>
                  {c.validation}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Target distribution justifying validation choice */}
      {target && (
        <div className="pt-3 border-t" style={{ borderColor: palette.border }}>
          <TargetDistributionChart target={target} palette={palette} />
        </div>
      )}

      {onOpenRecommendations && (
        <div className="flex justify-end pt-0.5">
          <button
            type="button"
            onClick={onOpenRecommendations}
            style={{ background: palette.accent, color: palette.accentText }}
            className="inline-flex items-center gap-1 h-7 px-3 rounded-lg text-[10.5px] font-semibold transition-all active:scale-95"
          >
            <span>Open Model Recommendations</span>
            <ArrowRight size={11} />
          </button>
        </div>
      )}
    </div>
  );
};
