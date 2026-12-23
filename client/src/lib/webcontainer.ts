import { WebContainer, type FileSystemTree } from '@webcontainer/api';
import type { BuildFile, ProjectTemplate } from './types';

const webContainerPromiseKey = '__kaizenBuildWebContainerPromise' as const;
type WebContainerGlobal = typeof globalThis & {
  [webContainerPromiseKey]?: Promise<WebContainer>;
};
const webContainerGlobal = globalThis as WebContainerGlobal;
let projectProcess: Awaited<ReturnType<WebContainer['spawn']>> | null = null;
let mountedEntries: string[] = [];
let onServerReady: ((url: string) => void) | null = null;
let onProjectLog: ((chunk: string) => void) | null = null;
let serverReadyListenerAdded = false;
let projectQueue: Promise<void> = Promise.resolve();

export function getWebContainer() {
  if (!globalThis.crossOriginIsolated) {
    return Promise.reject(
      new Error(
        'WebContainer requires cross-origin isolation. Serve the app with COOP and COEP headers.',
      ),
    );
  }
  if (!webContainerGlobal[webContainerPromiseKey]) {
    const bootPromise = WebContainer.boot();
    webContainerGlobal[webContainerPromiseKey] = bootPromise;
    void bootPromise.catch(() => {
      if (webContainerGlobal[webContainerPromiseKey] === bootPromise) {
        delete webContainerGlobal[webContainerPromiseKey];
      }
    });
  }
  return webContainerGlobal[webContainerPromiseKey]!;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeRelativePath(filePath: string) {
  const path = filePath.replace(/\\/g, '/');
  const segments = path.split('/');
  if (
    !path ||
    path.startsWith('/') ||
    /^[a-zA-Z]:/.test(path) ||
    segments.some((segment) => !segment || segment === '.' || segment === '..')
  ) {
    throw new Error(`Invalid project file path: ${filePath}`);
  }
  return segments.join('/');
}

function createFileTree(files: BuildFile[], template: ProjectTemplate): FileSystemTree {
  if (files.length === 0) {
    throw new Error('The project did not generate any files.');
  }

  const contents = new Map<string, string>();

  for (const file of files) {
    contents.set(normalizeRelativePath(file.path), file.content);
  }

  let manifest: Record<string, unknown> = {};
  const packageJson = contents.get('package.json');
  if (packageJson) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(packageJson);
    } catch {
      throw new Error('The generated package.json is not valid JSON.');
    }
    if (!isRecord(parsed)) {
      throw new Error('The generated package.json must contain a JSON object.');
    }
    manifest = parsed;
  }

  const scripts = isRecord(manifest.scripts) ? manifest.scripts : {};
  if (template === 'react') {
    const dependencies = isRecord(manifest.dependencies) ? manifest.dependencies : {};
    const devDependencies = isRecord(manifest.devDependencies)
      ? manifest.devDependencies
      : {};
    manifest.dependencies = {
      react: '^18.3.1',
      'react-dom': '^18.3.1',
      ...dependencies,
    };
    manifest.devDependencies = {
      vite: '^7.3.7',
      '@vitejs/plugin-react': '^5.1.1',
      ...devDependencies,
    };
    scripts.dev ??= 'vite';
  } else if (typeof scripts.start !== 'string') {
    const entry = [
      'src/index.js',
      'src/server.js',
      'index.js',
      'server.js',
      'app.js',
      'main.js',
    ].find((path) => contents.has(path));
    if (!entry) {
      throw new Error('The project needs a "start" script in package.json.');
    }
    scripts.start = `node ${entry}`;
  }
  manifest.scripts = scripts;
  contents.set('package.json', JSON.stringify(manifest, null, 2));

  if (template === 'react') {
    const hasViteConfig = [
      'vite.config.ts',
      'vite.config.js',
      'vite.config.mts',
      'vite.config.mjs',
    ].some((path) => contents.has(path));
    if (!hasViteConfig) {
      contents.set(
        'vite.config.js',
        "import { defineConfig } from 'vite';\nimport react from '@vitejs/plugin-react';\n\nexport default defineConfig({\n  plugins: [react()],\n  server: { host: '0.0.0.0', allowedHosts: true },\n});\n",
      );
    }

    const appFile = ['src/App.tsx', 'src/App.jsx'].find((path) => contents.has(path));
    if (
      !contents.has('src/main.tsx') &&
      !contents.has('src/main.jsx') &&
      appFile
    ) {
      contents.set(
        'src/main.tsx',
        `import { StrictMode } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './${appFile.slice('src/'.length).replace(/\.[^.]+$/, '')}';\n\ncreateRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);\n`,
      );
    }

    if (!contents.has('index.html')) {
      const entry = contents.has('src/main.jsx') ? 'main.jsx' : 'main.tsx';
      contents.set(
        'index.html',
        `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Preview</title></head><body><div id="root"></div><script type="module" src="/src/${entry}"></script></body></html>`,
      );
    }
  }

  if (template === 'react') {
    const html = contents.get('index.html') ?? '';
    const hook =
      '<script>(function(){var send=function(p){p.source="koder-preview";try{parent.postMessage(p,"*")}catch(e){}};window.addEventListener("error",function(e){var err=e.error||{};send({type:"error",message:(err&&err.message)||e.message||"Runtime error",stack:(err&&err.stack)||""})});window.addEventListener("unhandledrejection",function(e){var r=e.reason;send({type:"error",message:(r&&r.message)||String(r||"Unhandled rejection"),stack:(r&&r.stack)||""})});})();</script>';
    if (/<head[^>]*>/i.test(html)) {
      contents.set('index.html', html.replace(/<head[^>]*>/i, (match) => `${match}${hook}`));
    } else if (/<html[^>]*>/i.test(html)) {
      contents.set('index.html', html.replace(/<html[^>]*>/i, (match) => `${match}${hook}`));
    } else {
      contents.set('index.html', `${hook}${html}`);
    }
  }

  const tree: FileSystemTree = {};
  for (const [path, content] of contents) {
    const segments = path.split('/');
    let directory = tree;
    for (const segment of segments.slice(0, -1)) {
      const existing = directory[segment];
      if (existing && 'file' in existing) {
        throw new Error(`Project path conflicts with a file: ${segment}`);
      }
      const child = existing ?? { directory: {} };
      if (!existing) directory[segment] = child;
      if (!('directory' in child)) {
        throw new Error(`Project path conflicts with a non-directory: ${segment}`);
      }
      directory = child.directory;
    }
    const name = segments[segments.length - 1];
    if (directory[name]) {
      throw new Error(`Duplicate project file path: ${path}`);
    }
    directory[name] = { file: { contents: content } };
  }

  return tree;
}

export async function startProject(
  files: BuildFile[],
  template: ProjectTemplate,
  onLog: (chunk: string) => void,
  onReady: (url: string) => void,
) {
  const operation = projectQueue.then(() =>
    runProject(files, template, onLog, onReady),
  );
  projectQueue = operation.catch(() => undefined);
  return operation;
}

export async function updateProjectFiles(
  files: Pick<BuildFile, 'path' | 'content'>[],
) {
  const operation = projectQueue.then(async () => {
    const paths = new Set<string>();
    const updates = files.map((file) => {
      const path = normalizeRelativePath(file.path);
      if (paths.has(path)) {
        throw new Error(`Duplicate project file path: ${path}`);
      }
      paths.add(path);
      return { path, content: file.content };
    });
    if (updates.length === 0) {
      throw new Error('The project edit did not include any files.');
    }

    const webcontainer = await getWebContainer();
    for (const file of updates) {
      await webcontainer.fs.writeFile(file.path, file.content);
    }
  });
  projectQueue = operation.catch(() => undefined);
  return operation;
}

async function runProject(
  files: BuildFile[],
  template: ProjectTemplate,
  onLog: (chunk: string) => void,
  onReady: (url: string) => void,
) {
  const webcontainer = await getWebContainer();
  const tree = createFileTree(files, template);

  if (!serverReadyListenerAdded) {
    webcontainer.on('server-ready', (_port, url) => onServerReady?.(url));
    webcontainer.on('error', (error) => {
      onProjectLog?.(`\n[WebContainer error] ${error.message}\n`);
    });
    serverReadyListenerAdded = true;
  }
  onServerReady = onReady;
  onProjectLog = onLog;

  if (projectProcess) {
    projectProcess.kill();
    projectProcess = null;
  }

  for (const entry of mountedEntries) {
    await webcontainer.fs.rm(`/${entry}`, { recursive: true });
  }
  await webcontainer.mount(tree);
  mountedEntries = Object.keys(tree);

  const install = await webcontainer.spawn('npm', ['install']);
  const installOutput = install.output.pipeTo(
    new WritableStream<string>({ write: onLog }),
  );
  const installExitCode = await install.exit;
  await installOutput;
  if (installExitCode !== 0) {
    throw new Error(`npm install failed with exit code ${installExitCode}.`);
  }

  const script = template === 'react' ? 'dev' : 'start';
  onLog(`\n$ npm run ${script}${template === 'react' ? ' -- --host 0.0.0.0' : ''}\n`);
  const args =
    template === 'react'
      ? ['run', script, '--', '--host', '0.0.0.0']
      : ['run', script];
  const process = await webcontainer.spawn('npm', args, {
    env: {
      __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: '.webcontainer-api.io,localhost,127.0.0.1',
    },
  });
  projectProcess = process;
  void process.output
    .pipeTo(new WritableStream<string>({ write: onLog }))
    .catch((error: unknown) => {
      onLog(`\n[preview output error] ${error instanceof Error ? error.message : String(error)}\n`);
    });
  void process.exit.then((exitCode) => {
    if (projectProcess === process) projectProcess = null;
    onLog(`\n[process exited with code ${exitCode}]\n`);
  });
}
