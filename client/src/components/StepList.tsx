import { useEffect, useRef } from 'react';
import type { BuildStep } from '../lib/types';

export enum StepType {
  CreateFile,
  CreateFolder,
  EditFile,
  DeleteFile,
  RunScript
}

export interface Step {
  id: number;
  title: string;
  description: string;
  type: StepType;
  status: 'pending' | 'in-progress' | 'completed';
  code?: string;
}

function StatusDot({ status }: { status: BuildStep['status'] }) {
  if (status === 'done') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="shrink-0 text-primary">
        <circle cx="12" cy="12" r="10" />
        <path d="m8.5 12.5 2.5 2.5 5-5" />
      </svg>
    );
  }
  if (status === 'running') {
    return (
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </span>
    );
  }
  return (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center">
      <span className="h-2 w-2 rounded-full bg-foreground/30" />
    </span>
  );
}

function Step({ step }: { step: BuildStep }) {
  const collapsed = step.status === 'pending';
  return (
    <div
      className={`relative pl-7 transition-opacity ${collapsed ? 'opacity-40' : 'opacity-100'}`}
    >
      <span className="absolute left-[7px] top-6 bottom-0 w-px bg-foreground/10" aria-hidden />
      <div className="absolute left-0 top-0.5 flex h-4 w-4 items-center justify-center bg-background">
        <StatusDot status={step.status} />
      </div>
      <p className={`text-[13px] font-medium ${step.status === 'running' ? 'text-foreground' : 'text-foreground/80'}`}>
        {step.title}
      </p>
      {!collapsed && step.lines.length > 0 && (
        <div className="mt-1.5 space-y-1 pb-3">
          {step.lines.map((line, i) => (
            <p
              key={`${step.id}-${i}`}
              className="animate-[fadeIn_0.25s_ease-out] font-mono text-[11px] leading-relaxed text-foreground/55"
            >
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function StepList({ steps, running }: { steps: BuildStep[]; running: boolean }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [steps]);

  return (
    <div className="space-y-5 overflow-y-auto px-4 py-4">
      {steps.length === 0 && (
        <p className="px-2 text-xs text-foreground/40">
          Your build steps will show up here
        </p>
      )}
      {steps.map((step) => (
        <Step key={step.id} step={step} />
      ))}
      {running && (
        <div className="flex items-center gap-2 pl-7 text-xs text-foreground/55">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
          working…
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
