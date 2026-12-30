import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Check, Loader2, ShieldCheck, X } from 'lucide-react';
import { useCanvasAssistStore } from '../../../../core/store/useCanvasAssistStore';

/**
 * Inline permission-gated AI Assist approval card styled in the exact same
 * crisp AIChatCard language (rounded-[24px] surface, soft multi-layer shadow,
 * bordered header, rounded-[18px] inner action tray, solid dark primary pill).
 */
export function CanvasAssistCard() {
  const cardRef = useRef<HTMLElement | null>(null);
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

  useEffect(() => {
    if (status !== 'idle') {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [status, currentIndex]);

  if (status === 'idle') return null;

  const currentAction = status === 'asking' ? actions[currentIndex] : undefined;
  const appliedCount = log.filter((e) => e.decision === 'applied').length;
  const skippedCount = log.filter((e) => e.decision === 'skipped').length;

  const heading =
    status === 'analyzing'
      ? `Analyzing ${activeIssueLabel}`
      : status === 'asking'
        ? `Approval needed · ${currentIndex + 1} of ${actions.length}`
        : status === 'done'
          ? `Done · ${appliedCount} applied${skippedCount ? `, ${skippedCount} skipped` : ''}`
          : 'Could not prepare fix';

  const subtitle =
    status === 'error'
      ? error || 'Something went wrong while preparing canvas actions.'
      : summary || 'Review each action before applying it to your canvas.';

  return (
    <motion.section
      ref={cardRef}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      aria-label="AI Assist"
      className="m-3 rounded-[24px] bg-white shadow-[0_0_16.4px_1px_rgba(10,10,10,0.05),0_1px_3px_0_rgba(0,0,0,0.1),0_1px_2px_-1px_rgba(0,0,0,0.1)] dark:bg-neutral-950 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_1px_3px_0_rgba(0,0,0,0.5)] overflow-hidden"
    >
      {/* Header matching AIChatCard */}
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 pb-3.5 pt-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-neutral-100 text-foreground dark:bg-neutral-900">
            {status === 'analyzing' ? (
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
              {provider && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground dark:bg-neutral-900">
                  {provider === 'groq' ? 'Groq' : 'Rules'}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <motion.button
          type="button"
          onClick={reset}
          whileTap={{ scale: 0.9 }}
          aria-label="Close AI Assist"
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[18px] border border-border bg-white text-muted-foreground transition-colors hover:text-foreground dark:bg-neutral-950"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </motion.button>
      </div>

      {/* Body */}
      <div className="px-5 py-4 space-y-3">
        {/* Completed action log */}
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
                  {entry.decision}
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
          <div className="flex justify-end">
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
      </div>
    </motion.section>
  );
}
