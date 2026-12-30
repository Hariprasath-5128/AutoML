import type { ComponentProps } from 'react';
import { ArrowRight, Check, CheckCircle2, History, Trash2, X } from 'lucide-react';
import type { NodeExecutionResult } from '../../../../core/api/client';
import { BranchTabs } from '../BranchTabs';
import { SplitTabs } from '../SplitTabs';
import { ResultsTable } from '../ResultsTable';
import { MergeWarningsBanner } from '../MergeWarningsBanner';
import { ValidationBanner, RunErrorBanner } from './IssueBanners';
import { useCanvasAssistStore } from '../../../../core/store/useCanvasAssistStore';

/** Which pane of the results panel is showing. */
export type ResultsPane = 'data' | 'issues' | 'steps' | 'logs';

interface DataPaneProps {
  hasResults: boolean;
  branchTabs: ComponentProps<typeof BranchTabs>;
  splitTabs: ComponentProps<typeof SplitTabs>;
  table: ComponentProps<typeof ResultsTable>;
}

/** Preserve the backend's branch and split order around the active table. */
export function DataPane({ hasResults, branchTabs, splitTabs, table }: DataPaneProps) {
  return (
    <div className="flex-1 overflow-hidden flex flex-col">
      {hasResults && branchTabs.branchLabels.length > 0 && (
        <BranchTabs {...branchTabs} />
      )}
      {hasResults && splitTabs.tabNames.length > 1 && (
        <SplitTabs {...splitTabs} />
      )}
      {hasResults ? (
        <ResultsTable {...table} />
      ) : (
        <p className="p-4 text-sm text-muted-foreground">
          Run a preview to see the resulting rows here.
        </p>
      )}
    </div>
  );
}

interface IssuesPaneProps extends ComponentProps<typeof ValidationBanner> {
  lastRunError: string | null;
  hasResults: boolean;
  issueCount: number;
  advisories: ComponentProps<typeof MergeWarningsBanner>;
}

/** Keep run errors, validation focus and branch advisories in the issues pane. */
export function IssuesPane({
  validationIssues,
  validationHeadingId,
  openIssue,
  lastRunError,
  hasResults,
  issueCount,
  advisories,
}: IssuesPaneProps) {
  const assistStatus = useCanvasAssistStore((s) => s.status);
  return (
    <div className="flex-1 overflow-y-auto">
      <ValidationBanner validationIssues={validationIssues} validationHeadingId={validationHeadingId} openIssue={openIssue} />
      <RunErrorBanner lastRunError={lastRunError} />
      {hasResults && advisories.mergeWarnings.length > 0 && <MergeWarningsBanner {...advisories} />}
      {issueCount === 0 && assistStatus === 'idle' && (
        <p className="p-4 text-sm text-muted-foreground">
          No validation issues, run errors, or merge advisories.
        </p>
      )}
    </div>
  );
}

interface StepsPaneProps {
  applied_steps: string[];
  status: string | undefined;
  nodeLabelMap: Record<string, string>;
  nodeResults?: Record<string, NodeExecutionResult> | undefined;
  onFocusStep?: ((stepId: string) => void) | undefined;
}

function formatStepDuration(sec: number | undefined): string | null {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec < 0) return null;
  if (sec < 1) return `${Math.round(sec * 1000)}ms`;
  return `${sec.toFixed(2)}s`;
}

function humanizeStepLabel(raw: string): string {
  // Turn PascalCase like "TrainTestSplitter" into "Train-Test Split" style words without breaking ids like "left-consumer".
  if (raw === 'TrainTestSplitter') return 'Train-Test Split';
  if (raw === 'Dataset Node') return 'Dataset';
  if (raw === 'Scale Numeric Features') return 'Scaling';
  if (/^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/.test(raw)) {
    return raw.replace(/([a-z])([A-Z])/g, '$1 $2');
  }
  return raw;
}

/** Failed runs retain their step count but do not show successful-step cards. */
export function StepsPane({
  applied_steps,
  status,
  nodeLabelMap,
  nodeResults,
  onFocusStep,
}: StepsPaneProps) {
  const totalSec = applied_steps.reduce((acc, step) => {
    const t = nodeResults?.[step]?.execution_time;
    return acc + (typeof t === 'number' && Number.isFinite(t) ? t : 0);
  }, 0);
  const hasAnyTiming = applied_steps.some(
    (step) => typeof nodeResults?.[step]?.execution_time === 'number',
  );

  return (
    <div className="flex-1 overflow-y-auto p-3.5">
      {applied_steps.length > 0 && status !== 'failed' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              {applied_steps.length} step{applied_steps.length === 1 ? '' : 's'} executed
            </span>
            {hasAnyTiming && (
              <span className="font-mono tabular-nums text-[11px]">
                Total: {formatStepDuration(totalSec)}
              </span>
            )}
          </div>

          <ol
            aria-label="Executed pipeline steps"
            className="flex flex-wrap items-center gap-2"
          >
            {applied_steps.map((step: string, index: number) => {
              const rawLabel = nodeLabelMap[step] ?? step;
              const displayLabel = humanizeStepLabel(rawLabel);
              const res = nodeResults?.[step];
              const dur = formatStepDuration(res?.execution_time);
              const rowsIn = res?.metrics?.rows_in;
              const rowsOut = res?.metrics?.rows_out;
              const hasRows =
                typeof rowsIn === 'number' && typeof rowsOut === 'number';
              const meta = [
                dur,
                hasRows ? `${rowsIn.toLocaleString()} → ${rowsOut.toLocaleString()} rows` : null,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <li key={step} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onFocusStep?.(step)}
                    className="group flex items-center gap-2.5 rounded-xl border border-border bg-white px-3 py-2 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-all hover:border-foreground/25 hover:bg-neutral-50 dark:bg-neutral-950 dark:hover:bg-neutral-900"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-[10.5px] font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium leading-tight text-foreground whitespace-nowrap">
                        {displayLabel}
                      </div>
                      {meta && (
                        <div className="mt-0.5 text-[10.5px] leading-tight text-muted-foreground font-mono tabular-nums whitespace-nowrap">
                          {meta}
                        </div>
                      )}
                    </div>
                  </button>
                  {index < applied_steps.length - 1 && (
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60"
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          No steps ran. Run a preview to see which nodes executed.
        </p>
      )}
    </div>
  );
}

function formatLogTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

/** Persistent Human Approval Log rendered inside Preview Results -> Logs. */
export function LogsPane() {
  const history = useCanvasAssistStore((s) => s.history);
  const clearHistory = useCanvasAssistStore((s) => s.clearHistory);

  if (history.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto p-4">
        <p className="text-sm text-muted-foreground">
          No AI Assist approval logs recorded yet. Decisions you allow or skip will remain here.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <History className="h-3.5 w-3.5" aria-hidden="true" />
          Human Approval Log · {history.length} recorded
        </span>
        <button
          type="button"
          onClick={clearHistory}
          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-destructive"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          Clear log
        </button>
      </div>

      <ul aria-label="AI Assist approval logs" className="space-y-2">
        {history.map((entry) => (
          <li
            key={entry.id}
            className="rounded-xl border border-border bg-neutral-50/70 p-3 dark:bg-neutral-900/50 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    entry.decision === 'applied'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-neutral-200 text-muted-foreground dark:bg-neutral-700'
                  }`}
                >
                  {entry.decision === 'applied' ? (
                    <Check className="h-2.5 w-2.5" aria-hidden="true" />
                  ) : (
                    <X className="h-2.5 w-2.5" aria-hidden="true" />
                  )}
                  {entry.decision === 'applied' ? 'Allowed' : 'Skipped'}
                </span>
                <span className="text-[11.5px] font-medium text-foreground truncate">
                  {entry.nodeLabel}
                </span>
                {entry.provider && (
                  <span className="rounded-full bg-white px-1.5 py-0.5 text-[9.5px] font-medium text-muted-foreground border border-border dark:bg-neutral-950">
                    {entry.provider === 'groq' ? 'Groq' : 'Rules'}
                  </span>
                )}
              </div>
              <span className="shrink-0 text-[10px] font-mono tabular-nums text-muted-foreground">
                {formatLogTimestamp(entry.timestamp)}
              </span>
            </div>
            <p className="text-[12px] font-medium text-foreground leading-snug">
              {entry.question}
            </p>
            {entry.reason && (
              <p className="text-[11px] text-muted-foreground leading-snug">
                {entry.reason}
              </p>
            )}
            {entry.previewLines.length > 0 && (
              <div className="rounded-lg border border-border bg-white px-2.5 py-1.5 font-mono text-[10.5px] text-foreground dark:bg-neutral-950 space-y-0.5 break-words">
                {entry.previewLines.map((line) => (
                  <div key={line}>{line}</div>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface PaneTabsProps {
  activePane: ResultsPane;
  setPane: (pane: ResultsPane) => void;
  issueCount: number;
  stepCount: number;
  logCount?: number | undefined;
}

interface PanelContentProps extends PaneTabsProps {
  data: DataPaneProps;
  issues: IssuesPaneProps;
  steps: StepsPaneProps;
}

/** Mount only the selected pane; its durable state belongs to ResultsPanel. */
export function PanelContent({
  activePane,
  setPane,
  issueCount,
  stepCount,
  logCount = 0,
  data,
  issues,
  steps,
}: PanelContentProps) {
  return (
    <div className="flex-1 overflow-hidden flex flex-col">
      <PaneTabs
        activePane={activePane}
        setPane={setPane}
        issueCount={issueCount}
        stepCount={stepCount}
        logCount={logCount}
      />
      {activePane === 'data' && <DataPane {...data} />}
      {activePane === 'issues' && <IssuesPane {...issues} />}
      {activePane === 'steps' && <StepsPane {...steps} />}
      {activePane === 'logs' && <LogsPane />}
    </div>
  );
}

/** Keep the stable data, issues, steps and approval logs navigation order. */
export function PaneTabs({ activePane, setPane, issueCount, stepCount, logCount = 0 }: PaneTabsProps) {
  const paneTabs: { id: ResultsPane; label: string; count?: number }[] = [
    { id: 'data', label: 'Data' },
    { id: 'issues', label: 'Issues', count: issueCount },
    { id: 'steps', label: 'Steps', count: stepCount },
    { id: 'logs', label: 'Approval logs', count: logCount },
  ];
  return (
    <div className="flex items-center gap-1 px-2 border-b bg-muted/5 shrink-0" role="tablist">
      {paneTabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={activePane === tab.id}
          onClick={() => setPane(tab.id)}
          className={`px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors ${
            activePane === tab.id
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          {tab.label}
          {tab.count ? (
            <span className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-muted text-muted-foreground">
              {tab.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
