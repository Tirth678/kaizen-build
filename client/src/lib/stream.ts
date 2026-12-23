import type { ProjectTemplate } from './types';

const TEMPLATES: ProjectTemplate[] = ['react', 'node', 'terminal'];

function parseTemplate(value: string | null | undefined): ProjectTemplate | null {
  return TEMPLATES.includes(value as ProjectTemplate) ? (value as ProjectTemplate) : null;
}

export interface StreamCallbacks {
  onTemplate?: (template: ProjectTemplate) => void;
  onDelta: (text: string) => void;
  onDone: (content: string) => void;
}

export async function streamRequest(
  url: string,
  body: unknown,
  signal: AbortSignal,
  callbacks: StreamCallbacks,
): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/x-ndjson',
    },
    body: JSON.stringify(body),
    signal,
  });

  const headerTemplate = parseTemplate(response.headers.get('x-koder-template'));
  if (headerTemplate && response.ok) callbacks.onTemplate?.(headerTemplate);

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;
    try {
      const data = (await response.json()) as { error?: unknown };
      if (typeof data.error === 'string' && data.error) message = data.error;
    } catch {
      // Keep the status-based message.
    }
    throw new Error(message);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/x-ndjson') || !response.body) {
    const data = (await response.json()) as {
      content?: unknown;
      template?: unknown;
      error?: unknown;
    };
    if (typeof data.error === 'string') throw new Error(data.error);
    const template = parseTemplate(typeof data.template === 'string' ? data.template : null);
    if (template) callbacks.onTemplate?.(template);
    if (typeof data.content !== 'string') {
      throw new Error('The template service returned no project content.');
    }
    callbacks.onDelta(data.content);
    callbacks.onDone(data.content);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  let finished = false;

  const handleLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let event: { type?: string; text?: string; error?: string; template?: string };
    try {
      event = JSON.parse(trimmed) as typeof event;
    } catch {
      return;
    }
    if (event.type === 'delta' && typeof event.text === 'string') {
      content += event.text;
      callbacks.onDelta(event.text);
    } else if (event.type === 'done') {
      finished = true;
      callbacks.onDone(content);
    } else if (event.type === 'error') {
      throw new Error(typeof event.error === 'string' ? event.error : 'Generation failed.');
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newlineIndex = buffer.indexOf('\n');
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        handleLine(line);
        newlineIndex = buffer.indexOf('\n');
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) handleLine(buffer);
  } finally {
    reader.releaseLock();
  }

  if (!finished) {
    throw new Error('The generation stream ended unexpectedly. Please retry.');
  }
}
