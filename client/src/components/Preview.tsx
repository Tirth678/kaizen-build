import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { Orb } from './ui/thinking-orbs';
import type { BuildFile, BuildStatus, ProjectTemplate } from '../lib/types';
import { useWebContainer } from '../hooks/webContainer';

const MAX_LOG_LENGTH = 20_000;
const SKELETON_WIDTHS = ['82%', '64%', '91%', '48%', '76%'];

function AnimatedDots() {
  return (
    <span className="ml-0.5 inline-flex items-baseline" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="inline-block animate-bounce-dot"
          style={{ animationDelay: `${i * 160}ms` }}
        >
          .
        </span>
      ))}
    </span>
  );
}

export function Preview({
  files,
  status,
  template,
  generating,
  generationError,
  streamedChars = 0,
}: {
  files: BuildFile[];
  status: BuildStatus;
  template: ProjectTemplate;
  generating: boolean;
  generationError: string;
  streamedChars?: number;
}) {
  const shouldBoot =
    status === 'done' || (status === 'running' && !generationError);
  const { webcontainer, error: bootError } = useWebContainer(shouldBoot);
  const [url, setUrl] = useState('');
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [runtimeError, setRuntimeError] = useState('');
  const [frameKey, setFrameKey] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    setElapsed(0);
    if (status !== 'done') setRuntimeError('');
  }, [status]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as
        | { source?: string; type?: string; message?: string }
        | null;
      if (!data || data.source !== 'koder-preview') return;
      if (data.type === 'error') {
        setRuntimeError(data.message || 'The preview app threw a runtime error.');
      } else if (data.type === 'ready') {
        setRuntimeError('');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  useEffect(() => {
    if (status === 'idle' || url || bootError || error || generationError) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [status, url, bootError, error, generationError]);

  useEffect(() => {
    if (status !== 'done' || !webcontainer || started.current) return;
    started.current = true;
    setError('');
    setUrl('');

    void (async () => {
      const { startProject } = await import('../lib/webcontainer');
      await startProject(
        files,
        template,
        (chunk) => setLog((current) => (current + chunk).slice(-MAX_LOG_LENGTH)),
        setUrl,
      );
    })().catch((startError: unknown) => {
      setError(
        startError instanceof Error
          ? startError.message
          : 'Could not start the project preview.',
      );
    });
  }, [files, status, template, webcontainer]);

  if (status === 'idle') {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center bg-background px-4 text-center sm:px-6">
        <p className="text-sm text-foreground/60">Preview appears here.</p>
      </div>
    );
  }

  const alertMessage = bootError || error || generationError;
  const phaseLabel =
    status === 'running'
      ? generating
        ? streamedChars > 0
          ? 'Streaming your project'
          : 'Thinking through your idea'
        : 'Writing project files'
      : !url
        ? 'Starting your preview'
        : '';
  const loadingMessage =
    status === 'running'
      ? generating
        ? streamedChars > 0
          ? 'Steps and files appear live as the model streams them.'
          : 'Connecting to the model — first tokens are on the way.'
        : 'Applying the generated files now.'
      : !url
        ? template === 'react'
          ? 'Booting WebContainer and preparing the app…'
          : 'Starting the project in WebContainer; output appears below.'
        : '';

  const doneFiles = files.filter((file) => file.done).length;
  const kbStreamed = streamedChars / 1024;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      {alertMessage ? (
        <div
          role="alert"
          className="m-3 flex animate-fade-in-up items-start gap-2.5 rounded-xl border border-accent/25 bg-accent/5 px-3 py-2.5 text-sm leading-relaxed text-accent sm:m-4 sm:px-4 sm:py-3"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{alertMessage}</span>
        </div>
      ) : loadingMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="relative flex flex-1 animate-fade-in flex-col items-center justify-center gap-4 overflow-hidden px-4 py-6 text-center sm:px-6"
        >
          <div className="loader-grid pointer-events-none absolute inset-0 opacity-70" aria-hidden />
          <div className="relative flex items-center justify-center">
            <span
              className="absolute h-28 w-28 animate-ring-pulse rounded-full border border-primary/30 sm:h-32 sm:w-32"
              aria-hidden
            />
            <span
              className="absolute h-28 w-28 animate-ring-pulse rounded-full border border-primary/20 sm:h-32 sm:w-32"
              style={{ animationDelay: '1.3s' }}
              aria-hidden
            />
            <div className="animate-loader-float">
              <Orb
                state={generating ? (streamedChars > 0 ? 'working' : 'reasoning') : 'searching'}
                size={72}
                className="text-primary drop-shadow-[0_0_24px_rgba(34,199,238,0.45)]"
              />
            </div>
          </div>

          <div className="relative space-y-1.5">
            <p className="text-sm font-medium text-foreground/85">
              {phaseLabel}
              <AnimatedDots />
            </p>
            <p className="mx-auto max-w-sm text-xs leading-relaxed text-foreground/50">
              {loadingMessage}
            </p>
          </div>

          <div
            className="relative w-full max-w-xs space-y-2 rounded-xl border border-foreground/10 bg-surface/70 p-3.5 text-left shadow-2xl shadow-black/30 backdrop-blur-sm sm:max-w-sm"
            aria-hidden
          >
            <div className="flex items-center gap-2 pb-1">
              <span className="h-2 w-2 rounded-full bg-accent/70" />
              <span className="h-2 w-2 rounded-full bg-primary/50" />
              <span className="h-2 w-2 rounded-full bg-primary/20" />
              <span className="ml-1 font-mono text-[10px] uppercase tracking-[0.16em] text-foreground/35">
                live build stream
              </span>
            </div>
            {SKELETON_WIDTHS.map((width, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-4 shrink-0 text-right font-mono text-[10px] text-foreground/25">
                  {i + 1}
                </span>
                <div
                  className="stream-line h-2"
                  style={{ width, animationDelay: `${i * 120}ms` }}
                >
                  <span
                    className="pointer-events-none absolute inset-0"
                    style={{ animationDelay: `${i * 180}ms` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="relative h-1.5 w-60 overflow-hidden rounded-full bg-foreground/10 sm:w-72">
            <div className="h-full w-1/3 animate-progress rounded-full bg-gradient-to-r from-primary/30 via-primary to-primary/30" />
          </div>

          <p className="relative font-mono text-[11px] text-foreground/40">
            {status === 'running' && generating
              ? `${doneFiles}/${files.length || '…'} files · ${kbStreamed.toFixed(1)} KB streamed · ${elapsed}s`
              : `starting preview · ${elapsed}s`}
          </p>
        </div>
      ) : null}
      {url && template !== 'terminal' && (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <iframe
            key={frameKey}
            title="Generated project preview"
            src={url}
            allow="cross-origin-isolated"
            className="min-h-0 flex-1 animate-fade-in border-0 bg-white"
          />
          {runtimeError && (
            <div
              role="alert"
              className="absolute inset-0 z-10 flex animate-fade-in flex-col items-center justify-center gap-3 overflow-auto bg-background/95 px-4 py-6 text-center backdrop-blur-sm"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent/10 text-accent ring-1 ring-accent/30">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <p className="text-sm font-medium text-foreground/90">
                The generated app crashed while loading
              </p>
              <pre className="max-h-40 max-w-xl overflow-auto whitespace-pre-wrap rounded-lg border border-accent/20 bg-surface/80 px-3 py-2 text-left font-mono text-[11px] leading-relaxed text-accent">
                {runtimeError}
              </pre>
              <p className="max-w-md text-xs leading-relaxed text-foreground/50">
                The generated code likely references something that was not
                defined. Send a follow-up like “fix the runtime error” or reload
                the preview.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRuntimeError('');
                    setFrameKey((key) => key + 1);
                  }}
                  className="btn btn-primary text-xs"
                >
                  Reload preview
                </button>
                <button
                  type="button"
                  onClick={() => setRuntimeError('')}
                  className="btn btn-ghost text-xs"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {log && (
        <details className="group max-h-32 shrink-0 border-t border-foreground/10 bg-surface/50 sm:max-h-40">
          <summary className="flex cursor-pointer select-none list-none items-center gap-2 px-3 py-2.5 text-xs text-foreground/50 transition-colors duration-150 hover:text-foreground/75 sm:px-4 sm:py-2">
            <ChevronRight className="h-3 w-3 transition-transform duration-200 group-open:rotate-90" />
            WebContainer logs
          </summary>
          <pre className="max-h-24 overflow-auto whitespace-pre-wrap px-3 pb-3 font-mono text-[11px] leading-relaxed text-foreground/55 sm:max-h-32 sm:px-4">
            {log}
          </pre>
        </details>
      )}
    </div>
  );
}
