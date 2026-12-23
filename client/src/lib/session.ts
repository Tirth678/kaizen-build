import type { BuildFile, BuildStatus, BuildStep, ProjectTemplate } from './types';

const STORAGE_KEY = 'buildstream:session:v1';
const MAX_SESSION_LENGTH = 4_500_000;
const TEMPLATES: ProjectTemplate[] = ['react', 'node', 'terminal'];
const STATUSES: BuildStatus[] = ['idle', 'running', 'done'];
const STEP_STATUSES: BuildStep['status'][] = ['pending', 'running', 'done'];

export interface CachedSession {
  id: string;
  title: string;
  prompt: string;
  projectTemplate: ProjectTemplate;
  status: BuildStatus;
  steps: BuildStep[];
  files: BuildFile[];
  selectedPath: string | null;
  activeView: 'preview' | 'code';
  createdAt: number;
  updatedAt: number;
}

export function createSessionId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStep(value: unknown): BuildStep | null {
  if (!isRecord(value)) return null;
  const { id, title, lines, status } = value;
  if (
    typeof id !== 'string' ||
    typeof title !== 'string' ||
    !Array.isArray(lines) ||
    !lines.every((line): line is string => typeof line === 'string') ||
    !STEP_STATUSES.includes(status as BuildStep['status'])
  ) {
    return null;
  }
  return { id, title, lines, status: status as BuildStep['status'] };
}

function parseFile(value: unknown): BuildFile | null {
  if (!isRecord(value)) return null;
  const { path, language, content, totalLength, done } = value;
  if (
    typeof path !== 'string' ||
    typeof language !== 'string' ||
    typeof content !== 'string' ||
    typeof totalLength !== 'number' ||
    typeof done !== 'boolean'
  ) {
    return null;
  }
  return { path, language, content, totalLength, done };
}

export function loadSession(): CachedSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;

    const {
      id,
      title,
      prompt,
      projectTemplate,
      status,
      steps,
      files,
      selectedPath,
      activeView,
      createdAt,
      updatedAt,
    } = parsed;

    if (
      typeof id !== 'string' ||
      typeof title !== 'string' ||
      typeof prompt !== 'string' ||
      !TEMPLATES.includes(projectTemplate as ProjectTemplate) ||
      !STATUSES.includes(status as BuildStatus) ||
      !Array.isArray(steps) ||
      !Array.isArray(files) ||
      (selectedPath !== null && typeof selectedPath !== 'string') ||
      (activeView !== 'preview' && activeView !== 'code')
    ) {
      return null;
    }

    const parsedSteps = steps.map(parseStep);
    const parsedFiles = files.map(parseFile);
    if (parsedSteps.some((step) => step === null) || parsedFiles.some((file) => file === null)) {
      return null;
    }

    return {
      id,
      title,
      prompt,
      projectTemplate: projectTemplate as ProjectTemplate,
      status: status as BuildStatus,
      steps: parsedSteps as BuildStep[],
      files: parsedFiles as BuildFile[],
      selectedPath,
      activeView,
      createdAt: typeof createdAt === 'number' ? createdAt : Date.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveSession(session: CachedSession) {
  try {
    const serialized = JSON.stringify(session);
    if (serialized.length > MAX_SESSION_LENGTH) return;
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Ignore quota or privacy-mode failures; the session still works in memory.
  }
}

export function clearSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}
