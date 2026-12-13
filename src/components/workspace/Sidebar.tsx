import { useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronRight,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Hash,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/i18n';
import type { FileTreeNode, NoteIndexItem } from '@/types';

interface SidebarProps {
  tree: FileTreeNode[];
  notesIndex: NoteIndexItem[];
  pinnedPaths: string[];
  activeNotePath: string | null;
  activeTagFilter: string | null;
  isTasksView: boolean;
  openTasksCount: number;
  onOpenTasks: () => void;
  onSelectNote: (relPath: string) => void;
  onSelectTagFilter: (tag: string | null) => void;
  onCreateNote: (parentDir?: string) => void;
  onCreateFolder: () => void;
  onTogglePin: (relPath: string) => void;
  onRenameItem: (oldRel: string, newRel: string) => void;
  onDeleteItem: (relPath: string) => void;
}

export function Sidebar({
  tree,
  notesIndex,
  pinnedPaths,
  activeNotePath,
  activeTagFilter,
  isTasksView,
  openTasksCount,
  onOpenTasks,
  onSelectNote,
  onSelectTagFilter,
  onCreateNote,
  onCreateFolder,
  onTogglePin,
  onRenameItem,
  onDeleteItem,
}: SidebarProps) {
  const { t } = useI18n();
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notesIndex) {
      for (const tag of note.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [notesIndex]);

  const filteredNotes = useMemo(() => {
    if (!activeTagFilter) return null;
    return notesIndex.filter((n) => n.tags.includes(activeTagFilter));
  }, [notesIndex, activeTagFilter]);

  const toggleDir = (dirPath: string) => {
    setExpandedDirs((prev) => ({ ...prev, [dirPath]: !(prev[dirPath] ?? true) }));
  };

  const startRename = (relPath: string) => {
    setRenamingPath(relPath);
    setRenameDraft(relPath);
  };

  const commitRename = () => {
    if (renamingPath && renameDraft.trim() && renameDraft.trim() !== renamingPath) {
      onRenameItem(renamingPath, renameDraft.trim());
    }
    setRenamingPath(null);
  };

  const renderNode = (node: FileTreeNode, depth = 0) => {
    if (node.isDir) {
      const isOpen = expandedDirs[node.path] ?? true;
      return (
        <div key={node.path}>
          <div
            className="group flex items-center justify-between gap-1 px-2 py-1 rounded-lg text-xs cursor-pointer hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            onClick={() => toggleDir(node.path)}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
              )}
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
              )}
              <span className="truncate font-medium">{node.name}</span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCreateNote(node.path);
              }}
              title={t.workspace.newNote}
              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--accent-soft)] text-[var(--text-muted)] hover:text-[var(--accent)]"
            >
              <FilePlus className="w-3 h-3" />
            </button>
          </div>
          {isOpen && node.children.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    const isActive = activeNotePath === node.path;
    const isPinned = pinnedPaths.includes(node.path);
    const displayName = node.name.replace(/\.md$/i, '');

    if (renamingPath === node.path) {
      return (
        <div key={node.path} className="px-2 py-1" style={{ paddingLeft: `${24 + depth * 14}px` }}>
          <input
            autoFocus
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') setRenamingPath(null);
            }}
            className="w-full px-2 py-0.5 rounded text-xs bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] outline-none"
          />
        </div>
      );
    }

    return (
      <div
        key={node.path}
        onClick={() => onSelectNote(node.path)}
        className={`group flex items-center justify-between gap-1 px-2 py-1 rounded-lg text-[13px] cursor-pointer transition-colors ${
          isActive
            ? 'text-[var(--text-primary)] font-medium'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
        }`}
        style={{
          paddingLeft: `${22 + depth * 14}px`,
          backgroundColor: isActive ? 'var(--accent-soft)' : undefined,
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <FileText
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: isActive ? 'var(--accent)' : 'var(--text-muted)' }}
          />
          <span className="truncate">{displayName}</span>
        </div>

        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title={isPinned ? t.workspace.treeActions.unpin : t.workspace.treeActions.pin}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(node.path);
            }}
            className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--accent)]"
          >
            {isPinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
          </button>
          <button
            type="button"
            title={t.workspace.treeActions.rename}
            onClick={(e) => {
              e.stopPropagation();
              startRename(node.path);
            }}
            className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            type="button"
            title={t.workspace.treeActions.delete}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteItem(node.path);
            }}
            className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--status-danger)]"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <aside
      className="w-64 shrink-0 h-full flex flex-col border-r select-none"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Quick creation bar */}
      <div
        className="px-3 py-2.5 flex items-center justify-between border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {t.workspace.files}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onCreateNote()}
            title={t.workspace.newNote}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onCreateFolder}
            title={t.workspace.newFolder}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scroller px-3 py-3 flex flex-col gap-5">
        {/* Tasks view entry */}
        <button
          type="button"
          onClick={onOpenTasks}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13px] font-medium transition-colors"
          style={{
            backgroundColor: isTasksView ? 'var(--accent-soft)' : 'transparent',
            color: isTasksView ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          <span className="flex items-center gap-2">
            <CheckSquare
              className="w-3.5 h-3.5"
              style={{ color: isTasksView ? 'var(--accent)' : 'var(--text-muted)' }}
            />
            <span>{t.tasks.title}</span>
          </span>
          {openTasksCount > 0 && (
            <span
              className="px-2 py-0.5 rounded-full text-[11px]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
              }}
            >
              {openTasksCount}
            </span>
          )}
        </button>

        {/* Pinned Notes */}
        {pinnedPaths.length > 0 && !activeTagFilter && (
          <div className="flex flex-col gap-1">
            <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.workspace.pinned}
            </div>
            {pinnedPaths.map((p) => {
              const label = p.split('/').pop()?.replace(/\.md$/i, '') ?? p;
              const isActive = activeNotePath === p;
              return (
                <div
                  key={p}
                  onClick={() => onSelectNote(p)}
                  className="flex items-center justify-between px-2 py-1 rounded-lg text-[13px] cursor-pointer hover:bg-[var(--bg-elevated)]"
                  style={
                    isActive
                      ? { backgroundColor: 'var(--accent-soft)', color: 'var(--text-primary)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Pin className="w-3 h-3 shrink-0 text-[var(--accent)]" />
                    <span className="truncate">{label}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Active tag filtered view OR File Tree */}
        {activeTagFilter && filteredNotes ? (
          <div className="flex flex-col gap-1.5">
            <div className="px-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--accent)]">
                #{activeTagFilter}
              </span>
              <button
                type="button"
                onClick={() => onSelectTagFilter(null)}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {t.workspace.clearTagFilter}
              </button>
            </div>
            {filteredNotes.map((n) => (
              <div
                key={n.path}
                onClick={() => onSelectNote(n.path)}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[13px] cursor-pointer hover:bg-[var(--bg-elevated)]"
                style={
                  activeNotePath === n.path
                    ? { backgroundColor: 'var(--accent-soft)' }
                    : undefined
                }
              >
                <FileText className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                <span className="truncate">{n.title}</span>
              </div>
            ))}
          </div>
        ) : tree.length === 0 ? (
          <div className="px-3 py-8 flex flex-col items-center text-center gap-3.5">
            <p className="text-xs text-[var(--text-muted)]">{t.workspace.sidebarEmpty}</p>
            <button
              type="button"
              onClick={() => onCreateNote()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <FilePlus className="w-3.5 h-3.5" />
              {t.workspace.createFirstNote}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">{tree.map((node) => renderNode(node, 0))}</div>
        )}

        {/* Tags section */}
        {tagCounts.length > 0 && (
          <div
            className="pt-3 border-t flex flex-col gap-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.workspace.tags}
            </div>
            <div className="flex flex-wrap gap-1.5 px-2">
              {tagCounts.map(([tag, count]) => {
                const selected = activeTagFilter === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onSelectTagFilter(selected ? null : tag)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition-colors"
                    style={{
                      backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor: selected ? 'var(--border-strong)' : 'var(--border-subtle)',
                      color: selected ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    <Hash className="w-2.5 h-2.5" />
                    <span>{tag}</span>
                    <span className="opacity-65">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
