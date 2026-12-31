import { useState } from 'react';
import type { NodeProps } from '@xyflow/react';
import type { NodeDefinition } from '../../../core/types/nodes';
import type { NodeExecutionResult } from '../../../core/api/client';
import type { NodePresentation } from './useNodePresentation';
import type { NodePerformance } from './nodePerformance';
import { AlertCircle, AlertTriangle, X, CheckCircle2, XCircle, Timer, Zap, HardDrive } from 'lucide-react';
import { LeakageIssuePopover } from '../LeakageIssuePopover';

export function UnknownNode({ definitionType }: { definitionType: string }) {
  return (
    <div className="p-4 border-2 border-destructive bg-destructive/10 rounded-md min-w-[150px]">
      <div className="flex items-center gap-2 text-destructive">
        <AlertCircle size={16} />
        <span className="text-sm font-bold">Unknown Node</span>
      </div>
      <div className="text-xs mt-1">Type: {definitionType}</div>
    </div>
  );
}

export function NodeDeleteButton({ readOnly, selected, onDelete }: {
  readOnly: boolean; selected: NodeProps['selected']; onDelete: (event: React.MouseEvent) => void;
}) {
  return (<>
    {!readOnly && (
      <button
        onClick={onDelete}
        aria-label="Remove node"
        title="Remove node"
        className={`absolute -top-2 -right-2 z-10 flex items-center justify-center w-6 h-6 rounded-full bg-background border border-border shadow-sm text-muted-foreground hover:bg-destructive hover:text-destructive-foreground hover:border-destructive transition-all ${selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
          }`}
      >
        <X size={12} />
      </button>
    )}
  </>);
}

function RunStatus({ nodeResult }: { nodeResult: NodeExecutionResult | undefined }) {
  return (<>
    {nodeResult && (
      <span
        title={nodeResult.status === 'success'
          ? 'Last run: success'
          : `Last run failed: Check Notifications or Error Page for details.`
        }
        aria-label={nodeResult.status === 'success' ? 'Last run: success' : 'Last run: failed'}
        className={`flex items-center justify-center w-5 h-5 rounded-full border shadow-sm ${nodeResult.status === 'success'
            ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/40 dark:text-green-400 dark:border-green-900'
            : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-400 dark:border-red-900'
          }`}
      >
        {nodeResult.status === 'success' ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
      </span>
    )}
  </>);
}

function WarningBadgeTooltip({
  tone,
  heading,
  message,
  ariaLabel,
  icon,
}: {
  tone: 'error' | 'warning';
  heading: string;
  message: string;
  ariaLabel: string;
  icon: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const badgeTone =
    tone === 'error'
      ? 'bg-red-50 text-red-600 border-red-200 dark:bg-red-900/40 dark:text-red-400 dark:border-red-900'
      : 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-900/40 dark:text-amber-400 dark:border-amber-800';
  const tagTone =
    tone === 'error'
      ? 'bg-red-50 text-red-700 dark:bg-red-900/50 dark:text-red-300'
      : 'bg-amber-50 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300';
  const cardBorder =
    tone === 'error'
      ? 'border-red-200/90 dark:border-red-900/80'
      : 'border-amber-200/90 dark:border-amber-800/80';

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        aria-label={ariaLabel}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        className={`flex items-center justify-center w-5 h-5 rounded-full border shadow-sm cursor-help focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${badgeTone}`}
      >
        {icon}
      </button>
      {open && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute bottom-full left-0 mb-2 z-50 w-max max-w-[260px] rounded-xl border bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm px-3 py-2 shadow-lg text-left ${cardBorder}`}
        >
          <span className="flex items-center gap-1.5 mb-1">
            <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${tagTone}`}>
              {heading}
            </span>
          </span>
          <span className="block text-[11.5px] leading-snug text-slate-700 dark:text-slate-200 whitespace-pre-line break-words">
            {message}
          </span>
          <span
            aria-hidden="true"
            className={`absolute left-1.5 -bottom-[5px] h-2 w-2 rotate-45 border-r border-b bg-white dark:bg-slate-900 ${cardBorder}`}
          />
        </span>
      )}
    </span>
  );
}

function ConfigurationStatus({ schema, validation }: Pick<NodePresentation, 'schema' | 'validation'>) {
  const { validationMessage } = validation;
  const { hasBrokenRefs, brokenRefs, brokenRefTooltip } = schema;
  if (validationMessage) return (
    <WarningBadgeTooltip
      tone="error"
      heading="Configuration"
      message={validationMessage}
      ariaLabel={`Configuration issue: ${validationMessage}`}
      icon={<AlertCircle size={11} />}
    />
  );
  if (!hasBrokenRefs) return null;
  const count = brokenRefs?.length ?? 0;
  const mismatchMessage =
    brokenRefTooltip ??
    `${count} column${count > 1 ? 's' : ''} not found in upstream output.`;
  return (
    <WarningBadgeTooltip
      tone="warning"
      heading="Column mismatch"
      message={mismatchMessage}
      ariaLabel={`Column mismatch: ${count} column${count > 1 ? 's' : ''} not found in upstream output`}
      icon={<AlertTriangle size={11} />}
    />
  );
}

export function NodeStatus({ definition, leakage, execution, schema, validation }:
  Pick<NodePresentation, 'leakage' | 'execution' | 'schema' | 'validation'> & { definition: NodeDefinition<unknown> }) {
  const { leakageSeverity, leakageIssues, openGuide } = leakage;
  const { nodeResult } = execution;
  const { validationMessage } = validation;
  const { hasBrokenRefs } = schema;
  return (<>
    {(leakageSeverity || nodeResult || validationMessage || hasBrokenRefs) && (
      <div className="absolute -top-2 -left-2 z-20 hover:z-50 focus-within:z-50 flex items-center gap-1">
        {leakageSeverity && <LeakageIssuePopover issues={leakageIssues} subject={definition.label} openGuide={openGuide} compact />}
        <RunStatus nodeResult={nodeResult} />
        <ConfigurationStatus schema={schema} validation={validation} />
      </div>
    )}
  </>);
}

export function NodePerformanceFooter({ perf }: { perf: NodePerformance }) {
  const { perfOverlayEnabled, perfTelemetry } = perf;
  return (<>
    {perfOverlayEnabled && perfTelemetry && (
      <div className="flex flex-row items-center justify-between gap-3 px-3 py-1.5 border-t border-border bg-muted/30 text-[9.5px] text-muted-foreground font-mono rounded-b-lg">
        <div className="flex flex-row items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1 truncate tabular-nums" title="Wall-clock time">
            <Timer size={10} className="shrink-0 opacity-75" aria-hidden="true" />
            <span>{perfTelemetry.durStr}</span>
          </span>
          {perfTelemetry.fitStr && (
            <span className="inline-flex items-center gap-1 truncate tabular-nums" title="Core fit time">
              <Zap size={10} className="shrink-0 text-amber-500" aria-hidden="true" />
              <span>{perfTelemetry.fitStr}</span>
            </span>
          )}
        </div>
        {perfTelemetry.memMB !== null && (
          <span className="inline-flex items-center gap-1 shrink-0 font-semibold tabular-nums" title="Peak Memory">
            <HardDrive size={10} className="shrink-0 opacity-75" aria-hidden="true" />
            <span>{perfTelemetry.memMB.toFixed(1)}MB</span>
          </span>
        )}
      </div>
    )}
  </>);
}
