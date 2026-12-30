import React, { useEffect, useMemo, useRef, useState } from 'react';

interface MarkdownMessageProps {
  content: string;
  animate?: boolean | undefined;
  /** Characters revealed per tick when streaming (default: 8 chars every 16ms ≈ smooth AI stream). */
  charsPerTick?: number | undefined;
  tickMs?: number | undefined;
  onProgress?: (() => void) | undefined;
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
function renderInline(text: string): React.ReactNode[] {
  // Strip stray trailing incomplete markers while streaming
  const cleaned = text.replace(/(\*\*|`|_)([^`*_]*)$/, (_m, _open, tail) =>
    tail.length < 24 && !tail.includes('\n') ? tail : _m,
  );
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
          {renderInline(token.slice(2, -2))}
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
    parts.push(cleaned.slice(last));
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
  charsPerTick = 8,
  tickMs = 16,
  onProgress,
}) => {
  const reduced = useReducedMotion();
  const shouldAnimate = animate && !reduced;
  const [visibleLen, setVisibleLen] = useState<number>(() => (shouldAnimate ? 0 : content.length));
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  useEffect(() => {
    if (!shouldAnimate) {
      setVisibleLen(content.length);
      return;
    }
    setVisibleLen(0);
    let current = 0;
    let tickCount = 0;
    const id = window.setInterval(() => {
      current = Math.min(content.length, current + charsPerTick);
      setVisibleLen(current);
      tickCount += 1;
      if (tickCount % 6 === 0 || current >= content.length) {
        onProgressRef.current?.();
      }
      if (current >= content.length) {
        window.clearInterval(id);
      }
    }, tickMs);
    return () => window.clearInterval(id);
  }, [content, shouldAnimate, charsPerTick, tickMs]);

  const shown = shouldAnimate ? content.slice(0, visibleLen) : content;
  const isStreaming = shouldAnimate && visibleLen < content.length;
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
              {renderInline(block.text)}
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
              <span className="flex-1 min-w-0">{renderInline(block.text)}</span>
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
              <span className="flex-1 min-w-0">{renderInline(block.text)}</span>
            </div>
          );
        }
        return (
          <p key={i} className="leading-[1.52]">
            {renderInline(block.text)}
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
