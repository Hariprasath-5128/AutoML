import { AlertTriangle, History, Sparkles, XCircle } from 'lucide-react';
import type { GraphValidationIssue } from '../../../../core/store/useGraphStore';
import { useCanvasAssistStore } from '../../../../core/store/useCanvasAssistStore';

interface ValidationBannerProps {
  validationIssues: GraphValidationIssue[];
  validationHeadingId: string;
  openIssue: (issue: GraphValidationIssue) => void;
}

/** Keep validation details outside the count-only live region. */
export function ValidationBanner({ validationIssues, validationHeadingId, openIssue }: ValidationBannerProps) {
  const startAssist = useCanvasAssistStore((s) => s.startAssist);
  const startAssistAll = useCanvasAssistStore((s) => s.startAssistAll);
  const openHistory = useCanvasAssistStore((s) => s.openHistory);
  const historyCount = useCanvasAssistStore((s) => s.history.length);
  const assistStatus = useCanvasAssistStore((s) => s.status);
  const isBusy = assistStatus === 'analyzing';

  return validationIssues.length > 0 && (
    <section
      className="m-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-100"
      aria-labelledby={validationHeadingId}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <p id={validationHeadingId} className="font-semibold">Validation issues</p>
              <p className="mt-0.5 text-xs text-red-700 dark:text-red-200">
                Fix one of the items below, then run preview again.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {historyCount > 0 && (
                <button
                  type="button"
                  onClick={openHistory}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-red-200 bg-white text-[11px] font-medium text-red-800 hover:bg-red-100/60 transition-colors dark:border-red-800/60 dark:bg-slate-900 dark:text-red-200"
                >
                  <History className="h-3 w-3" aria-hidden="true" />
                  Approval log ({historyCount})
                </button>
              )}
              {validationIssues.length > 1 && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void startAssistAll(validationIssues)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-foreground text-background text-[11px] font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  AI Assist all
                </button>
              )}
            </div>
          </div>
          {/* Only the count is announced: the list recomputes on every graph
              edit, so a live region around it would re-read every issue on
              each keystroke. */}
          <p className="sr-only" role="status" aria-atomic="true">
            {validationIssues.length === 1
              ? '1 validation issue blocking preview'
              : `${validationIssues.length} validation issues blocking preview`}
          </p>
          <ul className="mt-3 space-y-2">
            {validationIssues.map((issue) => (
              <li
                key={`${issue.nodeId}-${issue.category}-${issue.message}`}
                className="flex items-center gap-2 rounded-md border border-red-200 bg-white/80 pr-2.5 transition-colors hover:bg-red-50 dark:border-red-900/40 dark:bg-slate-950/30 dark:hover:bg-red-950/40"
              >
                <button
                  type="button"
                  onClick={() => openIssue(issue)}
                  className="min-w-0 flex-1 px-3 py-2 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide text-red-700 dark:text-red-300">
                    <span className="rounded bg-red-100 px-1.5 py-0.5 dark:bg-red-950/50">{issue.category}</span>
                    <span className="font-semibold normal-case tracking-normal">{issue.nodeLabel}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-800 dark:text-slate-100">{issue.message}</p>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void startAssist(issue)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-red-200 bg-white text-[11px] font-semibold text-red-800 shadow-sm hover:bg-red-100/70 transition-colors disabled:opacity-50 shrink-0 dark:border-red-800/60 dark:bg-slate-900 dark:text-red-200 dark:hover:bg-red-950/60"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  AI Assist
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );


}

/** Announce the last failed preview independently of graph validation. */
export function RunErrorBanner({ lastRunError }: { lastRunError: string | null }) {
  return lastRunError && (
    <section
      className="m-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-100"
      role="alert"
      aria-atomic="true"
    >
      <div className="flex items-start gap-2">
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold">Last preview run failed</p>
          <p className="mt-0.5 text-sm text-slate-800 dark:text-slate-100">{lastRunError}</p>
        </div>
      </div>
    </section>
  );

}
