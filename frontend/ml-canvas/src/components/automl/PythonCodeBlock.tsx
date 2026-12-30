import React, { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface PythonCodeBlockProps {
  code: string;
  filename: string;
  maxHeightClass?: string | undefined;
}

type TokenKind =
  | 'comment'
  | 'string'
  | 'keyword'
  | 'builtin'
  | 'number'
  | 'call'
  | 'const'
  | 'operator'
  | 'plain';

interface Token {
  kind: TokenKind;
  value: string;
}

const KEYWORDS = new Set([
  'import',
  'from',
  'as',
  'def',
  'class',
  'return',
  'if',
  'elif',
  'else',
  'for',
  'while',
  'in',
  'not',
  'and',
  'or',
  'is',
  'with',
  'try',
  'except',
  'finally',
  'raise',
  'pass',
  'break',
  'continue',
  'lambda',
  'yield',
  'global',
  'nonlocal',
  'assert',
  'del',
  'async',
  'await',
]);

const CONSTANTS = new Set(['True', 'False', 'None']);

const BUILTINS = new Set([
  'print',
  'len',
  'range',
  'list',
  'dict',
  'set',
  'tuple',
  'str',
  'int',
  'float',
  'bool',
  'enumerate',
  'zip',
  'sorted',
  'min',
  'max',
  'sum',
  'round',
  'abs',
  'isinstance',
  'type',
  'open',
]);

// Single-pass safe Python tokenizer — rendered as React spans (no dangerouslySetInnerHTML).
const PYTHON_TOKEN_RE =
  /(#[^\n]*)|([rRbBuUfF]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'))|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|([=+\-*/%<>!&|^~]+|[()[\]{}:.,;@])/g;

function tokenizePython(code: string): Token[][] {
  const lines: Token[][] = [];
  let current: Token[] = [];

  const pushChunk = (kind: TokenKind, text: string) => {
    const parts = text.split('\n');
    parts.forEach((part, idx) => {
      if (part.length > 0) current.push({ kind, value: part });
      if (idx < parts.length - 1) {
        lines.push(current);
        current = [];
      }
    });
  };

  let lastIndex = 0;
  PYTHON_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = PYTHON_TOKEN_RE.exec(code)) !== null) {
    if (match.index > lastIndex) {
      pushChunk('plain', code.slice(lastIndex, match.index));
    }

    const [full, comment, str, num, ident, op] = match;
    if (comment) {
      pushChunk('comment', comment);
    } else if (str) {
      pushChunk('string', str);
    } else if (num) {
      pushChunk('number', num);
    } else if (ident) {
      if (CONSTANTS.has(ident)) {
        pushChunk('const', ident);
      } else if (KEYWORDS.has(ident)) {
        pushChunk('keyword', ident);
      } else if (BUILTINS.has(ident)) {
        pushChunk('builtin', ident);
      } else {
        const after = code.slice(PYTHON_TOKEN_RE.lastIndex);
        if (after.startsWith('(')) {
          pushChunk('call', ident);
        } else {
          pushChunk('plain', ident);
        }
      }
    } else if (op) {
      pushChunk('operator', op);
    } else {
      pushChunk('plain', full);
    }

    lastIndex = PYTHON_TOKEN_RE.lastIndex;
  }

  if (lastIndex < code.length) {
    pushChunk('plain', code.slice(lastIndex));
  }
  lines.push(current);

  // Drop trailing empty line if input ends with newline
  if (lines.length > 1 && lines[lines.length - 1]?.length === 0) {
    lines.pop();
  }
  return lines;
}

// Python IDLE / interpreter-inspired palette (crisp in both light and dark modes).
const TOKEN_CLASS: Record<TokenKind, string> = {
  comment: 'text-[#dd0000] dark:text-[#f87171] italic',
  string: 'text-[#008800] dark:text-[#4ade80]',
  keyword: 'text-[#e66000] dark:text-[#fb923c] font-semibold',
  const: 'text-[#900090] dark:text-[#c084fc] font-semibold',
  builtin: 'text-[#900090] dark:text-[#d8b4fe]',
  number: 'text-[#0f766e] dark:text-[#2dd4bf]',
  call: 'text-[#0040cc] dark:text-[#60a5fa]',
  operator: 'text-[#475569] dark:text-[#cbd5e1]',
  plain: 'text-[#1f2937] dark:text-[#e5e7eb]',
};

/** Colourful Python interpreter-style code viewer with line numbers and one-click copy. */
export const PythonCodeBlock: React.FC<PythonCodeBlockProps> = ({
  code,
  filename,
  maxHeightClass = 'max-h-[32rem]',
}) => {
  const [copied, setCopied] = useState(false);
  const tokenizedLines = useMemo(() => tokenizePython(code), [code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in insecure contexts
    }
  };

  return (
    <div className="rounded-lg border border-border bg-white dark:bg-[#0f172a] overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-border bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center gap-2 min-w-0">
          <svg
            viewBox="0 0 128 128"
            width="16"
            height="16"
            role="img"
            aria-label="Python"
            className="shrink-0"
          >
            <title>Python</title>
            <path
              fill="#3776AB"
              d="M63.39 10.19c-28.4 0-26.63 12.31-26.63 12.31l.03 12.76h27.1v3.83H26.07S7.95 37.04 7.95 65.62c0 28.57 15.82 27.56 15.82 27.56h9.44V79.92s-.51-15.82 15.56-15.82h26.82s15.05.24 15.05-14.55V25.1s2.29-14.91-27.25-14.91zM48.46 18.81a4.85 4.85 0 1 1 0 9.7 4.85 4.85 0 0 1 0-9.7z"
            />
            <path
              fill="#FFD43B"
              d="M64.61 117.81c28.4 0 26.63-12.31 26.63-12.31l-.03-12.76h-27.1v-3.83h37.82s18.12 2.05 18.12-26.53c0-28.57-15.82-27.56-15.82-27.56h-9.44v13.26s.51 15.82-15.56 15.82H52.41s-15.05-.24-15.05 14.55v24.45s-2.29 14.91 27.25 14.91zm14.93-8.62a4.85 4.85 0 1 1 0-9.7 4.85 4.85 0 0 1 0 9.7z"
            />
          </svg>
          <span className="text-[11.5px] font-mono text-slate-600 dark:text-slate-300 truncate">
            {filename}
          </span>
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-border bg-white dark:bg-slate-800 text-[11px] font-medium text-foreground hover:bg-muted shrink-0"
        >
          {copied ? (
            <>
              <Check size={12} className="text-emerald-600" /> Copied
            </>
          ) : (
            <>
              <Copy size={12} /> Copy code
            </>
          )}
        </button>
      </div>

      <div className={`overflow-auto ${maxHeightClass} bg-white dark:bg-[#0f172a]`}>
        <pre className="py-3 text-[12px] leading-[1.6] font-mono">
          <code className="block min-w-max">
            {tokenizedLines.map((tokens, idx) => (
              <div
                key={idx}
                className="flex hover:bg-slate-50 dark:hover:bg-slate-800/40 px-3"
              >
                <span
                  aria-hidden="true"
                  className="select-none w-8 pr-3 text-right text-[11px] text-slate-400 dark:text-slate-600 shrink-0 tabular-nums"
                >
                  {idx + 1}
                </span>
                <span className="whitespace-pre">
                  {tokens.length === 0 ? (
                    ' '
                  ) : (
                    tokens.map((tok, ti) => (
                      <span key={ti} className={TOKEN_CLASS[tok.kind]}>
                        {tok.value}
                      </span>
                    ))
                  )}
                </span>
              </div>
            ))}
          </code>
        </pre>
      </div>
    </div>
  );
};
