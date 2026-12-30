import React from 'react';
import { motion } from 'framer-motion';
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

function computeQualityScore(
  meta: DatasetMetaFeatures,
  dq: DataQualitySummary,
): number {
  const missingPenalty = Math.min(40, meta.missing_ratio * 100 * 1.5);
  const dupPenalty = Math.min(20, meta.duplicate_ratio * 100 * 1.2);
  const outlierPenalty = Math.min(20, meta.outlier_ratio * 100 * 0.8);
  const constPenalty = Math.min(15, meta.constant_col_count * 5);
  const casingPenalty = Math.min(10, (dq.whitespace_or_casing_issues?.length ?? 0) * 3);
  return Math.round(clamp(100 - missingPenalty - dupPenalty - outlierPenalty - constPenalty - casingPenalty, 0, 100));
}

const FEATURE_COLORS = [
  { key: 'numeric_count', label: 'Numeric', color: '#3b82f6' },
  { key: 'categorical_count', label: 'Categorical', color: '#8b5cf6' },
  { key: 'datetime_count', label: 'Datetime', color: '#14b8a6' },
  { key: 'text_count', label: 'Text', color: '#f59e0b' },
  { key: 'boolean_count', label: 'Boolean', color: '#ec4899' },
] as const;

const MODEL_PIN_COLORS = ['#2563eb', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899'] as const;

function getPinColor(idx: number): string {
  return MODEL_PIN_COLORS[idx % MODEL_PIN_COLORS.length] ?? '#2563eb';
}

const TargetDistributionBlock: React.FC<{
  target: TargetSummary;
  palette: VisualPalette;
}> = ({ target, palette }) => {
  if (target.class_distribution && Object.keys(target.class_distribution).length > 0) {
    const entries = Object.entries(target.class_distribution).slice(0, 6);
    const total = entries.reduce((sum, [, count]) => sum + count, 0) || 1;
    const maxCount = Math.max(...entries.map(([, c]) => c), 1);

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span style={{ color: palette.muted }} className="font-semibold uppercase tracking-wider">
            Target · {target.column || 'class'}
          </span>
          <span style={{ color: palette.muted }} className="tabular-nums">
            {entries.length} {entries.length === 1 ? 'class' : 'classes'}
          </span>
        </div>
        <div className="space-y-1">
          {entries.map(([cls, count], idx) => {
            const pct = (count / total) * 100;
            const widthPct = Math.max(4, (count / maxCount) * 100);
            return (
              <div key={cls} className="grid grid-cols-[minmax(0,72px)_1fr_auto] items-center gap-2 text-[10.5px]">
                <span className="truncate font-medium" title={cls}>
                  {cls}
                </span>
                <div
                  style={{ background: palette.idleSurface }}
                  className="h-2 rounded-full overflow-hidden"
                >
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${widthPct}%` }}
                    transition={{ duration: 0.35, delay: idx * 0.04 }}
                    style={{ background: getPinColor(idx) }}
                    className="h-full rounded-full"
                  />
                </div>
                <span style={{ color: palette.muted }} className="tabular-nums text-[10px]">
                  {count} ({pct.toFixed(0)}%)
                </span>
              </div>
            );
          })}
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
    const pos = (v: number | null) =>
      v === null ? 0 : clamp(((v - min) / span) * 100, 0, 100);

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span style={{ color: palette.muted }} className="font-semibold uppercase tracking-wider">
            Target Range · {target.column || 'numeric'}
          </span>
          <span style={{ color: palette.muted }} className="tabular-nums">
            median {median?.toFixed(2)}
          </span>
        </div>
        <div className="relative h-5 flex items-center">
          <div style={{ background: palette.border }} className="w-full h-[2px] rounded-full" />
          <div
            style={{
              left: `${pos(q25)}%`,
              width: `${Math.max(4, pos(q75) - pos(q25))}%`,
              background: '#3b82f6',
              opacity: 0.35,
            }}
            className="absolute h-3 rounded"
          />
          <div
            style={{ left: `${pos(median)}%`, background: '#2563eb' }}
            className="absolute w-1 h-4 -translate-x-1/2 rounded-full"
            title={`Median: ${median}`}
          />
        </div>
        <div style={{ color: palette.muted }} className="flex justify-between text-[9.5px] tabular-nums">
          <span>min {min.toFixed(2)}</span>
          <span>Q1 {q25?.toFixed(2)}</span>
          <span>Q3 {q75?.toFixed(2)}</span>
          <span>max {max.toFixed(2)}</span>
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

  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - score / 100);

  const dupRows = quality.exact_duplicate_rows ?? Math.round(meta.duplicate_ratio * meta.n_rows);
  const missingCols = (quality.columns_with_missing ?? []).slice(0, 5);
  const outlierCols = (quality.columns_with_outliers ?? []).slice(0, 5);
  const maxOutliers = Math.max(...outlierCols.map((o) => o.outlier_count), 1);
  const correlations = (quality.top_correlations ?? []).slice(0, 4);
  const casingCount = quality.whitespace_or_casing_issues?.length ?? 0;

  const typeSegments = FEATURE_COLORS.map((seg) => ({
    ...seg,
    count: meta[seg.key],
  })).filter((s) => s.count > 0);
  const totalTyped = typeSegments.reduce((sum, s) => sum + s.count, 0) || 1;

  const hasIssues =
    missingCols.length > 0 ||
    outlierCols.length > 0 ||
    dupRows > 0 ||
    meta.constant_col_count > 0 ||
    meta.high_cardinality_count > 0 ||
    casingCount > 0;

  return (
    <div
      data-testid="visual-data-quality"
      style={{ background: palette.background, borderColor: palette.border }}
      className="mt-2.5 rounded-[14px] border p-3 space-y-3 text-[11px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          style={{ color: palette.muted }}
          className="text-[10px] font-semibold uppercase tracking-wider"
        >
          Data Quality Overview
        </span>
        <span
          style={{
            color: scoreColor,
            background: `${scoreColor}18`,
          }}
          className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold"
        >
          {score >= 85 ? 'Healthy' : score >= 65 ? 'Needs cleanup' : 'High risk'}
        </span>
      </div>

      {/* Health Ring + 2x2 KPI grid */}
      <div className="flex items-center gap-3">
        <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 56 56"
            className="w-14 h-14 -rotate-90"
            role="img"
            aria-label={`Data quality score ${score} out of 100`}
          >
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke={palette.border}
              strokeWidth="5"
            />
            <motion.circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke={scoreColor}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{ strokeDashoffset: dashOffset }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
            <span className="text-[13px] font-bold tabular-nums">{score}</span>
            <span style={{ color: palette.muted }} className="text-[8.5px]">
              /100
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 flex-1 min-w-0">
          {[
            { label: 'Shape', value: `${meta.n_rows} × ${meta.n_features}` },
            {
              label: 'Missing',
              value: `${(meta.missing_ratio * 100).toFixed(1)}%`,
              tint: meta.missing_ratio > 0 ? palette.danger : palette.success,
            },
            {
              label: 'Duplicates',
              value: `${dupRows}`,
              tint: dupRows > 0 ? palette.askColor : palette.success,
            },
            {
              label: 'Outliers',
              value: `${(meta.outlier_ratio * 100).toFixed(1)}%`,
              tint: meta.outlier_ratio > 0.01 ? palette.askColor : palette.color,
            },
          ].map((kpi) => (
            <div
              key={kpi.label}
              style={{ background: palette.idleSurface }}
              className="rounded-[10px] px-2 py-1.5 min-w-0"
            >
              <div style={{ color: palette.muted }} className="text-[9px] uppercase tracking-wide">
                {kpi.label}
              </div>
              <div
                style={{ color: kpi.tint ?? palette.color }}
                className="text-[11.5px] font-semibold tabular-nums truncate"
              >
                {kpi.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Feature Type Composition Stacked Bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px]">
          <span style={{ color: palette.muted }} className="font-semibold uppercase tracking-wider">
            Feature Mix
          </span>
          <span style={{ color: palette.muted }} className="tabular-nums">
            {totalTyped} features
          </span>
        </div>
        <div
          style={{ background: palette.idleSurface }}
          className="flex h-2.5 w-full rounded-full overflow-hidden gap-[1px]"
          role="img"
          aria-label={typeSegments.map((s) => `${s.label}: ${s.count}`).join(', ')}
        >
          {typeSegments.map((seg) => (
            <motion.div
              key={seg.key}
              initial={{ width: 0 }}
              animate={{ width: `${(seg.count / totalTyped) * 100}%` }}
              transition={{ duration: 0.4 }}
              style={{ background: seg.color }}
              title={`${seg.label}: ${seg.count}`}
              className="h-full"
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[9.5px]">
          {typeSegments.map((seg) => (
            <span key={seg.key} className="inline-flex items-center gap-1">
              <span
                style={{ background: seg.color }}
                className="w-2 h-2 rounded-full shrink-0"
              />
              <span style={{ color: palette.muted }}>{seg.label}</span>
              <span className="font-semibold tabular-nums">{seg.count}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Missingness Bars */}
      {missingCols.length > 0 && (
        <div className="space-y-1">
          <div style={{ color: palette.muted }} className="text-[10px] font-semibold uppercase tracking-wider">
            Missing Values by Column
          </div>
          {missingCols.map((m) => (
            <div
              key={m.column}
              className="grid grid-cols-[minmax(0,95px)_1fr_auto] items-center gap-2 text-[10.5px]"
            >
              <span className="truncate font-medium" title={m.column}>
                {m.column}
              </span>
              <div style={{ background: palette.idleSurface }} className="h-2 rounded-full overflow-hidden">
                <div
                  style={{
                    width: `${Math.max(4, Math.min(100, m.missing_pct))}%`,
                    background: m.missing_pct > 25 ? palette.danger : palette.askColor,
                  }}
                  className="h-full rounded-full"
                />
              </div>
              <span style={{ color: palette.muted }} className="tabular-nums text-[9.5px]">
                {m.missing_pct.toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Outlier Bars */}
      {outlierCols.length > 0 && (
        <div className="space-y-1">
          <div style={{ color: palette.muted }} className="text-[10px] font-semibold uppercase tracking-wider">
            Outliers (IQR)
          </div>
          {outlierCols.map((o) => (
            <div
              key={o.column}
              className="grid grid-cols-[minmax(0,95px)_1fr_auto] items-center gap-2 text-[10.5px]"
            >
              <span className="truncate font-medium" title={o.column}>
                {o.column}
              </span>
              <div style={{ background: palette.idleSurface }} className="h-2 rounded-full overflow-hidden">
                <div
                  style={{
                    width: `${Math.max(8, (o.outlier_count / maxOutliers) * 100)}%`,
                    background: palette.askColor,
                  }}
                  className="h-full rounded-full"
                />
              </div>
              <span style={{ color: palette.muted }} className="tabular-nums text-[9.5px]">
                {o.outlier_count}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Strong Correlations */}
      {correlations.length > 0 && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px]">
            <span style={{ color: palette.muted }} className="font-semibold uppercase tracking-wider">
              Top Correlations
            </span>
            <span style={{ color: palette.muted }} className="text-[9px]">
              |r| ≥ 0.5
            </span>
          </div>
          {correlations.map((c) => {
            const absR = Math.abs(c.pearson_r);
            const pos = c.pearson_r >= 0;
            const label = `${c.col_a} ↔ ${c.col_b}`;
            return (
              <div
                key={label}
                className="grid grid-cols-[minmax(0,125px)_1fr_auto] items-center gap-2 text-[10px]"
              >
                <span className="truncate" title={label}>
                  {label}
                </span>
                <div style={{ background: palette.idleSurface }} className="h-2 rounded-full overflow-hidden">
                  <div
                    style={{
                      width: `${Math.max(6, absR * 100)}%`,
                      background: pos ? '#6366f1' : '#f43f5e',
                    }}
                    className="h-full rounded-full"
                  />
                </div>
                <span
                  style={{ color: pos ? '#6366f1' : '#f43f5e' }}
                  className="tabular-nums font-semibold text-[9.5px]"
                >
                  {pos ? '+' : ''}
                  {c.pearson_r.toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Target Distribution */}
      {quality.target_summary && (
        <div className="pt-1 border-t" style={{ borderColor: palette.border }}>
          <TargetDistributionBlock target={quality.target_summary} palette={palette} />
        </div>
      )}

      {/* Status Chips */}
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {!hasIssues ? (
          <span
            style={{ color: palette.success, background: `${palette.success}15` }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-medium"
          >
            <CheckCircle2 size={10} /> Clean — no critical issues detected
          </span>
        ) : (
          <>
            <span
              style={{
                background: palette.idleSurface,
                color: meta.constant_col_count > 0 ? palette.askColor : palette.muted,
              }}
              className="px-2 py-0.5 rounded-full text-[9.5px] font-medium tabular-nums"
            >
              Constant: {meta.constant_col_count}
            </span>
            <span
              style={{
                background: palette.idleSurface,
                color: meta.high_cardinality_count > 0 ? palette.askColor : palette.muted,
              }}
              className="px-2 py-0.5 rounded-full text-[9.5px] font-medium tabular-nums"
            >
              High-card: {meta.high_cardinality_count}
            </span>
            <span
              style={{
                background: palette.idleSurface,
                color: casingCount > 0 ? palette.askColor : palette.muted,
              }}
              className="px-2 py-0.5 rounded-full text-[9.5px] font-medium tabular-nums"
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

  return (
    <div
      data-testid="visual-workflow-ranking"
      style={{ background: palette.background, borderColor: palette.border }}
      className="mt-2.5 rounded-[14px] border p-3 space-y-2.5 text-[11px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          style={{ color: palette.muted }}
          className="text-[10px] font-semibold uppercase tracking-wider"
        >
          Workflow Score Comparison
        </span>
        <div style={{ color: palette.muted }} className="flex items-center gap-2 text-[9px]">
          <span className="inline-flex items-center gap-1">
            <span style={{ background: palette.success }} className="w-2 h-2 rounded-sm" />
            Score
          </span>
          <span className="inline-flex items-center gap-1">
            <span style={{ background: palette.color }} className="w-0.5 h-2.5 rounded-full" />
            CV
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {workflows.map((wf, idx) => {
          const scorePct = clamp(wf.weighted_score * 100, 0, 100);
          const cvPct = clamp(wf.avg_cv_score * 100, 0, 100);
          const barColor =
            wf.validation.status === 'passed'
              ? palette.success
              : wf.validation.status === 'warnings'
                ? palette.askColor
                : palette.danger;
          return (
            <div key={wf.workflow_id} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold text-[10.5px]" title={wf.workflow_name}>
                  #{wf.rank} {wf.workflow_name}
                </span>
                <span style={{ color: barColor }} className="tabular-nums font-semibold text-[10px] shrink-0">
                  {scorePct.toFixed(1)}%
                </span>
              </div>
              <div
                style={{ background: palette.idleSurface }}
                className="relative h-2.5 rounded-full overflow-visible"
              >
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.max(4, scorePct)}%` }}
                  transition={{ duration: 0.4, delay: idx * 0.06 }}
                  style={{ background: barColor }}
                  className="h-full rounded-full"
                />
                <div
                  style={{ left: `${cvPct}%`, background: palette.color }}
                  title={`Avg CV: ${cvPct.toFixed(1)}% (${wf.primary_metric})`}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[2px] h-3.5 rounded-full opacity-80"
                />
              </div>
              <div
                style={{ color: palette.muted }}
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px]"
              >
                <span className="tabular-nums">
                  CV {cvPct.toFixed(1)}% ({wf.primary_metric})
                </span>
                <span>·</span>
                <span>{wf.steps.length} steps</span>
                <span>·</span>
                {wf.validation.leakage_safe ? (
                  <span style={{ color: palette.success }} className="inline-flex items-center gap-0.5 font-medium">
                    <ShieldCheck size={10} /> Leakage-safe
                  </span>
                ) : (
                  <span style={{ color: palette.danger }} className="inline-flex items-center gap-0.5 font-medium">
                    <XCircle size={10} /> Leakage risk
                  </span>
                )}
                {wf.validation.warnings_count > 0 && (
                  <span style={{ color: palette.askColor }} className="inline-flex items-center gap-0.5">
                    <AlertTriangle size={9.5} /> {wf.validation.warnings_count} warn
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const LEVEL_INDEX: Record<'Low' | 'Medium' | 'High', number> = {
  Low: 0,
  Medium: 1,
  High: 2,
};

const LevelMeter: React.FC<{
  level: 'Low' | 'Medium' | 'High';
  color: string;
  track: string;
  label: string;
}> = ({ level, color, track, label }) => {
  const filled = LEVEL_INDEX[level] + 1;
  return (
    <div className="flex items-center gap-1.5" title={`${label}: ${level}`}>
      <span className="text-[9px] uppercase tracking-wide opacity-70">{label}</span>
      <div className="flex gap-0.5">
        {[1, 2, 3].map((step) => (
          <span
            key={step}
            style={{ background: step <= filled ? color : track }}
            className="w-2.5 h-1.5 rounded-full"
          />
        ))}
      </div>
      <span className="text-[9.5px] font-medium">{level}</span>
    </div>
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

  // Map candidates onto a 3×3 Complexity × Interpretability SVG plot with cell jitter
  const cellCounts: Record<string, number> = {};
  const plotted = candidates.map((c, idx) => {
    const cx = LEVEL_INDEX[c.complexity];
    const cy = LEVEL_INDEX[c.interpretability];
    const key = `${cx}-${cy}`;
    const slot = cellCounts[key] ?? 0;
    cellCounts[key] = slot + 1;
    const offsetX = slot === 0 ? 0 : slot % 2 === 1 ? -14 : 14;
    const offsetY = slot < 2 ? 0 : 12;
    return {
      idx,
      candidate: c,
      x: 78 + cx * 84 + offsetX,
      y: 102 - cy * 38 + offsetY,
      color: getPinColor(idx),
    };
  });

  return (
    <div
      data-testid="visual-model-validation"
      style={{ background: palette.background, borderColor: palette.border }}
      className="mt-2.5 rounded-[14px] border p-3 space-y-3 text-[11px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span
          style={{ color: palette.muted }}
          className="text-[10px] font-semibold uppercase tracking-wider"
        >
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

      {/* 2D SVG Complexity × Interpretability Plot */}
      <div
        style={{ background: palette.idleSurface }}
        className="rounded-[12px] p-2 overflow-hidden"
      >
        <svg
          viewBox="0 0 296 138"
          className="w-full h-auto block"
          role="img"
          aria-label="Complexity versus interpretability map for recommended models"
        >
          {/* Ideal sweet spot highlight (Low/Medium complexity, Medium/High interpretability) */}
          <rect
            x="40"
            y="8"
            width="160"
            height="68"
            rx="8"
            fill={palette.success}
            fillOpacity="0.08"
          />
          <text x="46" y="18" fontSize="7.5" fill={palette.success} fontWeight="600">
            Interpretable zone
          </text>

          {/* Grid lines */}
          {[26, 64, 102].map((y) => (
            <line
              key={`h-${y}`}
              x1="36"
              y1={y}
              x2="288"
              y2={y}
              stroke={palette.border}
              strokeDasharray="3 3"
            />
          ))}
          {[78, 162, 246].map((x) => (
            <line
              key={`v-${x}`}
              x1={x}
              y1="12"
              x2={x}
              y2="116"
              stroke={palette.border}
              strokeDasharray="3 3"
            />
          ))}

          {/* Y axis labels */}
          <text x="30" y="29" textAnchor="end" fontSize="8" fill={palette.muted}>High</text>
          <text x="30" y="67" textAnchor="end" fontSize="8" fill={palette.muted}>Med</text>
          <text x="30" y="105" textAnchor="end" fontSize="8" fill={palette.muted}>Low</text>

          {/* X axis labels */}
          <text x="78" y="128" textAnchor="middle" fontSize="8" fill={palette.muted}>Low</text>
          <text x="162" y="128" textAnchor="middle" fontSize="8" fill={palette.muted}>Medium</text>
          <text x="246" y="128" textAnchor="middle" fontSize="8" fill={palette.muted}>High</text>
          <text x="162" y="137" textAnchor="middle" fontSize="7.5" fill={palette.muted} fontWeight="600">
            COMPLEXITY →
          </text>

          {/* Axis title rotated */}
          <text
            transform="translate(9 64) rotate(-90)"
            textAnchor="middle"
            fontSize="7"
            fill={palette.muted}
            fontWeight="600"
          >
            INTERPRET. ↑
          </text>

          {/* Model pins */}
          {plotted.map((p) => (
            <g key={p.candidate.name}>
              <title>
                {`${p.idx + 1}. ${p.candidate.name} — Complexity: ${p.candidate.complexity}, Interpretability: ${p.candidate.interpretability}`}
              </title>
              <circle cx={p.x} cy={p.y} r="10.5" fill={p.color} opacity="0.92" />
              <text
                x={p.x}
                y={p.y + 3.5}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="700"
                fill="#ffffff"
              >
                {p.idx + 1}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Candidate Breakdown List */}
      <div className="space-y-1.5">
        {candidates.map((c, idx) => {
          const pinColor = getPinColor(idx);
          return (
            <div
              key={c.name}
              style={{ borderColor: palette.border }}
              className="rounded-[10px] border px-2.5 py-2 space-y-1"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    style={{ background: pinColor }}
                    className="w-4 h-4 rounded-full text-white text-[9.5px] font-bold flex items-center justify-center shrink-0"
                  >
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-[11px] truncate" title={c.name}>
                    {c.name}
                  </span>
                </div>
                <span
                  style={{ background: palette.idleSurface, color: palette.muted }}
                  className="px-1.5 py-0.5 rounded text-[9px] shrink-0"
                >
                  {c.family}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-5">
                <LevelMeter
                  label="Comp"
                  level={c.complexity}
                  color={pinColor}
                  track={palette.idleSurface}
                />
                <LevelMeter
                  label="Interp"
                  level={c.interpretability}
                  color={palette.success}
                  track={palette.idleSurface}
                />
              </div>
              <div className="pl-5 text-[9.5px]" style={{ color: palette.muted }}>
                <span className="font-semibold" style={{ color: palette.color }}>
                  CV:{' '}
                </span>
                {c.validation}
              </div>
            </div>
          );
        })}
      </div>

      {/* Target distribution for validation intuition */}
      {target && (
        <div className="pt-1 border-t" style={{ borderColor: palette.border }}>
          <TargetDistributionBlock target={target} palette={palette} />
        </div>
      )}

      {onOpenRecommendations && (
        <div className="flex justify-end pt-0.5">
          <button
            type="button"
            onClick={onOpenRecommendations}
            style={{ background: palette.accent, color: palette.accentText }}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[10.5px] font-semibold transition-all active:scale-95"
          >
            <span>Open Model Recommendations</span>
            <ArrowRight size={11} />
          </button>
        </div>
      )}
    </div>
  );
};
