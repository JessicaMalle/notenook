import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  FilePlus,
  FileText,
  FolderOpen,
  GitBranch,
  Home,
  Moon,
  Plus,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n';
import { api } from '@/lib/tauri';
import type { SearchResult } from '@/types';

interface CommandPaletteModalProps {
  open: boolean;
  grimoireId: string | null;
  onClose: () => void;
  onSelectNote: (relPath: string) => void;
  onCreateNoteNamed: (name: string) => void;
  onOpenDump: () => void;
  onOpenTasks: () => void;
  onOpenQuickCapture: () => void;
  onNewNote: () => void;
  onCreateGrimoire: () => void;
  onOpenFolder: () => void;
  onOpenSettings: () => void;
  onSync: () => void;
  onGoHome: () => void;
}

export function CommandPaletteModal({
  open,
  grimoireId,
  onClose,
  onSelectNote,
  onCreateNoteNamed,
  onOpenDump,
  onOpenTasks,
  onOpenQuickCapture,
  onNewNote,
  onCreateGrimoire,
  onOpenFolder,
  onOpenSettings,
  onSync,
  onGoHome,
}: CommandPaletteModalProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedIndex(0);
      return;
    }
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  useEffect(() => {
    if (!open || !grimoireId) {
      setResults([]);
      return;
    }
    let cancelled = false;
    api
      .searchNotes(grimoireId, query)
      .then((res) => {
        if (!cancelled) {
          setResults(res);
          setSelectedIndex(0);
        }
      })
      .catch(() => {
        if (!cancelled) setResults([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, grimoireId, query]);

  const actions = useMemo(() => {
    const trimmedQuery = query.trim();
    const base = [
      { id: 'dump', label: t.palette.actionDump, icon: Moon, run: onOpenDump },
      { id: 'capture', label: t.palette.actionCapture, icon: Sparkles, run: onOpenQuickCapture },
    ];
    if (grimoireId) {
      base.push(
        { id: 'tasks', label: t.palette.actionTasks, icon: CheckSquare, run: onOpenTasks },
        { id: 'new', label: t.palette.actionNewNote, icon: FilePlus, run: onNewNote },
        { id: 'sync', label: t.palette.actionSync, icon: GitBranch, run: onSync },
        { id: 'home', label: t.palette.actionHome, icon: Home, run: onGoHome }
      );
    }
    base.push(
      { id: 'create-grimoire', label: t.palette.actionCreateGrimoire, icon: Plus, run: onCreateGrimoire },
      { id: 'open-folder', label: t.palette.actionOpenFolder, icon: FolderOpen, run: onOpenFolder },
      { id: 'settings', label: t.palette.actionSettings, icon: Settings, run: onOpenSettings }
    );
    if (!trimmedQuery) return base;
    const q = trimmedQuery.toLowerCase();
    const filtered = base.filter((a) => a.label.toLowerCase().includes(q));
    if (grimoireId) {
      const exactMatch = results.some(
        (r) =>
          r.title.toLowerCase() === q ||
          r.path.replace(/\.md$/i, '').toLowerCase() === q
      );
      if (!exactMatch) {
        filtered.unshift({
          id: 'create-named',
          label: t.palette.actionCreateNoteNamed(trimmedQuery),
          icon: FilePlus,
          run: () => onCreateNoteNamed(trimmedQuery),
        });
      }
    }
    return filtered;
  }, [
    grimoireId,
    onCreateGrimoire,
    onCreateNoteNamed,
    onGoHome,
    onNewNote,
    onOpenDump,
    onOpenFolder,
    onOpenQuickCapture,
    onOpenSettings,
    onOpenTasks,
    onSync,
    query,
    results,
    t,
  ]);

  const totalItems = actions.length + results.length;

  const activateSelected = (idx: number) => {
    if (idx < actions.length) {
      const act = actions[idx];
      onClose();
      act.run();
      return;
    }
    const note = results[idx - actions.length];
    if (note) {
      onClose();
      onSelectNote(note.path);
    }
  };

  return (
    <Modal open={open} onClose={onClose} hideHeader maxWidthClass="w-[620px]">
      <div
        className="flex items-center gap-3 px-5 py-3.5 border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (totalItems > 0) setSelectedIndex((i) => (i + 1) % totalItems);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (totalItems > 0) setSelectedIndex((i) => (i - 1 + totalItems) % totalItems);
            } else if (e.key === 'Enter' && totalItems > 0) {
              e.preventDefault();
              activateSelected(selectedIndex);
            }
          }}
          placeholder={t.palette.placeholder}
          className="w-full bg-transparent border-0 outline-none text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
        />
      </div>

      <div className="max-h-96 overflow-y-auto scroller p-3 flex flex-col gap-4">
        {totalItems === 0 && (
          <p className="text-xs text-[var(--text-muted)] text-center py-8">
            {t.palette.empty}
          </p>
        )}

        {actions.length > 0 && (
          <div className="flex flex-col gap-1">
            <div className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.palette.actionsSection}
            </div>
            {actions.map((act, idx) => {
              const Icon = act.icon;
              const active = selectedIndex === idx;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => activateSelected(idx)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span>{act.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {results.length > 0 && (
          <div className="flex flex-col gap-1">
            <div className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.palette.notesSection}
            </div>
            {results.map((note, idx) => {
              const flatIdx = actions.length + idx;
              const active = selectedIndex === flatIdx;
              return (
                <button
                  key={note.path}
                  type="button"
                  onClick={() => activateSelected(flatIdx)}
                  className="w-full flex items-start gap-2.5 px-3 py-2 rounded-xl text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  }}
                >
                  <FileText className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {note.title}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] truncate">
                        {note.path}
                      </span>
                    </div>
                    {note.snippet && (
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {note.snippet}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
