import { WebContainer, type FileSystemTree } from '@webcontainer/api';
import type { BuildFile } from './types';

let instance: Promise<WebContainer> | null = null;
let devProcess: Awaited<ReturnType<WebContainer['spawn']>> | null = null;
let mountedEntries: string[] = [];
let onServerReady: ((url: string) => void) | null = null;
let serverReadyListenerAdded = false;

export function getWebContainer() {
  return (instance ??= WebContainer.boot());
}

function createFileTree(files: BuildFile[]): FileSystemTree {
  const contents = new Map<string, string>();

  for (const file of files) {
    const path = file.path.replace(/\\/g, '/');
    const segments = path.split('/');
    if (
      !path ||
      path.startsWith('/') ||
      segments.some((segment) => !segment || segment === '.' || segment === '..')
    ) {
      throw new Error(`Invalid project file path: ${file.path}`);
    }
    contents.set(segments.join('/'), file.content);
  }

  if (!contents.has('package.json')) {
    contents.set(
      'package.json',
      JSON.stringify({
        name: 'generated-app',
        private: true,
        type: 'module',
        scripts: { dev: 'vite' },
        dependencies: { react: '^18.3.1', 'react-dom': '^18.3.1' },
        devDependencies: {
          '@vitejs/plugin-react': '^5.1.1',
          vite: '^7.3.7',
        },
      }),
    );
  }

  if (!contents.has('index.html')) {
    contents.set(
      'index.html',
      '<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Preview</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
    );
  }

  if (!contents.has('src/main.tsx') && contents.has('src/App.tsx')) {
    contents.set(
      'src/main.tsx',
      "import { StrictMode } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './App';\n\ncreateRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);\n",
    );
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
      if (!existing) directory[segment] = { directory: {} };
      directory = directory[segment].directory;
    }
    const name = segments.at(-1)!;
    if (directory[name]) {
      throw new Error(`Duplicate project file path: ${path}`);
    }
    directory[name] = { file: { contents: content } };
  }

  return tree;
}

export async function startProject(
  files: BuildFile[],
  onLog: (chunk: string) => void,
  onReady: (url: string) => void,
) {
  const webcontainer = await getWebContainer();
  const tree = createFileTree(files);

  if (!serverReadyListenerAdded) {
    webcontainer.on('server-ready', (_port, url) => onServerReady?.(url));
    serverReadyListenerAdded = true;
  }
  onServerReady = onReady;

  if (devProcess) {
    devProcess.kill();
    devProcess = null;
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

  const dev = await webcontainer.spawn('npm', ['run', 'dev', '--', '--host', '0.0.0.0']);
  devProcess = dev;
  void dev.output
    .pipeTo(new WritableStream<string>({ write: onLog }))
    .catch((error: unknown) => {
      onLog(`\n[preview output error] ${error instanceof Error ? error.message : String(error)}\n`);
    });
  void dev.exit.then((exitCode) => {
    if (devProcess === dev) devProcess = null;
    if (exitCode !== 0) onLog(`\n[dev server exited with code ${exitCode}]\n`);
  });
}
