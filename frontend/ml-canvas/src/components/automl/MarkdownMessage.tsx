import React, { useEffect, useMemo, useRef, useState } from 'react';

interface MarkdownMessageProps {
  content: string;
  animate?: boolean | undefined;
  paused?: boolean | undefined;
  stopped?: boolean | undefined;
  /** Characters revealed per tick when streaming (default: 3 chars every 18ms ≈ smooth readable stream). */
  charsPerTick?: number | undefined;
  tickMs?: number | undefined;
  onProgress?: (() => void) | undefined;
  onComplete?: (() => void) | undefined;
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return reduced;
}

/** Parse inline **bold**, `code`, and *italic* into safe React nodes (no dangerouslySetInnerHTML). */
function renderInline(text: string, isStreaming = false): React.ReactNode[] {
  const cleaned = text;
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  const parts: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;

  while ((match = re.exec(cleaned)) !== null) {
    if (match.index > last) {
      parts.push(cleaned.slice(last, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold">
          {renderInline(token.slice(2, -2), false)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-black/[0.06] dark:bg-white/[0.12] font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    last = re.lastIndex;
  }

  if (last < cleaned.length) {
    let tail = cleaned.slice(last);
    if (isStreaming) {
      // Only hide an unclosed trailing markdown opener in the unmatched tail.
      tail = tail.replace(/(\*\*|`|_)([^`*_]*)$/, (_m, _open, rest: string) =>
        rest.length < 24 && !rest.includes('\n') ? rest : _m,
      );
    }
    if (tail) parts.push(tail);
  }
  return parts;
}

interface ParsedBlock {
  type: 'heading' | 'ul-item' | 'ol-item' | 'paragraph' | 'divider';
  text: string;
  level?: number;
  indent?: number;
  indexLabel?: string;
}

function parseBlocks(markdown: string): ParsedBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (/^-{3,}$/.test(trimmed)) {
      blocks.push({ type: 'divider', text: '' });
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading && heading[1] && heading[2]) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2].trim() });
      continue;
    }

    const leadingSpaces = raw.match(/^(\s*)/)?.[1]?.length ?? 0;
    const indent = leadingSpaces >= 3 ? 1 : 0;

    const ul = raw.match(/^\s*[-*]\s+(.+)$/);
    if (ul && ul[1]) {
      blocks.push({ type: 'ul-item', text: ul[1].trim(), indent });
      continue;
    }

    const ol = raw.match(/^\s*(\d+)[.)]\s+(.+)$/);
    if (ol && ol[1] && ol[2]) {
      blocks.push({ type: 'ol-item', indexLabel: ol[1], text: ol[2].trim(), indent });
      continue;
    }

    blocks.push({ type: 'paragraph', text: trimmed });
  }

  return blocks;
}

/** Safe Markdown renderer with smooth ChatGPT/Groq-style streaming reveal. */
export const MarkdownMessage: React.FC<MarkdownMessageProps> = ({
  content,
  animate = false,
  paused = false,
  stopped = false,
  charsPerTick = 3,
  tickMs = 18,
  onProgress,
  onComplete,
}) => {
  const reduced = useReducedMotion();
  const shouldAnimate = animate && !reduced;
  const [visibleLen, setVisibleLen] = useState<number>(() => (shouldAnimate ? 0 : content.length));
  const progressPosRef = useRef<number>(shouldAnimate ? 0 : content.length);
  const completedRef = useRef(false);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // Reset only when content or animation eligibility changes (never on pause/resume).
  useEffect(() => {
    completedRef.current = false;
    if (!shouldAnimate) {
      progressPosRef.current = content.length;
      setVisibleLen(content.length);
      if (animate && !stopped) {
        completedRef.current = true;
        onCompleteRef.current?.();
      }
      return;
    }
    if (!stopped) {
      progressPosRef.current = 0;
      setVisibleLen(0);
    }
  }, [content, animate, shouldAnimate, stopped]);

  // Drive ticking interval independently so pause/resume continues from the exact character.
  useEffect(() => {
    if (!shouldAnimate || paused || stopped) return;
    if (progressPosRef.current >= content.length) {
      if (!completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current?.();
      }
      return;
    }

    let tickCount = 0;
    const id = window.setInterval(() => {
      const next = Math.min(content.length, progressPosRef.current + charsPerTick);
      progressPosRef.current = next;
      setVisibleLen(next);
      tickCount += 1;
      if (tickCount % 4 === 0 || next >= content.length) {
        onProgressRef.current?.();
      }
      if (next >= content.length) {
        window.clearInterval(id);
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current?.();
        }
      }
    }, tickMs);
    return () => window.clearInterval(id);
  }, [content, shouldAnimate, paused, stopped, charsPerTick, tickMs]);

  const shown = shouldAnimate ? content.slice(0, visibleLen) : stopped ? content.slice(0, visibleLen) : content;
  const isStreaming = shouldAnimate && !stopped && visibleLen < content.length;
  const blocks = useMemo(() => parseBlocks(shown), [shown]);

  return (
    <div className="space-y-1.5 text-[12.5px] leading-[1.52] break-words">
      {blocks.map((block, i) => {
        if (block.type === 'divider') {
          return <hr key={i} className="my-2 border-border/60" />;
        }
        if (block.type === 'heading') {
          const sizeClass =
            block.level && block.level <= 2
              ? 'text-[13.5px] font-bold mt-2.5 first:mt-0'
              : 'text-[12.5px] font-semibold mt-2.5 first:mt-0';
          return (
            <div key={i} className={`${sizeClass} tracking-[-0.01em]`}>
              {renderInline(block.text, isStreaming && i === blocks.length - 1)}
            </div>
          );
        }
        if (block.type === 'ul-item') {
          return (
            <div
              key={i}
              className={`flex items-start gap-2 ${block.indent ? 'pl-4' : 'pl-1'}`}
            >
              <span
                aria-hidden="true"
                className={`mt-[7px] shrink-0 rounded-full ${
                  block.indent ? 'h-1 w-1 border border-current' : 'h-1.5 w-1.5 bg-current opacity-60'
                }`}
              />
              <span className="flex-1 min-w-0">{renderInline(block.text, isStreaming && i === blocks.length - 1)}</span>
            </div>
          );
        }
        if (block.type === 'ol-item') {
          return (
            <div
              key={i}
              className={`flex items-start gap-2 ${block.indent ? 'pl-4' : 'pl-1'}`}
            >
              <span className="shrink-0 font-semibold tabular-nums opacity-70 min-w-[14px]">
                {block.indexLabel}.
              </span>
              <span className="flex-1 min-w-0">{renderInline(block.text, isStreaming && i === blocks.length - 1)}</span>
            </div>
          );
        }
        return (
          <p key={i} className="leading-[1.52]">
            {renderInline(block.text, isStreaming && i === blocks.length - 1)}
          </p>
        );
      })}
      {isStreaming && (
        <span
          aria-hidden="true"
          className="inline-block h-3.5 w-1.5 ml-0.5 align-middle rounded-[1px] bg-current opacity-60 animate-pulse"
        />
      )}
    </div>
  );
};
