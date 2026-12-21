import type { BuildFile, BuildStep, PlannedStep, StepStatus } from './types';

interface EngineCallbacks {
  onStep: (steps: BuildStep[]) => void;
  onFiles: (files: BuildFile[]) => void;
  onDone: () => void;
}

export class BuildEngine {
  private steps: BuildStep[] = [];
  private files: BuildFile[] = [];
  private timers: number[] = [];
  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  cancel() {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
  }

  private at(delay: number, fn: () => void) {
    this.timers.push(window.setTimeout(fn, delay));
  }

  private setStepStatus(id: string, status: StepStatus) {
    this.steps = this.steps.map((s) => (s.id === id ? { ...s, status } : s));
    this.callbacks.onStep(this.steps);
  }

  private appendLine(id: string, line: string) {
    this.steps = this.steps.map((s) =>
      s.id === id ? { ...s, lines: [...s.lines, line] } : s,
    );
    this.callbacks.onStep(this.steps);
  }

  private streamFile(path: string, content: string, chunkSize: number, interval: number) {
    const entry = this.files.find((f) => f.path === path);
    if (!entry) return;
    let offset = 0;
    const tick = () => {
      if (offset >= content.length) {
        this.files = this.files.map((f) =>
          f.path === path ? { ...f, content, done: true } : f,
        );
        this.callbacks.onFiles(this.files);
        return;
      }
      offset = Math.min(offset + chunkSize, content.length);
      const partial = content.slice(0, offset);
      this.files = this.files.map((f) =>
        f.path === path ? { ...f, content: partial } : f,
      );
      this.callbacks.onFiles(this.files);
      this.timers.push(window.setTimeout(tick, interval));
    };
    tick();
  }

  run(plan: PlannedStep[]) {
    this.cancel();
    this.steps = plan.map((p) => ({
      id: p.id,
      title: p.title,
      lines: [],
      status: 'pending' as StepStatus,
    }));
    this.files = plan
      .filter((p) => p.file)
      .map((p) => ({
        path: p.file!.path,
        language: p.file!.language,
        content: '',
        totalLength: p.file!.content.length,
        done: false,
      }));
    this.callbacks.onStep(this.steps);
    this.callbacks.onFiles(this.files);

    let clock = 300;
    const LINE_DELAY = 320;
    const CHUNK_INTERVAL = 24;

    plan.forEach((planned) => {
      const stepId = planned.id;
      this.at(clock, () => this.setStepStatus(stepId, 'running'));
      clock += 350;

      planned.lines.forEach((line) => {
        this.at(clock, () => this.appendLine(stepId, line));
        clock += LINE_DELAY;
      });

      if (planned.file) {
        const file = planned.file;
        this.at(clock, () => {
          this.streamFile(file.path, file.content, 90, CHUNK_INTERVAL);
        });
        clock += Math.ceil(file.content.length / 90) * CHUNK_INTERVAL + 300;
      }

      this.at(clock, () => this.setStepStatus(stepId, 'done'));
      clock += 250;
    });

    this.at(clock, () => this.callbacks.onDone());
  }
}
