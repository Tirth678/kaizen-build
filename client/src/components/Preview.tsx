import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { Orb } from './ui/thinking-orbs';
import type { BuildFile, BuildStatus, ProjectTemplate } from '../lib/types';
import { useWebContainer } from '../hooks/webContainer';

const MAX_LOG_LENGTH = 20_000;

export function Preview({
  files,
  status,
  template,
  generating,
  generationError,
}: {
  files: BuildFile[];
  status: BuildStatus;
  template: ProjectTemplate;
  generating: boolean;
  generationError: string;
}) {
  const shouldBoot =
    status === 'done' || (status === 'running' && !generationError);
  const { webcontainer, error: bootError } = useWebContainer(shouldBoot);
  const [url, setUrl] = useState('');
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const started = useRef(false);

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
  const loadingMessage =
    status === 'running'
      ? generating
        ? 'Generating your project. The preview will start when the files are ready.'
        : 'Writing project files. The preview will start shortly.'
      : !url
        ? template === 'react'
          ? 'Starting WebContainer and preparing the project…'
          : 'Starting the project in WebContainer; output appears below.'
        : '';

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
          className="flex flex-1 animate-fade-in flex-col items-center justify-center gap-3 px-4 text-center sm:px-6"
        >
          <Orb
            state={generating ? 'reasoning' : status === 'running' ? 'working' : 'searching'}
            size={48}
            className="text-primary"
          />
          <p className="max-w-sm text-sm leading-relaxed text-foreground/55">
            {loadingMessage}
          </p>
          <div className="mt-1 h-1 w-40 overflow-hidden rounded-full bg-foreground/10 sm:w-48">
            <div className="h-full w-1/3 animate-progress rounded-full bg-primary" />
          </div>
        </div>
      ) : null}
      {url && template !== 'terminal' && (
        <iframe
          title="Generated project preview"
          src={url}
          allow="cross-origin-isolated"
          className="min-h-0 flex-1 animate-fade-in border-0 bg-white"
        />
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
