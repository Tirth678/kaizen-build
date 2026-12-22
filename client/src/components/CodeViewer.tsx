import { useEffect, useRef, useState } from 'react';
import type { BuildFile } from '../lib/types';

function Keyword({ children }: { children: string }) {
  return <span className="text-accent">{children}</span>;
}

function highlightLine(line: string, key: number) {
  const tokens: React.ReactNode[] = [];
  const regex = /(\b(?:import|from|export|default|function|return|const|let|interface|type|if|else|async|await|new|throw|try|catch|finally|class|extends)\b)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) tokens.push(line.slice(lastIndex, match.index));
    tokens.push(<Keyword key={key * 1000 + i++}>{match[0]}</Keyword>);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < line.length) tokens.push(line.slice(lastIndex));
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
      <div className="flex h-full items-center justify-center">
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

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-foreground/10 bg-surface px-4 py-2">
        <p className="truncate font-mono text-xs text-foreground/65">{file.path}</p>
        <div className="ml-4 flex shrink-0 items-center gap-3">
          {!file.done && (
            <span className="text-[11px] font-medium text-primary">
              {pct}%
            </span>
          )}
          {file.done && (
            <span className="text-[11px] text-foreground/50">{lines.length} lines</span>
          )}
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-foreground/50">
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
              className="h-3 w-3 accent-primary"
            />
            follow
          </label>
        </div>
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto bg-background px-4 py-3">
        <pre className="font-mono text-[12px] leading-[1.7] text-foreground/80">
          {lines.map((line, i) => (
            <div key={i} className="flex">
              <span className="w-8 shrink-0 select-none pr-3 text-right text-foreground/30">
                {i + 1}
              </span>
              <code className="whitespace-pre-wrap break-words">
                {highlightLine(line, i)}
                {i === lines.length - 1 && !file.done && (
                  <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-primary align-text-bottom" />
                )}
              </code>
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
}
