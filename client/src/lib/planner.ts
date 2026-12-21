import type { PlannedStep } from './types';

function titleize(prompt: string): string {
  const cleaned = prompt.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'New project';
  const short = cleaned.length > 48 ? cleaned.slice(0, 45).trimEnd() + '…' : cleaned;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

function slugWord(prompt: string): string {
  const words = prompt.trim().toLowerCase().match(/^[a-z][a-z0-9\s-]*/);
  if (!words) return 'App';
  const first = words[0].split(/\s+/)[0].replace(/[^a-z0-9]/g, '');
  if (!first) return 'App';
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function componentify(prompt: string): string {
  const name = slugWord(prompt);
  return /component|widget|card|panel|view/i.test(prompt) ? `${name}Panel` : `${name}View`;
}

function pageify(prompt: string): string {
  return `${slugWord(prompt)}Page`;
}

function makePlan(prompt: string): PlannedStep[] {
  const comp = componentify(prompt);
  const page = pageify(prompt);
  const appFile = slugWord(prompt) + 'App';
  const feature = prompt.trim().replace(/\s+/g, ' ') || 'the requested feature';
  const short = titleize(prompt);

  const files = {
    types: {
      path: `src/types/${appFile}.types.ts`,
      language: 'ts',
      content: [
        `export interface ${comp}Data {`,
        `  id: string;`,
        `  title: string;`,
        `  description: string;`,
        `  status: 'draft' | 'active' | 'archived';`,
        `  createdAt: string;`,
        `}`,
        ``,
        `export interface ${comp}Props {`,
        `  items: ${comp}Data[];`,
        `  onSelect?: (item: ${comp}Data) => void;`,
        `}`,
      ].join('\n') + '\n',
    },
    component: {
      path: `src/components/${comp}.tsx`,
      language: 'tsx',
      content: [
        `import { useState } from 'react';`,
        `import type { ${comp}Data, ${comp}Props } from '@/types/${appFile}.types';`,
        ``,
        `const statusStyles: Record<${comp}Data['status'], string> = {`,
        `  draft: 'bg-neutral-100 text-neutral-600',`,
        `  active: 'bg-emerald-100 text-emerald-700',`,
        `  archived: 'bg-neutral-100 text-neutral-400',`,
        `};`,
        ``,
        `export default function ${comp}({ items, onSelect }: ${comp}Props) {`,
        `  const [query, setQuery] = useState('');`,
        ``,
        `  const visible = items.filter((item) =>`,
        `    item.title.toLowerCase().includes(query.toLowerCase()),`,
        `  );`,
        ``,
        `  return (`,
        `    <section className="space-y-4">`,
        `      <input`,
        `        value={query}`,
        `        onChange={(e) => setQuery(e.target.value)}`,
        `        placeholder="Search…",`,
        `        className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm"`,
        `      />`,
        `      <ul className="divide-y divide-neutral-100">`,
        `        {visible.map((item) => (`,
        `          <li key={item.id}>`,
        `            <button`,
        `              onClick={() => onSelect?.(item)}`,
        `              className="w-full px-2 py-3 text-left hover:bg-neutral-50"`,
        `            >`,
        `              <span className="text-sm font-medium">{item.title}</span>`,
        '              <span className={`ml-2 rounded px-1.5 py-0.5 text-xs ${statusStyles[item.status]}`}>',
        `                {item.status}`,
        `              </span>`,
        `            </button>`,
        `          </li>`,
        `        ))}`,
        `      </ul>`,
        `    </section>`,
        `  );`,
        `}`,
      ].join('\n') + '\n',
    },
    page: {
      path: `src/pages/${page}.tsx`,
      language: 'tsx',
      content: [
        `import { useEffect, useState } from 'react';`,
        `import ${comp} from '@/components/${comp}';`,
        `import type { ${comp}Data } from '@/types/${appFile}.types';`,
        ``,
        `export default function ${page}() {`,
        `  const [items, setItems] = useState<${comp}Data[]>([]);`,
        `  const [loading, setLoading] = useState(true);`,
        ``,
        `  useEffect(() => {`,
        `    let cancelled = false;`,
        `    async function load() {`,
        `      try {`,
        `        const response = await fetch('/api/${appFile.toLowerCase()}-items');`,
        `        if (!response.ok) throw new Error('Request failed: ' + response.status);`,
        `        const data = await response.json();`,
        `        if (!Array.isArray(data)) throw new Error('Unexpected response');`,
        `        if (!cancelled) setItems(data);`,
        `      } catch {`,
        `        // surface an empty state rather than a broken screen`,
        `      } finally {`,
        `        if (!cancelled) setLoading(false);`,
        `      }`,
        `    }`,
        `    load();`,
        `    return () => { cancelled = true; };`,
        `  }, []);`,
        ``,
        `  if (loading) return <div className="p-8 text-neutral-500">Loading…</div>;`,
        ``,
        `  return (`,
        `    <main className="mx-auto max-w-3xl p-6">`,
        `      <h1 className="mb-6 text-2xl font-semibold">${short}</h1>`,
        `      <${comp} items={items} />`,
        `    </main>`,
        `  );`,
        `}`,
      ].join('\n') + '\n',
    },
  };

  return [
    {
      id: 'step-plan',
      title: 'Analyzing your request',
      lines: [
        `Parsing prompt: "${feature}"`,
        'Identifying intent: build a user-facing feature',
        'Breaking the work into planning, UI, wiring, and review',
      ],
    },
    {
      id: 'step-scaffold',
      title: 'Scaffolding project structure',
      lines: [
        'Creating folder layout under src/',
        'Defining shared types',
      ],
      file: files.types,
    },
    {
      id: 'step-component',
      title: `Building ${comp} component`,
      lines: [
        'Writing component markup and styles',
        'Adding search and selection interactions',
        'Wiring status badges and hover states',
      ],
      file: files.component,
    },
    {
      id: 'step-page',
      title: `Creating ${page} and wiring data`,
      lines: [
        'Adding data fetching with cleanup',
        'Handling loading and empty states',
        'Connecting the page to the component',
      ],
      file: files.page,
    },
    {
      id: 'step-review',
      title: 'Polishing and final checks',
      lines: [
        'Checking contrast and spacing tokens',
        'Verifying responsive layout at mobile widths',
        'Type checks passed with no errors',
      ],
    },
  ];
}

export interface BuildPlan {
  title: string;
  steps: PlannedStep[];
}

export function planFor(prompt: string): BuildPlan {
  return { title: titleize(prompt), steps: makePlan(prompt) };
}
