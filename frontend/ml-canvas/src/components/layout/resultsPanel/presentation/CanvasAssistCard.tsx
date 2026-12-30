import { motion } from 'framer-motion';
import { Check, History, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';
import { useCanvasAssistStore } from '../../../../core/store/useCanvasAssistStore';

function formatTimestamp(iso: string): string {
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

/**
 * Floating permission-gated AI Assist approval popup & persistent Human
 * Approval Log styled in the AIChatCard format.
 */
export function CanvasAssistCard() {
  const status = useCanvasAssistStore((s) => s.status);
  const summary = useCanvasAssistStore((s) => s.summary);
  const provider = useCanvasAssistStore((s) => s.provider);
  const actions = useCanvasAssistStore((s) => s.actions);
  const currentIndex = useCanvasAssistStore((s) => s.currentIndex);
  const log = useCanvasAssistStore((s) => s.log);
  const history = useCanvasAssistStore((s) => s.history);
  const historyOpen = useCanvasAssistStore((s) => s.historyOpen);
  const error = useCanvasAssistStore((s) => s.error);
  const activeIssueLabel = useCanvasAssistStore((s) => s.activeIssueLabel);
  const allowCurrent = useCanvasAssistStore((s) => s.allowCurrent);
  const skipCurrent = useCanvasAssistStore((s) => s.skipCurrent);
  const openHistory = useCanvasAssistStore((s) => s.openHistory);
  const closeHistory = useCanvasAssistStore((s) => s.closeHistory);
  const clearHistory = useCanvasAssistStore((s) => s.clearHistory);
  const reset = useCanvasAssistStore((s) => s.reset);

  if (status === 'idle' && !historyOpen) return null;

  const currentAction = status === 'asking' ? actions[currentIndex] : undefined;
  const appliedCount = log.filter((e) => e.decision === 'applied').length;
  const skippedCount = log.filter((e) => e.decision === 'skipped').length;

  const heading = historyOpen
    ? 'Human Approval Log'
    : status === 'analyzing'
      ? `Analyzing ${activeIssueLabel}`
      : status === 'asking'
        ? `Approval needed · ${currentIndex + 1} of ${actions.length}`
        : status === 'done'
          ? `Done · ${appliedCount} applied${skippedCount ? `, ${skippedCount} skipped` : ''}`
          : 'Could not prepare fix';

  const subtitle = historyOpen
    ? `${history.length} recorded decision${history.length === 1 ? '' : 's'} across sessions`
    : status === 'error'
      ? error || 'Something went wrong while preparing canvas actions.'
      : summary || 'Review each action before applying it to your canvas.';

  return (
    <motion.section
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      role="dialog"
      aria-label={historyOpen ? 'Human Approval Log' : 'AI Assist'}
      className="fixed bottom-20 right-5 z-50 w-[min(410px,calc(100vw-2rem))] max-h-[calc(100vh-8rem)] flex flex-col rounded-[24px] bg-white shadow-[0_0_16.4px_1px_rgba(10,10,10,0.08),0_8px_24px_rgba(0,0,0,0.12),0_1px_2px_-1px_rgba(0,0,0,0.08)] dark:bg-neutral-950 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_8px_28px_rgba(0,0,0,0.55)] overflow-hidden"
    >
      {/* Header matching AIChatCard */}
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 pb-3.5 pt-4 shrink-0">
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-neutral-100 text-foreground dark:bg-neutral-900">
            {historyOpen ? (
              <History className="h-4 w-4" aria-hidden="true" />
            ) : status === 'analyzing' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : status === 'done' ? (
              <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[15px] font-medium leading-6 text-foreground tracking-[-0.01em]">
                {heading}
              </h3>
              {!historyOpen && provider && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground dark:bg-neutral-900">
                  {provider === 'groq' ? 'Groq' : 'Rules'}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[12.5px] leading-5 text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {historyOpen ? (
            <>
              {history.length > 0 && (
                <motion.button
                  type="button"
                  onClick={clearHistory}
                  whileTap={{ scale: 0.9 }}
                  aria-label="Clear approval log"
                  title="Clear log"
                  className="flex h-[30px] w-[30px] items-center justify-center rounded-[18px] border border-border bg-white text-muted-foreground transition-colors hover:text-destructive dark:bg-neutral-950"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </motion.button>
              )}
              <motion.button
                type="button"
                onClick={closeHistory}
                whileTap={{ scale: 0.9 }}
                aria-label="Close approval log"
                className="flex h-[30px] w-[30px] items-center justify-center rounded-[18px] border border-border bg-white text-muted-foreground transition-colors hover:text-foreground dark:bg-neutral-950"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </motion.button>
            </>
          ) : (
            <>
              <motion.button
                type="button"
                onClick={openHistory}
                whileTap={{ scale: 0.92 }}
                aria-label="View approval log"
                title="Approval log"
                className="inline-flex h-[30px] items-center gap-1 rounded-[18px] border border-border bg-white px-2.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground dark:bg-neutral-950"
              >
                <History className="h-3 w-3" aria-hidden="true" />
                {history.length > 0 && <span className="tabular-nums">{history.length}</span>}
              </motion.button>
              <motion.button
                type="button"
                onClick={reset}
                whileTap={{ scale: 0.9 }}
                aria-label="Close AI Assist"
                className="flex h-[30px] w-[30px] items-center justify-center rounded-[18px] border border-border bg-white text-muted-foreground transition-colors hover:text-foreground dark:bg-neutral-950"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </motion.button>
            </>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        {historyOpen ? (
          history.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              No approval requests recorded yet.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {history.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-[16px] bg-neutral-200/45 p-3 dark:bg-neutral-800/50 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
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
                      <span className="text-[11px] font-medium text-foreground truncate">
                        {entry.nodeLabel}
                      </span>
                      {entry.provider && (
                        <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[9.5px] font-medium text-muted-foreground dark:bg-neutral-900">
                          {entry.provider === 'groq' ? 'Groq' : 'Rules'}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-[10px] font-mono tabular-nums text-muted-foreground">
                      {formatTimestamp(entry.timestamp)}
                    </span>
                  </div>
                  <p className="text-[12.5px] font-medium text-foreground leading-snug">
                    {entry.question}
                  </p>
                  {entry.previewLines.length > 0 && (
                    <div className="rounded-[10px] bg-white px-2.5 py-1.5 font-mono text-[11px] text-foreground dark:bg-neutral-950 space-y-0.5 break-words">
                      {entry.previewLines.map((line) => (
                        <div key={line}>{line}</div>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : (
          <>
            {/* Completed action log for current session */}
            {log.length > 0 && (
              <ul className="space-y-1.5">
                {log.map((entry) => (
                  <li
                    key={entry.action.action_id}
                    className="flex items-center justify-between gap-2 rounded-[12px] bg-neutral-100/70 px-3 py-2 text-[12.5px] dark:bg-neutral-900/70"
                  >
                    <span className="flex items-center gap-2 min-w-0 text-foreground">
                      {entry.decision === 'applied' ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <X className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      )}
                      <span className="truncate font-medium">{entry.action.title}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-medium text-muted-foreground capitalize">
                      {entry.decision === 'applied' ? 'Allowed' : 'Skipped'}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {/* Active approval tray matching AIChatCard composer tray */}
            {currentAction && (
              <div className="rounded-[18px] bg-neutral-200/50 p-4 dark:bg-neutral-800/50">
                <p className="text-[14px] font-medium leading-5 tracking-[-0.01em] text-foreground">
                  {currentAction.question}
                </p>
                <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                  {currentAction.reason}
                </p>
                {currentAction.preview_lines.length > 0 && (
                  <div className="mt-3 rounded-[12px] bg-white px-3 py-2 font-mono text-[11.5px] text-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:bg-neutral-950 space-y-0.5 break-words">
                    {currentAction.preview_lines.map((line) => (
                      <div key={line}>{line}</div>
                    ))}
                  </div>
                )}
                <div className="mt-3.5 flex items-center justify-end gap-2">
                  <motion.button
                    type="button"
                    onClick={skipCurrent}
                    whileTap={{ scale: 0.94 }}
                    className="inline-flex h-[32px] items-center justify-center rounded-[18px] border border-border bg-white px-3.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-neutral-50 dark:bg-neutral-950 dark:hover:bg-neutral-900"
                  >
                    Not now
                  </motion.button>
                  <motion.button
                    type="button"
                    onClick={allowCurrent}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.94 }}
                    className="inline-flex h-[32px] items-center justify-center gap-1.5 rounded-[18px] bg-black px-4 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 dark:bg-white dark:text-neutral-950"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Allow
                  </motion.button>
                </div>
              </div>
            )}

            {/* Done footer */}
            {status === 'done' && (
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={openHistory}
                  className="inline-flex h-[32px] items-center gap-1.5 rounded-[18px] px-2.5 text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  View full log
                </button>
                <motion.button
                  type="button"
                  onClick={reset}
                  whileTap={{ scale: 0.94 }}
                  className="inline-flex h-[32px] items-center justify-center rounded-[18px] bg-black px-4 text-[12.5px] font-medium text-white hover:opacity-90 dark:bg-white dark:text-neutral-950"
                >
                  Done
                </motion.button>
              </div>
            )}
          </>
        )}
      </div>
    </motion.section>
  );
}
