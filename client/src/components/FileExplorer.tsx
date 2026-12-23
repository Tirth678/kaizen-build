import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, FileText, Folder, FolderOpen } from 'lucide-react';
import type { BuildFile } from '../lib/types';

interface TreeNode {
  name: string;
  path: string;
  children: Map<string, TreeNode>;
  file: BuildFile | null;
}

function buildTree(files: BuildFile[]): TreeNode {
  const root: TreeNode = { name: '', path: '', children: new Map(), file: null };
  for (const file of files) {
    const parts = file.path.split('/');
    let node = root;
    parts.forEach((part: string, i: number) => {
      const path = parts.slice(0, i + 1).join('/');
      let child = node.children.get(part);
      if (!child) {
        child = { name: part, path, children: new Map(), file: null };
        node.children.set(part, child);
      }
      node = child;
    });
    node.file = file;
  }
  return root;
}

function Node({
  node,
  depth,
  selectedPath,
  onSelect,
  openMap,
  toggle,
}: {
  node: TreeNode;
  depth: number;
  selectedPath: string | null;
  onSelect: (file: BuildFile) => void;
  openMap: Set<string>;
  toggle: (path: string) => void;
}) {
  const isFolder = node.children.size > 0;
  const open = node.path === '' || openMap.has(node.path);
  const active = node.file && node.file.path === selectedPath;

  return (
    <div>
      {node.name && (
        <button
          onClick={() => (isFolder ? toggle(node.path) : node.file && onSelect(node.file))}
          className={`group flex w-full animate-fade-in items-center gap-1.5 rounded-lg py-2 pr-2 text-left text-[13px] transition-colors duration-150 sm:py-1.5 ${
            active
              ? 'bg-primary/10 text-primary'
              : 'text-foreground/65 hover:bg-foreground/5 hover:text-foreground'
          }`}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
        >
          <span className="flex w-3.5 shrink-0 items-center justify-center text-foreground/40">
            {isFolder && (
              <ChevronRight
                className={`h-3 w-3 transition-transform duration-200 ${
                  open ? 'rotate-90' : ''
                }`}
                strokeWidth={2.5}
              />
            )}
          </span>
          {isFolder ? (
            open ? (
              <FolderOpen
                className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                  active ? 'text-primary' : 'text-primary/70'
                }`}
              />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-foreground/45" />
            )
          ) : (
            <FileText
              className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                active ? 'text-primary' : 'text-foreground/40 group-hover:text-foreground/60'
              }`}
            />
          )}
          <span className="truncate">{node.name}</span>
          {node.file && !node.file.done && (
            <span className="ml-auto h-1.5 w-1.5 shrink-0 animate-pulse-soft rounded-full bg-primary" />
          )}
        </button>
      )}
      {isFolder &&
        open &&
        [...node.children.values()]
          .sort((a, b) => {
            const aFolder = a.children.size > 0;
            const bFolder = b.children.size > 0;
            if (aFolder !== bFolder) return aFolder ? -1 : 1;
            return a.name.localeCompare(b.name);
          })
          .map((child) => (
            <Node
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
              openMap={openMap}
              toggle={toggle}
            />
          ))}
    </div>
  );
}

export function FileExplorer({
  files,
  selectedPath,
  onSelect,
  running = false,
}: {
  files: BuildFile[];
  selectedPath: string | null;
  onSelect: (file: BuildFile) => void;
  running?: boolean;
}) {
  const tree = useMemo(() => buildTree(files), [files]);

  const [manual, setManual] = useState<Map<string, boolean>>(new Map());

  const openMap = useMemo(() => {
    const open = new Set<string>(['']);
    for (const file of files) {
      const parts = file.path.split('/');
      parts.slice(0, -1).forEach((_: string, i: number) => open.add(parts.slice(0, i + 1).join('/')));
    }
    for (const [path, isOpen] of manual) {
      if (isOpen) open.add(path);
      else open.delete(path);
    }
    return open;
  }, [files, manual]);

  const toggle = (path: string) => {
    setManual((prev) => {
      const next = new Map(prev);
      next.set(path, !openMap.has(path));
      return next;
    });
  };

  useEffect(() => {
    if (files.length === 0) setManual(new Map());
  }, [files.length]);

  return (
    <div className="py-2">
      {files.length === 0 ? (
        running ? (
          <div className="animate-fade-in space-y-3 px-4 py-4" aria-hidden>
            <div className="flex items-center gap-2 text-[11px] text-foreground/45">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse-soft" />
              <span>waiting for files</span>
            </div>
            {[72, 54, 84, 46, 66].map((width, i) => (
              <div key={i} className="flex items-center gap-2 pl-1">
                <span className="h-3 w-3 shrink-0 rounded bg-foreground/10" />
                <div className="stream-line h-2.5" style={{ width: `${width}%` }} />
              </div>
            ))}
          </div>
        ) : (
          <p className="animate-fade-in px-3 py-6 text-center text-xs text-foreground/40">
            Generated files will appear here
          </p>
        )
      ) : (
        <Node
          node={tree}
          depth={0}
          selectedPath={selectedPath}
          onSelect={onSelect}
          openMap={openMap}
          toggle={toggle}
        />
      )}
    </div>
  );
}
