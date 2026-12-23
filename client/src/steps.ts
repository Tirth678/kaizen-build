import { Step, StepType } from './types/types';
import type { BuildFile, BuildStep } from './lib/types';
/*
 * Parse input XML and convert it into steps.
 * Eg: Input - 
 * <koderArtifact id=\"project-import\" title=\"Project Files\">
 *  <koderAction type=\"file\" filePath=\"eslint.config.js\">
 *      import js from '@eslint/js';\nimport globals from 'globals';\n
 *  </koderAction>
 * <koderAction type="shell">
 *      node index.js
 * </koderAction>
 * </koderArtifact>
 * 
 * Output - 
 * [{
 *      title: "Project Files",
 *      status: "Pending"
 * }, {
 *      title: "Create eslint.config.js",
 *      type: StepType.CreateFile,
 *      code: "import js from '@eslint/js';\nimport globals from 'globals';\n"
 * }, {
 *      title: "Run command",
 *      code: "node index.js",
 *      type: StepType.RunScript
 * }]
 * 
 * The input can have strings in the middle they need to be ignored
 */

export function parseXml(response: string): Step[] {
    // Extract the XML content between <koderArtifact> tags
    const xmlMatch = response.match(/<koderArtifact[^>]*>([\s\S]*?)<\/koderArtifact>/);
    
    if (!xmlMatch) {
      return [];
    }
  
    const xmlContent = xmlMatch[1];
    const steps: Step[] = [];
    let stepId = 1;
  
    // Extract artifact title
    const titleMatch = response.match(/title="([^"]*)"/);
    const artifactTitle = titleMatch ? titleMatch[1] : 'Project Files';
  
    // Add initial artifact step
    steps.push({
      id: stepId++,
      title: artifactTitle,
      description: '',
      type: StepType.CreateFolder,
      status: 'pending'
    });
  
    // Regular expression to find koderAction elements
    const actionRegex = /<koderAction\s+type="([^"]*)"(?:\s+filePath="([^"]*)")?>([\s\S]*?)<\/koderAction>/g;
    
    let match;
    while ((match = actionRegex.exec(xmlContent)) !== null) {
      const [, type, filePath, content] = match;
  
      if (type === 'file') {
        // File creation step
        steps.push({
          id: stepId++,
          title: `Create ${filePath || 'file'}`,
          description: '',
          type: StepType.CreateFile,
          status: 'pending',
          code: content.trim(),
          path: filePath
        });
      } else if (type === 'shell') {
        // Shell command step
        steps.push({
          id: stepId++,
          title: 'Run command',
          description: '',
          type: StepType.RunScript,
          status: 'pending',
          code: content.trim()
        });
      }
    }
  
    return steps;
  }
export interface PartialArtifact {
  title: string;
  steps: BuildStep[];
  files: BuildFile[];
  complete: boolean;
}

function languageForPath(path: string) {
  return path.split('.').pop()?.toLowerCase() || 'text';
}

export function parsePartialArtifact(response: string): PartialArtifact | null {
  const openMatch = /<koderArtifact\b([^>]*)>/.exec(response);
  if (!openMatch) return null;

  const artifactAttrs = openMatch[1];
  const title = /title="([^"]*)"/.exec(artifactAttrs)?.[1] || 'Project Files';
  const bodyStart = openMatch.index + openMatch[0].length;
  const closeIndex = response.indexOf('</koderArtifact>', bodyStart);
  const complete = closeIndex !== -1;
  const body = response.slice(bodyStart, complete ? closeIndex : response.length);

  const openings: Array<{ attrs: string; index: number; end: number }> = [];
  const openRe = /<koderAction\b([^>]*)>/g;
  let match: RegExpExecArray | null;
  while ((match = openRe.exec(body)) !== null) {
    openings.push({
      attrs: match[1],
      index: match.index,
      end: match.index + match[0].length,
    });
  }

  const steps: BuildStep[] = [
    {
      id: 'step-1',
      title,
      lines: [],
      status: complete || openings.length > 0 ? 'done' : 'running',
    },
  ];
  const files: BuildFile[] = [];

  openings.forEach((opening, i) => {
    const nextStart = openings[i + 1]?.index ?? body.length;
    const close = body.indexOf('</koderAction>', opening.end);
    const closed = close !== -1 && close <= nextStart;
    const contentEnd = closed ? close : nextStart;
    const rawCode = body.slice(opening.end, contentEnd);
    const code = closed ? rawCode.trim() : rawCode.replace(/^\s*\n/, '');
    const type = /type="([^"]*)"/.exec(opening.attrs)?.[1] ?? '';
    const filePath = /filePath="([^"]*)"/.exec(opening.attrs)?.[1];
    const id = `step-${i + 2}`;

    if (type === 'file' && filePath) {
      steps.push({
        id,
        title: `Create ${filePath}`,
        lines: [],
        status: closed ? 'done' : 'running',
      });
      files.push({
        path: filePath,
        language: languageForPath(filePath),
        content: code,
        totalLength: code.length,
        done: closed,
      });
    } else if (type === 'shell') {
      steps.push({
        id,
        title: 'Run command',
        lines: code.split('\n').filter(Boolean),
        status: closed ? 'done' : 'running',
      });
    }
  });

  return { title, steps, files, complete };
}
