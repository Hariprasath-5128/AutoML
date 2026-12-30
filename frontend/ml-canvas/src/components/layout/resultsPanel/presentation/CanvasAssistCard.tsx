import { Check, Loader2, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useCanvasAssistStore } from '../../../../core/store/useCanvasAssistStore';

/**
 * Inline permission-gated AI Assist runner inside Preview Results → Issues.
 * Asks explicit Allow / Not now permission before executing each canvas action.
 */
export function CanvasAssistCard() {
  const status = useCanvasAssistStore((s) => s.status);
  const summary = useCanvasAssistStore((s) => s.summary);
  const provider = useCanvasAssistStore((s) => s.provider);
  const actions = useCanvasAssistStore((s) => s.actions);
  const currentIndex = useCanvasAssistStore((s) => s.currentIndex);
  const log = useCanvasAssistStore((s) => s.log);
  const error = useCanvasAssistStore((s) => s.error);
  const activeIssueLabel = useCanvasAssistStore((s) => s.activeIssueLabel);
  const allowCurrent = useCanvasAssistStore((s) => s.allowCurrent);
  const skipCurrent = useCanvasAssistStore((s) => s.skipCurrent);
  const reset = useCanvasAssistStore((s) => s.reset);

  if (status === 'idle') return null;

  const currentAction = status === 'asking' ? actions[currentIndex] : undefined;
  const appliedCount = log.filter((e) => e.decision === 'applied').length;
  const skippedCount = log.filter((e) => e.decision === 'skipped').length;

  return (
    <section
      aria-label="AI Assist"
      className={`m-3 rounded-xl border p-3 text-sm shadow-sm transition-colors ${
        status === 'asking'
          ? 'border-amber-200 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/25'
          : status === 'done'
            ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/25'
            : status === 'error'
              ? 'border-red-200 bg-red-50/70 dark:border-red-800/70 dark:bg-red-950/25'
              : 'border-border bg-card'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {status === 'analyzing' ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
          ) : status === 'asking' ? (
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          ) : status === 'done' ? (
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Check className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
          ) : (
            <Sparkles className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[12.5px] font-semibold text-foreground">
                {status === 'analyzing'
                  ? `AI Assist · Analyzing ${activeIssueLabel}`
                  : status === 'asking'
                    ? `Permission required · ${currentIndex + 1} of ${actions.length}`
                    : status === 'done'
                      ? `Finished · ${appliedCount} applied${skippedCount ? `, ${skippedCount} skipped` : ''}`
                      : 'AI Assist failed'}
              </span>
              {provider && (
                <span className="rounded-full border border-border bg-background/80 px-1.5 py-0.5 text-[9.5px] font-medium text-muted-foreground">
                  {provider === 'groq' ? 'Groq' : 'Fallback'}
                </span>
              )}
            </div>
            {summary && status !== 'error' && (
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">{summary}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={reset}
          aria-label="Close AI Assist"
          className="h-6 w-6 rounded-md flex items-center justify-center text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Completed action log */}
      {log.length > 0 && (
        <ul className="mt-2.5 space-y-1 border-t border-border/60 pt-2">
          {log.map((entry) => (
            <li
              key={entry.action.action_id}
              className="flex items-center justify-between gap-2 text-[11.5px]"
            >
              <span className="flex items-center gap-1.5 min-w-0 text-foreground/90">
                {entry.decision === 'applied' ? (
                  <Check className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <X className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span className="truncate">{entry.action.title}</span>
              </span>
              <span className="shrink-0 text-[10.5px] text-muted-foreground capitalize">
                {entry.decision}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Current action asking permission */}
      {currentAction && (
        <div className="mt-2.5 rounded-lg border border-amber-200/80 bg-white/90 p-2.5 dark:border-amber-800/60 dark:bg-slate-900/80">
          <p className="text-[12.5px] font-semibold text-foreground">{currentAction.question}</p>
          <p className="mt-0.5 text-[11.5px] text-muted-foreground leading-snug">
            {currentAction.reason}
          </p>
          {currentAction.preview_lines.length > 0 && (
            <div className="mt-2 rounded-md border border-border/80 bg-muted/40 px-2.5 py-1.5 font-mono text-[10.5px] text-foreground/90 space-y-0.5 break-words">
              {currentAction.preview_lines.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          )}
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={allowCurrent}
              className="inline-flex items-center gap-1 h-7 px-3 rounded-lg bg-foreground text-background text-[11.5px] font-semibold hover:opacity-90 transition-opacity"
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              Allow
            </button>
            <button
              type="button"
              onClick={skipCurrent}
              className="inline-flex items-center gap-1 h-7 px-3 rounded-lg border border-border bg-background text-foreground text-[11.5px] font-medium hover:bg-muted transition-colors"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Not now
            </button>
          </div>
        </div>
      )}

      {/* Error */}
      {status === 'error' && error && (
        <p className="mt-2 text-[12px] text-red-700 dark:text-red-300">{error}</p>
      )}

      {/* Done footer */}
      {status === 'done' && (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            onClick={reset}
            className="h-7 px-3 rounded-lg bg-foreground text-background text-[11.5px] font-semibold hover:opacity-90 transition-opacity"
          >
            Done
          </button>
        </div>
      )}
    </section>
  );
}
