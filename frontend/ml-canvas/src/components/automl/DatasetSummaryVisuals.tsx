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
import { BarChart3, CheckCircle2, Crosshair, ShieldAlert } from 'lucide-react';
import type {
  DatasetMetaFeatures,
  ModelCandidate,
  ModelRecommendationResponse,
} from '../../core/api/recommendations';
import type { DatasetProfile } from '../../core/api/datasets';
import { useChartTheme, useIsDarkMode } from '../../core/hooks/useChartTheme';

interface DatasetSummaryVisualsProps {
  summary?: ModelRecommendationResponse['dataset_summary'] | undefined;
  meta?: DatasetMetaFeatures | undefined;
  profile?: DatasetProfile | null | undefined;
  candidates?: ModelCandidate[] | undefined;
  taskType: 'classification' | 'regression';
}

type MarkerShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'ring';

const MARKER_SHAPES: readonly MarkerShape[] = [
  'circle',
  'square',
  'triangle',
  'diamond',
  'ring',
] as const;

const LEVEL_TO_NUM: Record<'Low' | 'Medium' | 'High', number> = { Low: 1, Medium: 2, High: 3 };
const NUM_TO_LEVEL: Record<number, string> = { 1: 'Low', 2: 'Medium', 3: 'High' };

function getMarkerShape(idx: number): MarkerShape {
  return MARKER_SHAPES[idx % MARKER_SHAPES.length] ?? 'circle';
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawShapePrimitive(
  shape: MarkerShape,
  cx: number,
  cy: number,
  r: number,
  ink: string,
  cutout: string,
): React.ReactNode {
  switch (shape) {
    case 'square':
      return (
        <rect
          x={cx - r}
          y={cy - r}
          width={r * 2}
          height={r * 2}
          rx={1}
          fill={ink}
          stroke={cutout}
          strokeWidth={1.25}
        />
      );
    case 'triangle': {
      const h = r * 1.15;
      const w = r * 1.2;
      const points = `${cx},${cy - h} ${cx + w},${cy + h * 0.85} ${cx - w},${cy + h * 0.85}`;
      return (
        <polygon
          points={points}
          fill={ink}
          stroke={cutout}
          strokeWidth={1.25}
          strokeLinejoin="round"
        />
      );
    }
    case 'diamond': {
      const d = r * 1.28;
      const points = `${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`;
      return (
        <polygon
          points={points}
          fill={ink}
          stroke={cutout}
          strokeWidth={1.25}
          strokeLinejoin="round"
        />
      );
    }
    case 'ring':
      return (
        <circle
          cx={cx}
          cy={cy}
          r={r * 0.92}
          fill={cutout}
          stroke={ink}
          strokeWidth={2}
        />
      );
    case 'circle':
    default:
      return (
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill={ink}
          stroke={cutout}
          strokeWidth={1.25}
        />
      );
  }
}

interface ScatterPointPayload {
  idx: number;
  name: string;
  family: string;
  complexity: string;
  interpretability: string;
  x: number;
  y: number;
  shape: MarkerShape;
}

const ShapeGlyph: React.FC<{ shape: MarkerShape; ink: string; cutout: string }> = ({
  shape,
  ink,
  cutout,
}) => (
  <svg
    width={12}
    height={12}
    viewBox="0 0 12 12"
    className="shrink-0"
    aria-hidden="true"
  >
    {drawShapePrimitive(shape, 6, 6, 3.6, ink, cutout)}
  </svg>
);

export const DatasetSummaryVisuals: React.FC<DatasetSummaryVisualsProps> = ({
  summary,
  meta,
  profile,
  candidates = [],
  taskType,
}) => {
  const theme = useChartTheme();
  const isDark = useIsDarkMode();

  // Restrained monochrome chart palette matching editorial/engineering UI
  const barInk = isDark ? '#cbd5e1' : '#334155';
  const mutedBarInk = isDark ? '#64748b' : '#94a3b8';
  const markerInk = isDark ? '#f1f5f9' : '#0f172a';
  const cardSurface = isDark ? '#0f172a' : '#ffffff';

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

  const featureMix = (() => {
    if (meta) {
      return [
        { name: 'Numeric', count: meta.numeric_count },
        { name: 'Categor.', count: meta.categorical_count },
        { name: 'Datetime', count: meta.datetime_count },
        { name: 'Text', count: meta.text_count },
        { name: 'Boolean', count: meta.boolean_count },
      ].filter((item) => item.count > 0);
    }
    if (summary) {
      return [
        { name: 'Numeric', count: summary.numeric_count ?? 0 },
        { name: 'Categor.', count: summary.categorical_count ?? 0 },
        { name: 'Datetime', count: summary.datetime_count ?? 0 },
      ].filter((item) => item.count > 0);
    }
    return features > 0 ? [{ name: 'Features', count: features }] : [];
  })();

  const issueBars = [
    {
      label: 'Missing',
      pct: missingPct,
      detail: `${missingPct}% cells`,
    },
    {
      label: 'Duplicates',
      pct: dupPct,
      detail: `${duplicates.toLocaleString()} row${duplicates === 1 ? '' : 's'}`,
    },
    {
      label: 'Outlier cols',
      pct: outlierColPct,
      detail: `${outlierCols} of ${features} col${features === 1 ? '' : 's'}`,
    },
  ];

  const hasIssues = missingPct > 0 || duplicates > 0 || outlierCols > 0;
  const isHighRisk = missingPct > 15 || dupPct > 5;
  const taskLabel = taskType === 'regression' ? 'Regression' : 'Classification';
  const statusDotClass = isHighRisk
    ? 'bg-red-500'
    : hasIssues
      ? 'bg-amber-500'
      : 'bg-emerald-500';
  const statusText = isHighRisk ? 'High risk' : hasIssues ? 'Needs review' : 'Clean';

  // Scatter data differentiated strictly by geometric shape (no rainbow colors)
  const slotCounts: Record<string, number> = {};
  const scatterData: ScatterPointPayload[] = candidates.map((c, idx) => {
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
      shape: getMarkerShape(idx),
    };
  });

  const tooltipStyle: React.CSSProperties = {
    ...theme.tooltipContentStyle,
    fontSize: 12,
    padding: '8px 10px',
  };

  const renderScatterPoint = (props: unknown) => {
    const p = props as { cx?: number; cy?: number; payload?: ScatterPointPayload };
    if (typeof p.cx !== 'number' || typeof p.cy !== 'number' || !p.payload) {
      return <g />;
    }
    return <g>{drawShapePrimitive(p.payload.shape, p.cx, p.cy, 4.8, markerInk, cardSurface)}</g>;
  };

  return (
    <div
      data-testid="dataset-summary-visuals"
      className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5"
    >
      {/* Card 1: Dataset Scale, Task & Feature Mix */}
      <section className="rounded-md border border-border bg-card p-4 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <BarChart3 size={14} className="text-muted-foreground" aria-hidden="true" />
              <span>Dataset Profile</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
              {rows.toLocaleString()} rows · {features} features
            </p>
          </div>
          <span className="inline-flex items-center rounded border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground shrink-0">
            {taskLabel}
            {summary?.n_classes ? ` · ${summary.n_classes} cls` : ''}
          </span>
        </div>

        <div className="w-full" style={{ height: 132 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={featureMix} margin={{ top: 8, right: 12, left: -20, bottom: 2 }}>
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
              <Bar dataKey="count" radius={[2, 2, 0, 0]} maxBarSize={28} fill={barInk} animationDuration={300} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-auto pt-2 border-t border-border grid grid-cols-3 gap-2 text-center text-[11px]">
          <div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Rows</div>
            <div className="font-semibold font-mono text-foreground mt-0.5 tabular-nums">
              {rows.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Features</div>
            <div className="font-semibold font-mono text-foreground mt-0.5 tabular-nums">
              {features}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">
              {taskType === 'regression' ? 'Task' : 'Classes'}
            </div>
            <div className="font-semibold font-mono text-foreground mt-0.5 tabular-nums">
              {taskType === 'regression' ? 'Numeric' : summary?.n_classes ?? '—'}
            </div>
          </div>
        </div>
      </section>

      {/* Card 2: Data Health & Issue Rates */}
      <section className="rounded-md border border-border bg-card p-4 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              {hasIssues ? (
                <ShieldAlert size={14} className="text-muted-foreground" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={14} className="text-muted-foreground" aria-hidden="true" />
              )}
              <span>Data Quality Signals</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
              {completenessPct}% complete overall
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground shrink-0">
            <span className={`w-1.5 h-1.5 rounded-full ${statusDotClass}`} aria-hidden="true" />
            <span>{statusText}</span>
          </span>
        </div>

        <div className="w-full" style={{ height: 132 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={issueBars}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 0, bottom: 2 }}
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
                width={82}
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
              <Bar
                dataKey="pct"
                radius={[0, 2, 2, 0]}
                maxBarSize={14}
                fill={barInk}
                animationDuration={300}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-auto pt-2 border-t border-border grid grid-cols-3 gap-2 text-center text-[11px]">
          {issueBars.map((item) => (
            <div key={item.label}>
              <div className="text-[10px] text-muted-foreground uppercase tracking-wide whitespace-nowrap">
                {item.label}
              </div>
              <div className="font-semibold font-mono text-foreground mt-0.5 tabular-nums">
                {item.detail}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Card 3: Recommended Models Map (distinct monochrome shapes, no rainbow colors) */}
      <section className="rounded-md border border-border bg-card p-4 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Crosshair size={14} className="text-muted-foreground" aria-hidden="true" />
              <span>{scatterData.length > 0 ? 'Model Tradeoff Map' : 'Cell Completeness'}</span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {scatterData.length > 0
                ? 'Complexity vs interpretability'
                : 'Non-missing vs missing values'}
            </p>
          </div>
          {scatterData.length > 0 && (
            <span className="inline-flex items-center rounded border border-border bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground shrink-0 tabular-nums">
              {scatterData.length} models
            </span>
          )}
        </div>

        {scatterData.length > 0 ? (
          <>
            <div className="w-full" style={{ height: 132 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 14, bottom: 18, left: 2 }}>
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
                      style: { fontSize: 10, fill: theme.axisColor, fontWeight: 500 },
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    domain={[0.6, 3.4]}
                    ticks={[1, 2, 3]}
                    width={52}
                    tickFormatter={(v) => NUM_TO_LEVEL[Math.round(Number(v))] ?? ''}
                    tick={{ fontSize: 10, fill: theme.axisColor }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: theme.axisColor }}
                    contentStyle={tooltipStyle}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0]?.payload as ScatterPointPayload;
                      return (
                        <div style={tooltipStyle}>
                          <div className="flex items-center gap-1.5 font-semibold mb-0.5">
                            <ShapeGlyph shape={d.shape} ink={markerInk} cutout={cardSurface} />
                            <span>{d.name}</span>
                          </div>
                          <div className="text-[11px] opacity-80">
                            {d.family} · Complexity: {d.complexity} · Interpretability: {d.interpretability}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Scatter
                    data={scatterData}
                    shape={renderScatterPoint}
                    animationDuration={300}
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-auto pt-2 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[10px]">
              {scatterData.map((d) => (
                <span key={d.name} className="inline-flex items-center gap-1.5 min-w-0">
                  <ShapeGlyph shape={d.shape} ink={markerInk} cutout={cardSurface} />
                  <span className="truncate text-muted-foreground" title={d.name}>
                    {d.name}
                  </span>
                </span>
              ))}
            </div>
          </>
        ) : (
          <div className="w-full flex-1 flex items-center justify-center" style={{ height: 156 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: 'Complete', value: completenessPct },
                    { name: 'Missing', value: Math.max(0, 100 - completenessPct) },
                  ]}
                  dataKey="value"
                  innerRadius={42}
                  outerRadius={62}
                  paddingAngle={missingPct > 0 ? 2 : 0}
                  animationDuration={300}
                >
                  <Cell fill={barInk} />
                  <Cell fill={mutedBarInk} />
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
