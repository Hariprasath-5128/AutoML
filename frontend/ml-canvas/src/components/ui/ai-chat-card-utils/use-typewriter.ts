import * as React from 'react';

export type TypewriterPhase = 'typing' | 'holding' | 'deleting' | 'gap';

export interface UseTypewriterOptions {
  typeMs?: number;
  deleteMs?: number;
  holdMs?: number;
  gapMs?: number;
  enabled?: boolean;
}

/** Loops smoothly through example prompts with typing, holding, deleting, and gap phases. */
export function useTypewriter(
  prompts: string[],
  {
    typeMs = 48,
    deleteMs = 14,
    holdMs = 3400,
    gapMs = 900,
    enabled = true,
  }: UseTypewriterOptions = {},
): { text: string; phase: TypewriterPhase } {
  const [promptIndex, setPromptIndex] = React.useState(0);
  const [text, setText] = React.useState('');
  const [phase, setPhase] = React.useState<TypewriterPhase>('typing');

  React.useEffect(() => {
    if (!enabled || prompts.length === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const current = prompts[promptIndex % prompts.length] ?? '';

    if (prefersReduced) {
      setText(current);
      setPhase('holding');
      return;
    }

    let timeout = 0;

    if (phase === 'typing') {
      if (text.length < current.length) {
        timeout = window.setTimeout(() => {
          setText(current.slice(0, text.length + 1));
        }, typeMs);
      } else {
        timeout = window.setTimeout(() => setPhase('holding'), 0);
      }
    } else if (phase === 'holding') {
      timeout = window.setTimeout(() => setPhase('deleting'), holdMs);
    } else if (phase === 'deleting') {
      if (text.length > 0) {
        timeout = window.setTimeout(() => {
          setText(current.slice(0, text.length - 1));
        }, deleteMs);
      } else {
        timeout = window.setTimeout(() => setPhase('gap'), 0);
      }
    } else {
      timeout = window.setTimeout(() => {
        setPromptIndex((prev) => (prev + 1) % prompts.length);
        setPhase('typing');
      }, gapMs);
    }

    return () => window.clearTimeout(timeout);
  }, [enabled, prompts, promptIndex, text, phase, typeMs, deleteMs, holdMs, gapMs]);

  return { text, phase };
}
