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

export function CodeViewer({ file }: { file: BuildFile | null }) {
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [file?.content, autoScroll]);

  if (!file) {
    return (
      <div className="flex h-full animate-fade-in flex-col items-center justify-center gap-3">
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
    <div className="flex h-full animate-fade-in flex-col" style={{ background: COLORS.background }}>
      <div
        className="flex h-10 shrink-0 items-center justify-between border-b px-4"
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
        <div className="ml-4 flex shrink-0 items-center gap-3">
          {!file.done && (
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
            className="flex cursor-pointer select-none items-center gap-1.5 text-[11px] transition-colors duration-150"
            style={{ color: '#9d9d9d' }}
          >
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="h-3 w-3 cursor-pointer"
              style={{ accentColor: '#007acc' }}
            />
            follow
          </label>
        </div>
      </div>
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-3"
        style={{ background: COLORS.background }}
      >
        <pre
          className="font-mono text-[12px] leading-[1.6]"
          style={{ color: COLORS.text }}
        >
          {lines.map((line, i) => (
            <div key={i} className="flex">
              <span
                className="w-10 shrink-0 select-none pr-4 text-right"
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
