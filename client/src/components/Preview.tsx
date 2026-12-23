import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ChevronRight, Loader2 } from 'lucide-react';
import type { BuildFile, BuildStatus, ProjectTemplate } from '../lib/types';
import { startProject } from '../lib/webcontainer';
import { useWebContainer } from '../hooks/webContainer';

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
  const { webcontainer, error: bootError } = useWebContainer();
  const [url, setUrl] = useState('');
  const [log, setLog] = useState('');
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (status !== 'done' || !webcontainer || started.current) return;
    started.current = true;
    setError('');
    setUrl('');

    void startProject(
      files,
      template,
      (chunk) => setLog((current) => current + chunk),
      setUrl,
    ).catch((startError: unknown) => {
      setError(
        startError instanceof Error
          ? startError.message
          : 'Could not start the project preview.',
      );
    });
  }, [files, status, template, webcontainer]);

  if (status === 'idle') {
    return (
      <div className="flex h-full items-center justify-center bg-background px-6 text-center">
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
    <div className="flex h-full min-h-0 flex-col bg-background">
      {alertMessage ? (
        <div
          role="alert"
          className="m-4 flex animate-fade-in-up items-start gap-2.5 rounded-xl border border-accent/25 bg-accent/5 px-4 py-3 text-sm leading-relaxed text-accent"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{alertMessage}</span>
        </div>
      ) : loadingMessage ? (
        <div className="flex flex-1 animate-fade-in flex-col items-center justify-center gap-3 px-6 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/25">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </span>
          <p className="max-w-sm text-sm leading-relaxed text-foreground/55">
            {loadingMessage}
          </p>
          <div className="mt-1 h-1 w-48 overflow-hidden rounded-full bg-foreground/10">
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
        <details className="group max-h-40 shrink-0 border-t border-foreground/10 bg-surface/50">
          <summary className="flex cursor-pointer select-none list-none items-center gap-2 px-4 py-2 text-xs text-foreground/50 transition-colors duration-150 hover:text-foreground/75">
            <ChevronRight className="h-3 w-3 transition-transform duration-200 group-open:rotate-90" />
            WebContainer logs
          </summary>
          <pre className="max-h-32 overflow-auto whitespace-pre-wrap px-4 pb-3 font-mono text-[11px] leading-relaxed text-foreground/55">
            {log}
          </pre>
        </details>
      )}
    </div>
  );
}
