import { useEffect, useMemo, useState } from "react";
import type { CompanyFile } from "./company-browser-types";

interface Folder { folders: Map<string, Folder>; files: CompanyFile[] }
function treeOf(files: CompanyFile[]): Folder {
  const root: Folder = { folders: new Map(), files: [] };
  for (const file of files) {
    const parts = file.path.split("/");
    let node = root;
    for (const part of parts.slice(0, -1)) {
      if (!node.folders.has(part)) node.folders.set(part, { folders: new Map(), files: [] });
      node = node.folders.get(part)!;
    }
    node.files.push(file);
  }
  return root;
}

function parentFolders(path: string): string[] {
  const parts = path.split("/");
  return parts.slice(0, -1).map((_, index) => `${parts.slice(0, index + 1).join("/")}/`);
}

function FileIcon({ path, folder = false, open = false }: { path?: string; folder?: boolean; open?: boolean }) {
  const code = /\.(py|js|ts|tsx|sh|toml|json)$/.test(path ?? "");
  return <svg className={`tree-icon ${folder ? "folder-icon" : code ? "code-icon" : "document-icon"}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {folder ? <><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v2" />
      <path d={open ? "M3 8v11h16l3-9H7l-2 9" : "M3 7v12h18V8a1 1 0 0 0-1-1H3Z"} /></>
      : <><path d="M14 3H5v18h14V8l-5-5Zm0 0v5h5" />
        {code ? <path d="m10 12-2 2 2 2m4-4 2 2-2 2" /> : <path d="M8 12h8M8 16h6" />}</>}
  </svg>;
}

function FolderTree({ folder, selected, onSelect, expanded, onToggle, prefix = "" }: {
  folder: Folder; selected: string; onSelect: (path: string) => void;
  expanded: Set<string>; onToggle: (path: string) => void; prefix?: string;
}) {
  return <ul className="file-tree-list">
    {[...folder.folders].sort(([a], [b]) => a.localeCompare(b)).map(([name, child]) => {
      const path = `${prefix}${name}/`;
      const open = expanded.has(path);
      return <li key={path}>
        <button type="button" className="tree-folder" aria-expanded={open} onClick={() => onToggle(path)} title={path}>
          <svg className={`tree-chevron ${open ? "is-open" : ""}`} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>
          <FileIcon folder open={open} /><span className="tree-label">{name}</span>
        </button>
        {open && <FolderTree folder={child} selected={selected} onSelect={onSelect} expanded={expanded} onToggle={onToggle} prefix={path} />}
      </li>;
    })}
    {[...folder.files].sort((a, b) => a.path.localeCompare(b.path)).map((file) => <li key={file.path}><button type="button"
      className={`tree-file${file.path === selected ? " file-selected" : ""}`} aria-current={file.path === selected ? "true" : undefined}
      title={file.path} onClick={() => onSelect(file.path)}>
      <span className="tree-chevron" aria-hidden="true" /><FileIcon path={file.path} />
      <span className="tree-label">{file.path.split("/").at(-1)}</span>
    </button></li>)}
  </ul>;
}

export function FileBrowser({ files, selectedPath, onSelect, defaultPath, label = "Files" }: {
  files: CompanyFile[]; selectedPath?: string | null; onSelect: (path: string) => void; defaultPath?: string; label?: string;
}) {
  const selected = files.find((file) => file.path === selectedPath)
    ?? files.find((file) => file.path === defaultPath) ?? files[0];
  const tree = useMemo(() => treeOf(files), [files]);
  const folders = useMemo(() => new Set(files.flatMap((file) => parentFolders(file.path))), [files]);
  const [expanded, setExpanded] = useState(() => new Set(parentFolders(selected?.path ?? "")));
  useEffect(() => {
    setExpanded((current) => new Set([...current, ...parentFolders(selected?.path ?? "")]));
  }, [selected?.path]);
  function toggleFolder(path: string) {
    setExpanded((current) => { const next = new Set(current); if (next.has(path)) next.delete(path); else next.add(path); return next; });
  }
  const [copyState, setCopyState] = useState("");
  const [download, setDownload] = useState("");
  useEffect(() => {
    setCopyState("");
    if (!selected) return;
    const url = URL.createObjectURL(new Blob([selected.content], { type: "text/plain;charset=utf-8" }));
    setDownload(url);
    return () => URL.revokeObjectURL(url);
  }, [selected]);
  if (!selected) return <p className="browse-empty">No files were recorded for this episode.</p>;
  const lines = selected.content.replace(/\n$/, "").split("\n");
  async function copyFile() {
    try { await navigator.clipboard.writeText(selected.content); setCopyState("Copied"); }
    catch { setCopyState("Copy unavailable; use Download"); }
  }
  return <div className="file-browser">
    <nav className="file-tree" aria-label="Files">
      <div className="file-tree-toolbar"><span>{label}</span><div className="file-tree-tools">
        <button type="button" aria-label="Expand all folders" title="Expand all folders" disabled={[...folders].every((path) => expanded.has(path))} onClick={() => setExpanded(new Set(folders))}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="m6 6 4-4 4 4M6 14l4 4 4-4M4 10h12" /></svg>
        </button>
        <button type="button" aria-label="Collapse all folders" title="Collapse all folders" disabled={expanded.size === 0} onClick={() => setExpanded(new Set())}>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="m6 2 4 4 4-4M6 18l4-4 4 4M4 10h12" /></svg>
        </button>
      </div></div>
      <div className="file-tree-body"><FolderTree folder={tree} selected={selected.path} onSelect={onSelect} expanded={expanded} onToggle={toggleFolder} /></div>
    </nav>
    <div className="file-viewer">
      <div className="file-toolbar"><span className="file-path">{selected.path}</span>
        <span className="file-size">{lines.length} lines · {((selected.bytes ?? new TextEncoder().encode(selected.content).length) / 1024).toFixed(1)} KB</span>
        <div className="file-actions"><button type="button" onClick={copyFile}>Copy</button>
          <a href={download} download={selected.path.split("/").at(-1)}>Download</a></div>
        <span className="copy-status" role="status">{copyState}</span>
      </div>
      <div className="code-scroll" tabIndex={0} role="region" aria-label={`Contents of ${selected.path}`}>
        <pre className="code-lines">{lines.map((line, index) => <span className="code-line" key={index}>
          <span className="line-number" aria-hidden="true">{index + 1}</span><code>{line || " "}</code>{"\n"}
        </span>)}</pre>
      </div>
    </div>
  </div>;
}
