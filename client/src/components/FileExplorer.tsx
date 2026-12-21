import { useEffect, useMemo, useState } from 'react';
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

const folderIcon = '▸';
const openIcon = '▾';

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
          className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-[13px] transition-colors ${
            active
              ? 'bg-emerald-500/15 text-emerald-300'
              : 'text-neutral-400 hover:bg-white/5 hover:text-neutral-200'
          }`}
          style={{ paddingLeft: `${depth * 14 + 8}px` }}
        >
          <span className="w-3 shrink-0 text-[10px] text-neutral-500">
            {isFolder ? (open ? openIcon : folderIcon) : ''}
          </span>
          {isFolder ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={open ? 'text-emerald-400' : 'text-neutral-500'}>
              <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
            </svg>
          ) : (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={active ? 'text-emerald-400' : 'text-neutral-500'}>
              <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
              <path d="M14 2v4a2 2 0 0 0 2 2h4" />
            </svg>
          )}
          <span className="truncate">{node.name}</span>
          {node.file && !node.file.done && (
            <span className="ml-auto h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-400" />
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
}: {
  files: BuildFile[];
  selectedPath: string | null;
  onSelect: (file: BuildFile) => void;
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
        <p className="px-3 py-6 text-center text-xs text-neutral-600">
          Generated files will appear here
        </p>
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
