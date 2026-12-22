import { useEffect, useRef, useState } from 'react';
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

  const message =
    bootError ||
    error ||
    generationError ||
    (status === 'running'
      ? generating
        ? 'Generating your project. The preview will start when the files are ready.'
        : 'Writing project files. The preview will start shortly.'
      : !url
        ? template === 'react'
          ? 'Starting WebContainer and preparing the project…'
          : 'Starting the project in WebContainer; output appears below.'
        : '');

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      {message && (
        <p
          role={bootError || error || generationError ? 'alert' : undefined}
          className={`px-4 py-3 text-sm ${bootError || error || generationError ? 'text-accent' : 'text-foreground/60'}`}
        >
          {message}
        </p>
      )}
      {url && template !== 'terminal' && (
        <iframe
          title="Generated project preview"
          src={url}
          allow="cross-origin-isolated"
          className="min-h-0 flex-1 border-0 bg-white"
        />
      )}
      {log && (
        <details className="max-h-40 shrink-0 border-t border-foreground/10">
          <summary className="cursor-pointer px-4 py-2 text-xs text-foreground/50">
            WebContainer logs
          </summary>
          <pre className="max-h-32 overflow-auto whitespace-pre-wrap px-4 pb-3 font-mono text-xs text-foreground/60">
            {log}
          </pre>
        </details>
      )}
    </div>
  );
}
