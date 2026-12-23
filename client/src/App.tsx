import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  RotateCcw,
  PanelLeft,
  PanelRight,
  Eye,
  Code2,
  FolderTree,
} from 'lucide-react';
import type { BuildFile, BuildStep, ProjectTemplate } from './lib/types';
import {
  clearSession,
  createSessionId,
  loadSession,
  saveSession,
  type CachedSession,
} from './lib/session';
import { StepList } from './components/StepList';
import { FileExplorer } from './components/FileExplorer';
import { CodeViewer } from './components/CodeViewer';
import { Preview } from './components/Preview';
import { Orb } from './components/ui/thinking-orbs';
import { BACKEND_URL, MAX_PROMPT_LENGTH, MODEL_NAME } from './config';
import { parsePartialArtifact, parseXml } from './steps';
import { streamRequest } from './lib/stream';
import { StepType } from './types/types';

const SUGGESTIONS = [
  'A task manager with priority tags and a search bar',
  'A recipe gallery with filters for cook time',
  'A team member directory with avatars and roles',
];

function Logo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const box = size === 'md' ? 'h-12 w-12 rounded-2xl' : 'h-8 w-8 rounded-lg';
  const letter = size === 'md' ? 'text-2xl' : 'text-sm';
  return (
    <div
      className={`flex items-center justify-center bg-primary/10 font-mono font-semibold text-primary ring-1 ring-primary/30 ${box} ${letter}`}
    >
      K
    </div>
  );
}

function StatusPill({
  tone = 'primary',
  pulse = false,
  children,
}: {
  tone?: 'primary' | 'accent';
  pulse?: boolean;
  children: React.ReactNode;
}) {
  const toneClass =
    tone === 'accent'
      ? 'bg-accent/10 text-accent ring-accent/30'
      : 'bg-primary/10 text-primary ring-primary/30';
  return (
    <span
      className={`inline-flex shrink-0 animate-fade-in items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ${toneClass}`}
    >
      {pulse && <Orb state="working" size={14} className="shrink-0" />}
      {children}
    </span>
  );
}

function getRestorableSession(): CachedSession | null {
  const session = loadSession();
  if (!session) return null;
  if (session.status === 'idle') return null;
  if (session.status === 'running') {
    const complete = session.files.length > 0 && session.files.every((file) => file.done);
    if (!complete) return null;
    return { ...session, status: 'done' };
  }
  if (session.files.length === 0) return null;
  return session;
}

export default function App() {
  const [initialSession] = useState<CachedSession | null>(getRestorableSession);
  const [prompt, setPrompt] = useState(initialSession?.prompt ?? '');
  const [steps, setSteps] = useState<BuildStep[]>(initialSession?.steps ?? []);
  const [files, setFiles] = useState<BuildFile[]>(initialSession?.files ?? []);
  const [selectedPath, setSelectedPath] = useState<string | null>(
    initialSession?.selectedPath ?? null,
  );
  const [status, setStatus] = useState<'idle' | 'running' | 'done'>(
    initialSession?.status ?? 'idle',
  );
  const [projectTemplate, setProjectTemplate] = useState<ProjectTemplate>(
    initialSession?.projectTemplate ?? 'react',
  );
  const [activeView, setActiveView] = useState<'preview' | 'code'>(
    initialSession?.activeView ?? 'preview',
  );
  const [mobileView, setMobileView] = useState<'steps' | 'preview' | 'code' | 'files'>(
    initialSession ? (initialSession.activeView === 'code' ? 'code' : 'preview') : 'steps',
  );
  const [title, setTitle] = useState(initialSession?.title ?? '');
  const [runCount, setRunCount] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [streamedChars, setStreamedChars] = useState(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const contentRef = useRef('');
  const partialTimerRef = useRef<number | null>(null);
  const sessionIdRef = useRef(initialSession?.id ?? createSessionId());
  const createdAtRef = useRef(initialSession?.createdAt ?? Date.now());
  const snapshotRef = useRef<CachedSession | null>(null);
  const previousStatusRef = useRef(status);

  const selectedFile = files.find((f) => f.path === selectedPath) ?? null;

  useEffect(() => {
    return () => {
      if (partialTimerRef.current !== null) {
        window.clearTimeout(partialTimerRef.current);
        partialTimerRef.current = null;
      }
      requestControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!initialSession) clearSession();
  }, [initialSession]);

  useEffect(() => {
    if (status === 'idle') {
      snapshotRef.current = null;
      return;
    }
    snapshotRef.current = {
      id: sessionIdRef.current,
      title,
      prompt,
      projectTemplate,
      status,
      steps,
      files,
      selectedPath,
      activeView,
      createdAt: createdAtRef.current,
      updatedAt: Date.now(),
    };
    const timeout = window.setTimeout(() => {
      if (snapshotRef.current) saveSession(snapshotRef.current);
    }, 400);
    return () => window.clearTimeout(timeout);
  }, [status, title, prompt, projectTemplate, steps, files, selectedPath, activeView]);

  useEffect(() => {
    const flush = () => {
      if (snapshotRef.current) saveSession(snapshotRef.current);
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  useEffect(() => {
    if (status === 'idle') return;
    if (selectedPath && files.some((f) => f.path === selectedPath)) return;
    const latest = files[files.length - 1];
    setSelectedPath(latest ? latest.path : null);
  }, [files, status, selectedPath]);

  useEffect(() => {
    if (previousStatusRef.current === 'running' && status === 'done') {
      setMobileView((current) => (current === 'steps' ? activeView : current));
    }
    previousStatusRef.current = status;
  }, [status, activeView]);

  const reset = () => {
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    if (partialTimerRef.current !== null) {
      window.clearTimeout(partialTimerRef.current);
      partialTimerRef.current = null;
    }
    contentRef.current = '';
    snapshotRef.current = null;
    clearSession();
    sessionIdRef.current = createSessionId();
    createdAtRef.current = Date.now();
    setSteps([]);
    setFiles([]);
    setSelectedPath(null);
    setProjectTemplate('react');
    setActiveView('preview');
    setMobileView('steps');
    setTitle('');
    setPrompt('');
    setStatus('idle');
    setIsSubmitting(false);
    setRequestError('');
    setStreamedChars(0);
  };

  const applyPartialContent = () => {
    const parsed = parsePartialArtifact(contentRef.current);
    if (!parsed) return;
    if (parsed.title) setTitle(parsed.title);
    setSteps(parsed.steps);
    setFiles(parsed.files);
    setStreamedChars(contentRef.current.length);
  };

  const schedulePartialContent = () => {
    if (partialTimerRef.current !== null) return;
    partialTimerRef.current = window.setTimeout(() => {
      partialTimerRef.current = null;
      applyPartialContent();
    }, 100);
  };

  const clearPartialTimer = () => {
    if (partialTimerRef.current !== null) {
      window.clearTimeout(partialTimerRef.current);
      partialTimerRef.current = null;
    }
  };

  const applyFinalArtifact = (content: string, fallbackTitle: string) => {
    const parsedSteps = parseXml(content);
    if (parsedSteps.length === 0) {
      throw new Error('The template service returned an invalid response.');
    }

    const finalSteps: BuildStep[] = parsedSteps.map((step) => ({
      id: `step-${step.id}`,
      title: step.title,
      lines:
        step.type === StepType.RunScript
          ? (step.code ?? '').split('\n').filter(Boolean)
          : [],
      status: 'done',
    }));

    const finalFiles: BuildFile[] = parsedSteps.flatMap((step) =>
      step.type === StepType.CreateFile && step.path
        ? [
            {
              path: step.path,
              language: step.path.split('.').pop()?.toLowerCase() || 'text',
              content: step.code ?? '',
              totalLength: (step.code ?? '').length,
              done: true,
            },
          ]
        : [],
    );

    setTitle(parsedSteps[0].title || fallbackTitle);
    setSteps(finalSteps);
    setFiles(finalFiles);
  };

  const applyFollowUpEdits = async (content: string) => {
    const existingPaths = new Set(files.map((file) => file.path));
    const protectedPaths = new Set([
      'package.json',
      'package-lock.json',
      'pnpm-lock.yaml',
      'yarn.lock',
      'bun.lock',
    ]);
    const updates = parseXml(content)
      .filter((step) => step.type === StepType.CreateFile && step.path)
      .map((step) => ({
        path: step.path!,
        content: step.code ?? '',
      }));

    if (updates.length === 0) {
      throw new Error('The edit service returned no file changes.');
    }
    const invalidPath = updates.find(
      ({ path }) => !existingPaths.has(path) || protectedPaths.has(path),
    );
    if (invalidPath) {
      throw new Error(
        `Follow-up edits can only change existing source files: ${invalidPath.path}`,
      );
    }

    const { updateProjectFiles } = await import('./lib/webcontainer');
    await updateProjectFiles(updates);
    const changedContent = new Map(updates.map(({ path, content: value }) => [path, value]));
    setFiles((currentFiles) =>
      currentFiles.map((file) => {
        const value = changedContent.get(file.path);
        return value === undefined
          ? file
          : { ...file, content: value, totalLength: value.length, done: true };
      }),
    );
    setSteps((currentSteps) => [
      ...currentSteps,
      ...updates.map(({ path }, index) => ({
        id: `edit-${Date.now()}-${index}`,
        title: `Updated ${path}`,
        lines: [],
        status: 'done' as const,
      })),
    ]);
    setPrompt('');
  };

  const submitPrompt = async (value: string) => {
    const text = value.trim();
    const isFollowUp = status === 'done' && files.length > 0;
    if (!text || (status === 'running' && !requestError) || isSubmitting) {
      return;
    }

    if (!isFollowUp) {
      clearPartialTimer();
      contentRef.current = '';
      sessionIdRef.current = createSessionId();
      createdAtRef.current = Date.now();
      setTitle(text);
      setSteps([]);
      setFiles([]);
      setSelectedPath(null);
      setProjectTemplate('react');
      setActiveView('preview');
      setMobileView('steps');
      setStatus('running');
      setStreamedChars(0);
      setRunCount((count) => count + 1);
    }
    setIsSubmitting(true);
    setRequestError('');

    const controller = new AbortController();
    requestControllerRef.current = controller;
    try {
      if (isFollowUp) {
        let editContent = '';
        await streamRequest(
          `${BACKEND_URL}edit`,
          {
            text,
            template: projectTemplate,
            files: files.map(({ path, content: fileContent }) => ({
              path,
              content: fileContent,
            })),
          },
          controller.signal,
          {
            onDelta: (chunk) => {
              editContent += chunk;
            },
            onDone: (content) => {
              editContent = content;
            },
          },
        );
        await applyFollowUpEdits(editContent);
        return;
      }

      await streamRequest(
        `${BACKEND_URL}template`,
        { prompt: text },
        controller.signal,
        {
          onTemplate: (template) => setProjectTemplate(template),
          onDelta: (chunk) => {
            contentRef.current += chunk;
            schedulePartialContent();
          },
          onDone: (content) => {
            clearPartialTimer();
            contentRef.current = content;
            applyFinalArtifact(content, text);
            setStatus('done');
            setPrompt('');
          },
        },
      );
    } catch (error) {
      clearPartialTimer();
      if ((error as { name?: string } | null)?.name === 'AbortError') return;
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to reach the template service.';
      setRequestError(message);
    } finally {
      if (requestControllerRef.current === controller) {
        requestControllerRef.current = null;
        setIsSubmitting(false);
      }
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

  const handleSelectFile = (file: BuildFile) => {
    setSelectedPath(file.path);
    if (window.matchMedia('(max-width: 1023px)').matches) {
      setActiveView('code');
      setMobileView('code');
    }
  };

  const hasRun = status !== 'idle';
  const busy = isSubmitting || (status === 'running' && !requestError);

  if (!hasRun) {
    return (
      <div className="app-aurora app-grid app-landing relative flex flex-col items-center justify-center overflow-x-hidden bg-background px-4 py-8 text-foreground sm:px-6 sm:py-12">
        <div className="w-full max-w-2xl">
          <div className="mb-8 text-center sm:mb-10">
            <div className="animate-fade-in-up mb-5 flex flex-col items-center gap-3 sm:mb-6">
              <Logo />
              <div>
                <p className="text-lg font-semibold tracking-tight">Koder</p>
                <p className="mt-0.5 text-xs text-foreground/45">by FlinT Systems</p>
              </div>
            </div>
            <h1
              className="animate-fade-in-up text-3xl font-semibold leading-tight tracking-tight sm:text-4xl md:text-[2.75rem]"
              style={{ animationDelay: '70ms' }}
            >
              Describe it.{' '}
              <span className="text-primary">Watch it build.</span>
            </h1>
            <p
              className="animate-fade-in-up mx-auto mt-3 max-w-lg text-sm leading-relaxed text-foreground/55 sm:mt-4 sm:text-[15px]"
              style={{ animationDelay: '130ms' }}
            >
              Write a prompt and press Enter. Steps stream on the left while
              your files are written line by line on the right.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="animate-fade-in-up group rounded-2xl border border-foreground/10 bg-surface/80 p-2 shadow-2xl shadow-black/50 backdrop-blur-sm transition-[border-color,box-shadow] duration-200 focus-within:border-primary/50 focus-within:shadow-[0_0_0_4px_rgba(34,199,238,0.08),0_24px_60px_-24px_rgba(0,0,0,0.8)]"
            style={{ animationDelay: '190ms' }}
          >
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={3}
              maxLength={MAX_PROMPT_LENGTH}
              aria-label="Describe the project you want to build"
              autoFocus
              enterKeyHint="send"
              placeholder="e.g. A booking page for a hair salon with time slots…"
              className="w-full resize-none bg-transparent px-3 py-3 text-base leading-relaxed text-foreground placeholder:text-foreground/35 focus:outline-none sm:px-4 sm:text-[15px]"
            />
            <div className="flex items-center justify-between gap-2 px-1 pb-1 sm:gap-3 sm:px-2">
              <p className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground/40">
                {MODEL_NAME}
              </p>
              <button
                type="submit"
                disabled={!prompt.trim() || isSubmitting}
                className="btn btn-primary shrink-0 px-4 py-2 text-sm"
              >
                {isSubmitting && <Orb state="working" size={16} />}
                {isSubmitting ? 'Building' : 'Build'}
              </button>
            </div>
            {requestError && (
              <p
                role="alert"
                className="animate-fade-in px-3 pb-2 text-sm text-accent sm:px-4"
              >
                {requestError}
              </p>
            )}
          </form>

          <div
            className="animate-fade-in-up mt-5 flex flex-wrap justify-center gap-2 sm:mt-6"
            style={{ animationDelay: '250ms' }}
          >
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => setPrompt(s)} className="chip max-w-full">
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
      className="app-shell flex flex-col overflow-hidden bg-background text-foreground"
    >
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-foreground/10 bg-surface/90 px-3 backdrop-blur sm:gap-3 sm:px-4">
        <Logo size="sm" />
        <div className="hidden leading-tight md:block">
          <p className="text-xs font-semibold tracking-tight">Koder</p>
          <p className="text-[10px] text-foreground/40">by FlinT Systems</p>
        </div>
        <div className="hidden h-5 w-px bg-foreground/10 md:block" aria-hidden />
        <p className="min-w-0 flex-1 truncate font-mono text-xs text-foreground/55">
          {title || 'Building…'}
        </p>
        {requestError && <StatusPill tone="accent">Failed</StatusPill>}
        {isSubmitting && status === 'done' && (
          <StatusPill pulse>Updating</StatusPill>
        )}
        {status === 'running' && !requestError && (
          <StatusPill pulse>{isSubmitting ? 'Generating' : 'Building'}</StatusPill>
        )}
        {status === 'done' && !isSubmitting && <StatusPill>Complete</StatusPill>}
        <button
          onClick={reset}
          aria-label="New build"
          className="btn btn-ghost h-9 w-9 shrink-0 rounded-lg p-0 text-xs sm:h-8 sm:w-auto sm:px-2.5"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New build</span>
        </button>
      </header>

      {busy && (
        <div className="h-0.5 shrink-0 overflow-hidden bg-foreground/5" aria-hidden>
          <div className="h-full w-1/3 animate-progress rounded-full bg-gradient-to-r from-primary/20 via-primary to-primary/20" />
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-b border-foreground/10 bg-background/80 px-3 py-2.5 backdrop-blur sm:px-4 sm:py-3"
      >
        <div className="field flex items-center gap-2 px-2.5 py-1.5 sm:gap-2.5 sm:px-3 sm:py-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={MAX_PROMPT_LENGTH}
            aria-label="Describe changes to the project"
            placeholder={
              isSubmitting
                ? status === 'done'
                  ? 'Applying changes…'
                  : 'Generating your project…'
                : status === 'running' && !requestError
                  ? 'Wait for the build to finish…'
                  : 'Describe another change and press Enter…'
            }
            disabled={busy}
            enterKeyHint="send"
            autoComplete="off"
            className="min-w-0 w-full flex-1 bg-transparent text-base text-foreground placeholder:text-foreground/35 focus:outline-none disabled:opacity-50 sm:text-sm"
          />
          <button
            type="submit"
            disabled={!prompt.trim() || busy}
            className="btn btn-primary h-9 w-9 shrink-0 rounded-lg p-0 sm:h-8 sm:w-8"
            aria-label="Build"
          >
            {isSubmitting ? (
              <Orb state={status === 'done' ? 'working' : 'reasoning'} size={16} />
            ) : (
              <ArrowUp className="h-4 w-4" strokeWidth={2.5} />
            )}
          </button>
        </div>
        {requestError && (
          <p role="alert" className="animate-fade-in px-1 pt-2 text-sm text-accent">
            {requestError}
          </p>
        )}
      </form>

      <nav
        className="flex shrink-0 items-center gap-0.5 border-b border-foreground/10 bg-surface/60 px-1.5 py-1.5 lg:hidden"
        role="tablist"
        aria-label="Workspace panels"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'steps'}
          onClick={() => setMobileView('steps')}
          className={`tab min-w-0 flex-1 justify-center gap-1 whitespace-nowrap px-1.5 py-2 ${mobileView === 'steps' ? 'tab-active' : 'tab-idle'}`}
        >
          <PanelLeft className="h-3.5 w-3.5" />
          Steps
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'preview'}
          onClick={() => {
            setMobileView('preview');
            setActiveView('preview');
          }}
          className={`tab min-w-0 flex-1 justify-center gap-1 whitespace-nowrap px-1.5 py-2 ${mobileView === 'preview' ? 'tab-active' : 'tab-idle'}`}
        >
          <Eye className="h-3.5 w-3.5" />
          Preview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'code'}
          onClick={() => {
            setMobileView('code');
            setActiveView('code');
          }}
          className={`tab min-w-0 flex-1 justify-center gap-1 whitespace-nowrap px-1.5 py-2 ${mobileView === 'code' ? 'tab-active' : 'tab-idle'}`}
        >
          <Code2 className="h-3.5 w-3.5" />
          Code
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'files'}
          onClick={() => setMobileView('files')}
          className={`tab min-w-0 flex-1 justify-center gap-1 whitespace-nowrap px-1.5 py-2 ${mobileView === 'files' ? 'tab-active' : 'tab-idle'}`}
        >
          <FolderTree className="h-3.5 w-3.5" />
          Files
        </button>
      </nav>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside
          className={`${
            mobileView === 'steps' ? 'flex' : 'hidden'
          } min-h-0 w-full flex-1 flex-col bg-surface/60 lg:flex lg:w-[320px] lg:flex-none lg:shrink-0 lg:border-r lg:border-foreground/10`}
        >
          <div className="panel-header">
            <PanelLeft className="h-3.5 w-3.5" />
            Build steps
          </div>
          <StepList steps={steps} running={status === 'running' && !requestError} />
        </aside>

        <section
          className={`${
            mobileView === 'preview' || mobileView === 'code' ? 'flex' : 'hidden'
          } min-h-0 min-w-0 flex-1 flex-col lg:flex`}
        >
          <div className="hidden h-11 shrink-0 items-center gap-2 border-b border-foreground/10 bg-surface/90 px-4 lg:flex">
            <PanelRight className="h-3.5 w-3.5 text-foreground/40" />
            <div
              className="flex items-center gap-1 rounded-lg bg-foreground/5 p-0.5"
              role="tablist"
              aria-label="Project view"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'preview'}
                onClick={() => setActiveView('preview')}
                className={`tab ${activeView === 'preview' ? 'tab-active' : 'tab-idle'}`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'code'}
                onClick={() => setActiveView('code')}
                className={`tab ${activeView === 'code' ? 'tab-active' : 'tab-idle'}`}
              >
                <Code2 className="h-3.5 w-3.5" />
                Code
              </button>
            </div>
          </div>
          <div
            className={`min-h-0 flex-1 flex-col ${
              activeView === 'preview' ? 'flex animate-fade-in' : 'hidden'
            }`}
          >
            <Preview
              files={files}
              status={status}
              template={projectTemplate}
              generating={isSubmitting}
              generationError={requestError}
              streamedChars={streamedChars}
            />
          </div>
          <div
            className={`min-h-0 flex-1 flex-col ${
              activeView === 'code' ? 'flex animate-fade-in' : 'hidden'
            }`}
          >
            <CodeViewer
              file={selectedFile}
              loading={status === 'running' && !requestError}
            />
          </div>
        </section>

        <aside
          className={`${
            mobileView === 'files' ? 'flex' : 'hidden'
          } min-h-0 w-full flex-1 flex-col bg-surface/60 lg:flex lg:w-[280px] lg:flex-none lg:shrink-0 lg:border-l lg:border-foreground/10`}
        >
          <div className="panel-header">
            <FolderTree className="h-3.5 w-3.5" />
            Explorer
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <FileExplorer
              files={files}
              selectedPath={selectedPath}
              onSelect={handleSelectFile}
              running={status === 'running' && !requestError}
            />
          </div>
          {files.length > 0 && (
            <div className="animate-fade-in border-t border-foreground/10 px-4 py-2.5 text-[11px] text-foreground/40">
              {files.filter((f) => f.done).length}/{files.length} files written
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
