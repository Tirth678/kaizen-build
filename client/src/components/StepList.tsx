import { useEffect, useRef } from 'react';
import { Check, Loader2 } from 'lucide-react';
import type { BuildStep } from '../lib/types';

function StatusIcon({ status }: { status: BuildStep['status'] }) {
  if (status === 'done') {
    return (
      <span className="flex h-4 w-4 animate-scale-in items-center justify-center rounded-full bg-primary/15 text-primary">
        <Check className="h-2.5 w-2.5" strokeWidth={3} />
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span className="flex h-4 w-4 items-center justify-center text-primary">
        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.5} />
      </span>
    );
  }
  return (
    <span className="flex h-4 w-4 items-center justify-center">
      <span className="h-1.5 w-1.5 rounded-full bg-foreground/25" />
    </span>
  );
}

function Step({ step, isLast }: { step: BuildStep; isLast: boolean }) {
  const collapsed = step.status === 'pending';
  const running = step.status === 'running';
  return (
    <div
      className={`relative animate-fade-in-up pl-7 transition-opacity duration-300 ${
        collapsed ? 'opacity-45' : 'opacity-100'
      }`}
    >
      {!isLast && (
        <span
          className="absolute bottom-0 left-[7px] top-5 w-px bg-gradient-to-b from-foreground/10 to-foreground/5"
          aria-hidden
        />
      )}
      <div className="absolute left-0 top-0.5 flex h-4 w-4 items-center justify-center bg-surface">
        <StatusIcon status={step.status} />
      </div>
      <p
        className={`text-[13px] font-medium transition-colors duration-200 ${
          running
            ? 'text-primary'
            : step.status === 'done'
              ? 'text-foreground/85'
              : 'text-foreground/70'
        }`}
      >
        {step.title}
      </p>
      {!collapsed && step.lines.length > 0 && (
        <div className="mt-1.5 space-y-1 rounded-lg border border-foreground/5 bg-background/50 px-2.5 py-2">
          {step.lines.map((line, i) => (
            <p
              key={`${step.id}-${i}`}
              className="animate-fade-in break-words font-mono text-[11px] leading-relaxed text-foreground/55"
            >
              {line}
            </p>
          ))}
        </div>
      )}
      {!collapsed && step.lines.length === 0 && !isLast && <div className="pb-3" />}
    </div>
  );
}

export function StepList({ steps, running }: { steps: BuildStep[]; running: boolean }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [steps]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4">
      {steps.length === 0 && (
        <div className="animate-fade-in flex flex-col items-center gap-2 px-4 py-8 text-center">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-primary" />
          <p className="text-xs text-foreground/40">
            Your build steps will show up here
          </p>
        </div>
      )}
      <div className="space-y-4">
        {steps.map((step, i) => (
          <Step key={step.id} step={step} isLast={i === steps.length - 1} />
        ))}
      </div>
      {running && (
        <div className="mt-4 flex animate-fade-in items-center gap-2 pl-7 text-xs text-foreground/55">
          <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-primary" />
          working…
        </div>
      )}
      {!running && steps.length > 0 && <div className="h-1" />}
      <div ref={endRef} />
    </div>
  );
}
