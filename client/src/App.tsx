import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  ArrowUp,
  RotateCcw,
  PanelLeft,
  PanelRight,
  Zap,
  Eye,
  Code2,
} from 'lucide-react';
import { BuildEngine } from './lib/engine';
import type { BuildFile, BuildStep, PlannedStep } from './lib/types';
import { StepList } from './components/StepList';
import { FileExplorer } from './components/FileExplorer';
import { CodeViewer } from './components/CodeViewer';
import { Preview } from './components/Preview';
import axios from 'axios';
import { BACKEND_URL } from './config';
import { parseXml } from './steps';
import { StepType } from './types/types';

const SUGGESTIONS = [
  'A task manager with priority tags and a search bar',
  'A recipe gallery with filters for cook time',
  'A team member directory with avatars and roles',
];

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [steps, setSteps] = useState<BuildStep[]>([]);
  const [files, setFiles] = useState<BuildFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'running' | 'done'>('idle');
  const [activeView, setActiveView] = useState<'preview' | 'code'>('preview');
  const [title, setTitle] = useState('');
  const [runCount, setRunCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestError, setRequestError] = useState('');
  const engineRef = useRef<BuildEngine | null>(null);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? null;

  useEffect(() => {
    return () => engineRef.current?.cancel();
  }, []);

  useEffect(() => {
    if (status === 'idle') return;
    if (selectedPath && files.some((f) => f.path === selectedPath)) return;
    const latest = files[files.length - 1];
    setSelectedPath(latest ? latest.path : null);
  }, [files, status, selectedPath]);

  const start = useCallback(
    (value: string, response: string) => {
      const text = value.trim();
      if (!text || status === 'running') return;
      engineRef.current?.cancel();

      const parsedSteps = parseXml(response);
      if (parsedSteps.length === 0) {
        setRequestError('The template service returned an invalid response.');
        return;
      }

      const plan: PlannedStep[] = parsedSteps.map((step) => {
        const code = step.code ?? '';
        return {
          id: `step-${step.id}`,
          title: step.title,
          lines: step.type === StepType.RunScript ? code.split('\n').filter(Boolean) : [],
          ...(step.type === StepType.CreateFile && step.path
            ? {
                file: {
                  path: step.path,
                  language: step.path.split('.').pop()?.toLowerCase() ?? 'text',
                  content: code,
                },
              }
            : {}),
        };
      });

      setTitle(parsedSteps[0].title || text);
      setSteps([]);
      setFiles([]);
      setSelectedPath(null);
      setActiveView('preview');
      setStatus('running');
      setRunCount((c) => c + 1);

      const engine = new BuildEngine({
        onStep: setSteps,
        onFiles: setFiles,
        onDone: () => setStatus('done'),
      });
      engineRef.current = engine;
      engine.run(plan);
    },
    [status],
  );

  const reset = () => {
    engineRef.current?.cancel();
    engineRef.current = null;
    setSteps([]);
    setFiles([]);
    setSelectedPath(null);
    setActiveView('preview');
    setTitle('');
    setPrompt('');
    setStatus('idle');
  };

  const submitPrompt = async (value: string) => {
    const text = value.trim();
    if (!text || status === 'running' || isSubmitting) return;

    setIsSubmitting(true);
    setRequestError('');
    try {
      const response = await axios.post<{ content?: unknown }>(
        `${BACKEND_URL}template`,
        { prompt: text },
      );
      if (typeof response.data.content !== 'string') {
        throw new Error('The template service returned no project content.');
      }
      start(text, response.data.content);
    } catch (error) {
      const message = axios.isAxiosError<{ error?: string }>(error)
        ? error.response?.data?.error ?? error.message
        : 'Unable to reach the template service.';
      setRequestError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitPrompt(prompt);
  };


  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submitPrompt(prompt);
    }
  };

  const hasRun = status !== 'idle';

  if (!hasRun) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-foreground">
        <div className="w-full max-w-2xl">
          <div className="mb-10 text-center">
            <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface ring-1 ring-primary/30">
              <div className="font-semibold text-primary">Koder</div>
            </div>
            <h1 className="text-4xl font-semibold tracking-tight">
              Describe it. Watch it build.
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-foreground/60">
              Write a prompt and press Enter. Steps stream on the left while
              your files are written line by line on the right.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="group rounded-2xl border border-foreground/10 bg-surface/70 p-2 shadow-2xl shadow-black/40 transition-colors focus-within:border-primary/50"
          >
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={3}
              autoFocus
              placeholder="e.g. A booking page for a hair salon with time slots…"
              className="w-full resize-none bg-transparent px-4 py-3 text-[15px] leading-relaxed text-foreground placeholder:text-foreground/35 focus:outline-none"
            />
            <div className="flex items-center justify-between px-2 pb-1">
              <p className="text-xs text-foreground/45">INTELLECT-4 (free)</p>
              <button
                type="submit"
                disabled={!prompt.trim() || isSubmitting}
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-background transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Sparkles className="h-4 w-4" />
                Build
              </button>
            </div>
            {requestError && (
              <p role="alert" className="px-4 pb-2 text-sm text-accent">
                {requestError}
              </p>
            )}
          </form>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => setPrompt(s)}
                className="rounded-full border border-foreground/10 px-3.5 py-1.5 text-xs text-foreground/60 transition-colors hover:border-primary/40 hover:text-primary"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      key={runCount}
      className="flex h-screen flex-col bg-background text-foreground"
    >
      <header className="flex items-center gap-3 border-b border-foreground/10 bg-surface px-4 py-2.5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 ring-1 ring-primary/30">
          <Zap className="h-4 w-4 text-primary" />
        </div>
          <p className="min-w-0 flex-1 truncate font-mono text-xs text-foreground/55">
            {title || 'Building…'}
          </p>
        {status === 'running' && (
          <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary ring-1 ring-primary/30">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
            Building
          </span>
        )}
        {status === 'done' && (
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary ring-1 ring-primary/30">
            Complete
          </span>
        )}
        <button
          onClick={reset}
          className="flex items-center gap-1.5 rounded-lg border border-foreground/10 px-3 py-1.5 text-xs text-foreground/65 transition-colors hover:border-foreground/20 hover:text-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          New build
        </button>
      </header>

      <form onSubmit={handleSubmit} className="border-b border-foreground/10 bg-background px-4 py-2.5">
        <div className="flex items-center gap-2 rounded-xl border border-foreground/10 bg-surface px-3 py-2 transition-colors focus-within:border-primary/50">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={status === 'running' ? 'Wait for the build to finish…' : 'Describe another change and press Enter…'}
            disabled={status === 'running'}
            className="w-full bg-transparent text-sm text-foreground placeholder:text-foreground/35 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!prompt.trim() || status === 'running' || isSubmitting}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-background transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Build"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2.5} />
          </button>
        </div>
        {requestError && (
          <p role="alert" className="px-1 pt-2 text-sm text-accent">
            {requestError}
          </p>
        )}
      </form>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[320px] shrink-0 flex-col border-r border-foreground/10 bg-surface">
          <div className="flex items-center gap-2 border-b border-foreground/10 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-foreground/50">
            <PanelLeft className="h-3.5 w-3.5" />
            Build steps
          </div>
          <StepList steps={steps} running={status === 'running'} />
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-2 border-b border-foreground/10 bg-surface px-4 py-2">
            <PanelRight className="h-3.5 w-3.5 text-foreground/50" />
            <div className="flex items-center gap-1" role="tablist" aria-label="Project view">
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'preview'}
                onClick={() => setActiveView('preview')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  activeView === 'preview'
                    ? 'bg-primary/10 text-primary'
                    : 'text-foreground/50 hover:text-foreground'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'code'}
                onClick={() => setActiveView('code')}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  activeView === 'code'
                    ? 'bg-primary/10 text-primary'
                    : 'text-foreground/50 hover:text-foreground'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Code
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1">
            {activeView === 'preview' ? (
              <Preview files={files} status={status} />
            ) : (
              <CodeViewer file={selectedFile} />
            )}
          </div>
        </section>

        <aside className="flex w-[280px] shrink-0 flex-col border-l border-foreground/10 bg-surface">
          <div className="flex items-center gap-2 border-b border-foreground/10 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-foreground/50">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
            </svg>
            Explorer
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FileExplorer
              files={files}
              selectedPath={selectedPath}
              onSelect={(f) => setSelectedPath(f.path)}
            />
          </div>
          {files.length > 0 && (
            <div className="border-t border-foreground/10 px-4 py-2 text-[11px] text-foreground/40">
              {files.filter((f) => f.done).length}/{files.length} files written
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
