import { useEffect, useRef, useState } from 'react';
import { FileCode2 } from 'lucide-react';
import type { BuildFile } from '../lib/types';

const COLORS = {
  background: '#1e1e1e',
  chrome: '#252526',
  border: '#2d2d2d',
  muted: '#858585',
  text: '#d4d4d4',
  ident: '#9cdcfe',
  keyword: '#569cd6',
  control: '#c586c0',
  string: '#ce9178',
  number: '#b5cea8',
  comment: '#6a9955',
  func: '#dcdcaa',
  type: '#4ec9b0',
} as const;

const CONTROL_KEYWORDS = new Set([
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'break',
  'continue',
  'return',
  'throw',
  'try',
  'catch',
  'finally',
  'yield',
  'default',
  'import',
  'export',
  'from',
]);

const KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'function',
  'class',
  'extends',
  'new',
  'async',
  'await',
  'typeof',
  'instanceof',
  'in',
  'of',
  'delete',
  'void',
  'this',
  'super',
  'true',
  'false',
  'null',
  'undefined',
  'interface',
  'type',
  'enum',
  'implements',
  'public',
  'private',
  'protected',
  'readonly',
  'static',
  'as',
  'satisfies',
  'declare',
  'namespace',
  'keyof',
  'infer',
]);

const TOKEN_RE =
  /(<\/?[A-Za-z][\w.-]*|\/\/.*$|\/\*.*?\*\/|\/\*.*$|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b|\s+|[^\s])/g;

interface HighlightState {
  inBlockComment: boolean;
}

function nextCharAfter(source: string, index: number) {
  return source.slice(index).match(/^\s*(.)/)?.[1] ?? '';
}

function tokenizeLine(line: string, state: HighlightState): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  let key = 0;
  let source = line;

  if (state.inBlockComment) {
    const end = source.indexOf('*/');
    if (end === -1) {
      tokens.push(
        <span key={key++} style={{ color: COLORS.comment }}>
          {source}
        </span>,
      );
      return tokens;
    }
    tokens.push(
      <span key={key++} style={{ color: COLORS.comment }}>
        {source.slice(0, end + 2)}
      </span>,
    );
    state.inBlockComment = false;
    source = source.slice(end + 2);
  }

  const push = (value: string, color?: string) => {
    if (!value) return;
    tokens.push(
      color ? (
        <span key={key++} style={{ color }}>
          {value}
        </span>
      ) : (
        <span key={key++}>{value}</span>
      ),
    );
  };

  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(source)) !== null) {
    const token = match[0];
    const nextChar = nextCharAfter(source, match.index + token.length);

    if (token.startsWith('//')) {
      push(token, COLORS.comment);
    } else if (token.startsWith('/*')) {
      if (!token.includes('*/')) state.inBlockComment = true;
      push(token, COLORS.comment);
    } else if (token[0] === '"' || token[0] === "'" || token[0] === '`') {
      const before = source.slice(0, match.index).trimEnd();
      const prevChar = before.slice(-1);
      const isPropertyKey =
        nextChar === ':' && (prevChar === '' || prevChar === '{' || prevChar === ',');
      push(token, isPropertyKey ? COLORS.ident : COLORS.string);
    } else if (/^\d/.test(token)) {
      push(token, COLORS.number);
    } else if (token.startsWith('<') && token.length > 1) {
      push(token, COLORS.keyword);
    } else if (/^[A-Za-z_$]/.test(token)) {
      let color: string = COLORS.ident;
      if (CONTROL_KEYWORDS.has(token)) color = COLORS.control;
      else if (KEYWORDS.has(token)) color = COLORS.keyword;
      else if (nextChar === '(') color = COLORS.func;
      else if (/^[A-Z]/.test(token)) color = COLORS.type;
      push(token, color);
    } else {
      push(token, COLORS.text);
    }
  }

  return tokens;
}

export function CodeViewer({
  file,
  loading = false,
}: {
  file: BuildFile | null;
  loading?: boolean;
}) {
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [file?.content, autoScroll]);

  if (!file) {
    if (loading) {
      return (
        <div className="flex min-h-0 flex-1 animate-fade-in flex-col" style={{ background: COLORS.background }}>
          <div
            className="flex h-10 shrink-0 items-center gap-2 border-b px-3 sm:px-4"
            style={{ background: COLORS.chrome, borderColor: COLORS.border }}
          >
            <span className="h-3 w-3 rounded-full bg-primary/60 animate-pulse-soft" />
            <div className="stream-line h-2.5 w-32" aria-hidden />
          </div>
          <div className="space-y-3 px-4 py-4" aria-hidden>
            {[58, 74, 42, 86, 64, 78, 36, 69].map((width, i) => (
              <div key={i} className="flex items-center gap-3">
                <span
                  className="w-6 shrink-0 text-right font-mono text-[11px]"
                  style={{ color: COLORS.muted }}
                >
                  {i + 1}
                </span>
                <div
                  className="stream-line h-2.5"
                  style={{ width: `${width}%`, animationDelay: `${i * 90}ms` }}
                />
              </div>
            ))}
            <p className="pt-2 text-xs" style={{ color: COLORS.muted }}>
              Streaming code as the model writes it
            </p>
          </div>
        </div>
      );
    }
    return (
      <div className="flex min-h-0 flex-1 animate-fade-in flex-col items-center justify-center gap-3 px-4 text-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-foreground/5 text-foreground/35 ring-1 ring-foreground/10">
          <FileCode2 className="h-5 w-5" />
        </span>
        <p className="text-sm text-foreground/40">
          Select a file to watch it being written
        </p>
      </div>
    );
  }

  const lines = file.content.split('\n');
  const pct = file.totalLength
    ? Math.min(100, Math.round((file.content.length / file.totalLength) * 100))
    : 100;
  const state: HighlightState = { inBlockComment: false };

  return (
    <div className="flex min-h-0 flex-1 animate-fade-in flex-col" style={{ background: COLORS.background }}>
      <div
        className="flex h-10 shrink-0 items-center justify-between border-b px-3 sm:px-4"
        style={{ background: COLORS.chrome, borderColor: COLORS.border }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="truncate font-mono text-xs"
            style={{ color: '#cccccc' }}
            title={file.path}
          >
            {file.path}
          </span>
        </div>
        <div className="ml-2 flex shrink-0 items-center gap-2.5 sm:ml-4 sm:gap-3">
          {!file.done && file.totalLength > file.content.length && (
            <span className="font-mono text-[11px] font-medium" style={{ color: COLORS.keyword }}>
              {pct}%
            </span>
          )}
          {file.done && (
            <span className="text-[11px]" style={{ color: '#9d9d9d' }}>
              {lines.length} lines
            </span>
          )}
          <label
            className="-my-2 flex cursor-pointer select-none items-center gap-1.5 py-2 text-[11px] transition-colors duration-150"
            style={{ color: '#9d9d9d' }}
          >
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer sm:h-3 sm:w-3"
              style={{ accentColor: '#007acc' }}
            />
            follow
          </label>
        </div>
      </div>
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-2 py-3 sm:px-3"
        style={{ background: COLORS.background }}
      >
        <pre
          className="font-mono text-[11px] leading-[1.6] sm:text-[12px]"
          style={{ color: COLORS.text }}
        >
          {lines.map((line, i) => (
            <div key={i} className="flex">
              <span
                className="w-9 shrink-0 select-none pr-3 text-right sm:w-10 sm:pr-4"
                style={{ color: COLORS.muted }}
              >
                {i + 1}
              </span>
              <code className="whitespace-pre-wrap break-words" style={{ color: COLORS.text }}>
                {tokenizeLine(line, state)}
                {i === lines.length - 1 && !file.done && (
                  <span
                    className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse-soft align-text-bottom"
                    style={{ background: '#aeafad' }}
                  />
                )}
              </code>
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
}
