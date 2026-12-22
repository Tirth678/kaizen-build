export type StepStatus = 'pending' | 'running' | 'done';
export type ProjectTemplate = 'react' | 'node' | 'terminal';

export interface PlannedFile {
  path: string;
  language: string;
  content: string;
}

export interface PlannedStep {
  id: string;
  title: string;
  lines: string[];
  file?: PlannedFile;
}

export interface BuildStep {
  id: string;
  title: string;
  lines: string[];
  status: StepStatus;
}

export interface BuildFile {
  path: string;
  language: string;
  content: string;
  totalLength: number;
  done: boolean;
}

export type BuildStatus = 'idle' | 'running' | 'done';
