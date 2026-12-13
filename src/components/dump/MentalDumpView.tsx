import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Check,
  FolderOpen,
  GitBranch,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { WysiwygEditor } from '@/components/editor/WysiwygEditor';
import { Modal } from '@/components/ui/Modal';
import { useI18n } from '@/i18n';
import { formatTimeOnly, groupDumpEntriesByDay } from '@/lib/dumpHelpers';
import { api } from '@/lib/tauri';
import type { DumpEntry, GrimoireCard, NoteIndexItem } from '@/types';
import { DumpContentView } from './DumpContentView';

type DumpTab = 'release' | 'sort' | 'archive';

interface MentalDumpViewProps {
  entries: DumpEntry[];
  grimoires: GrimoireCard[];
  dumpVault: GrimoireCard | null;
  reopenMoveEntryPath?: string | null;
  onConsumedReopenMove?: () => void;
  onBackHome: () => void;
  onRefreshDump: () => Promise<void>;
  onSyncDump: () => void;
  onCreateGrimoire: (pendingEntryFilePath?: string) => void;
  onOpenExistingGrimoire: (pendingEntryFilePath?: string) => void;
  onCloneGrimoire: (pendingEntryFilePath?: string) => void;
}

export function MentalDumpView({
  entries,
  grimoires,
  dumpVault,
  reopenMoveEntryPath,
  onConsumedReopenMove,
  onBackHome,
  onRefreshDump,
  onSyncDump,
  onCreateGrimoire,
  onOpenExistingGrimoire,
  onCloneGrimoire,
}: MentalDumpViewProps) {
  const { locale, t } = useI18n();
  const [tab, setTab] = useState<DumpTab>('release');
  const [draft, setDraft] = useState('');
  const [category, setCategory] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Move to grimoire modal state
  const [moveTarget, setMoveTarget] = useState<DumpEntry | null>(null);
  const [targetGrimoireId, setTargetGrimoireId] = useState<string>('');
  const [moveMode, setMoveMode] = useState<'new_note' | 'append_note' | 'add_task'>('new_note');
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [targetNotes, setTargetNotes] = useState<NoteIndexItem[]>([]);
  const [selectedNotePath, setSelectedNotePath] = useState('');
  const [moving, setMoving] = useState(false);

  // Inline WYSIWYG edit state
  const [editingEntryPath, setEditingEntryPath] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const otherGrimoires = useMemo(
    () => grimoires.filter((g) => !g.isDumpVault && !g.missingOnDisk),
    [grimoires]
  );

  useEffect(() => {
    if (otherGrimoires.length > 0 && (!targetGrimoireId || !otherGrimoires.some((g) => g.id === targetGrimoireId))) {
      setTargetGrimoireId(otherGrimoires[0].id);
    }
  }, [otherGrimoires, targetGrimoireId]);

  useEffect(() => {
    if (!reopenMoveEntryPath || otherGrimoires.length === 0) return;
    const found = entries.find((e) => e.filePath === reopenMoveEntryPath);
    if (found) {
      setTab('sort');
      setTargetGrimoireId(otherGrimoires[otherGrimoires.length - 1].id);
      openMoveDialog(found);
    }
    onConsumedReopenMove?.();
  }, [reopenMoveEntryPath, otherGrimoires, entries, onConsumedReopenMove]);

  useEffect(() => {
    if (!targetGrimoireId || !moveTarget) return;
    api
      .indexGrimoire(targetGrimoireId)
      .then((notes) => {
        setTargetNotes(notes);
        if (notes.length > 0) {
          setSelectedNotePath(notes[0].path);
        } else {
          setSelectedNotePath('');
        }
      })
      .catch(() => setTargetNotes([]));
  }, [targetGrimoireId, moveTarget]);

  const openEntries = useMemo(() => entries.filter((e) => e.status === 'open'), [entries]);
  const archivedEntries = useMemo(
    () => entries.filter((e) => e.status !== 'open'),
    [entries]
  );
  const recentToday = useMemo(() => openEntries.slice(0, 5), [openEntries]);
  const groupedOpen = useMemo(
    () =>
      groupDumpEntriesByDay(
        openEntries,
        locale,
        t.dump.todayGroup,
        t.dump.yesterdayGroup
      ),
    [openEntries, locale, t.dump.todayGroup, t.dump.yesterdayGroup]
  );

  const handleDrop = async () => {
    const trimmed = draft.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await api.addDumpEntry(trimmed, category || undefined);
      setDraft('');
      setSavedNotice(true);
      await onRefreshDump();
      window.setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (entry: DumpEntry, status: string) => {
    await api.updateDumpEntryStatus(entry.filePath, status);
    await onRefreshDump();
  };

  const handleToggleEntryCheckbox = async (entry: DumpEntry, nextMarkdown: string) => {
    await api.updateDumpEntryContent(entry.filePath, nextMarkdown);
    await onRefreshDump();
  };

  const startEditing = (entry: DumpEntry) => {
    setEditingEntryPath(entry.filePath);
    setEditDraft(entry.content);
  };

  const cancelEditing = () => {
    setEditingEntryPath(null);
    setEditDraft('');
  };

  const saveEdit = async (entry: DumpEntry) => {
    const trimmed = editDraft.trim();
    if (!trimmed || savingEdit) return;
    setSavingEdit(true);
    try {
      await api.updateDumpEntryContent(entry.filePath, trimmed);
      setEditingEntryPath(null);
      setEditDraft('');
      await onRefreshDump();
    } finally {
      setSavingEdit(false);
    }
  };

  const openMoveDialog = (entry: DumpEntry) => {
    setMoveTarget(entry);
    setMoveMode('new_note');
    const firstLine = entry.content.split('\n')[0]?.trim().slice(0, 48) ?? '';
    setNewNoteTitle(firstLine);
  };

  const handleConfirmMove = async () => {
    if (!moveTarget || !targetGrimoireId || moving) return;
    setMoving(true);
    try {
      await api.moveDumpEntryToGrimoire({
        entryFilePath: moveTarget.filePath,
        targetGrimoireId,
        mode: moveMode,
        targetRelPath:
          moveMode === 'append_note'
            ? selectedNotePath
            : moveMode === 'add_task'
              ? selectedNotePath || undefined
              : undefined,
        newNoteTitle: moveMode === 'new_note' ? newNoteTitle : undefined,
      });
      setMoveTarget(null);
      await onRefreshDump();
    } finally {
      setMoving(false);
    }
  };

  const renderInlineEditor = (entry: DumpEntry) => (
    <div className="flex flex-col">
      <WysiwygEditor
        grimoireId={dumpVault?.id ?? 'dump'}
        grimoirePath={dumpVault?.path ?? ''}
        notePath={entry.filePath}
        value={editDraft}
        onChange={setEditDraft}
        compact
        autoFocus
        onSubmitShortcut={() => void saveEdit(entry)}
      />
      <div
        className="px-5 py-3 border-t flex justify-end gap-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={cancelEditing}
          className="px-3.5 py-1.5 rounded-lg text-xs border hover:bg-[var(--bg-elevated)]"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {t.dump.actions.cancelEdit}
        </button>
        <button
          type="button"
          disabled={!editDraft.trim() || savingEdit}
          onClick={() => void saveEdit(entry)}
          className="px-4 py-1.5 rounded-lg text-xs font-medium text-white disabled:opacity-40"
          style={{ backgroundColor: 'var(--accent-strong)' }}
        >
          {t.dump.actions.saveEdit}
        </button>
      </div>
    </div>
  );

  const categoryOptions = [
    { key: '', label: t.dump.categories.none },
    { key: 'perso', label: t.dump.categories.perso },
    { key: 'boulot', label: t.dump.categories.boulot },
    { key: 'idee', label: t.dump.categories.idee },
  ];

  return (
    <div
      className="h-full flex flex-col text-[var(--text-primary)]"
      style={{ backgroundColor: 'var(--bg-zen)' }}
    >
      {/* Top quiet header */}
      <header
        data-tauri-drag-region
        className="h-12 shrink-0 flex items-center justify-between pl-20 pr-5 border-b select-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {t.dump.backHome}
          </button>
          <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
            <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />
            {t.dump.title}
          </span>
        </div>

        {/* Segmented tabs */}
        <div
          className="inline-flex items-center p-0.5 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {(['release', 'sort', 'archive'] as DumpTab[]).map((key) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
                style={active ? { backgroundColor: 'var(--accent-soft)' } : undefined}
              >
                {t.dump.tabs[key]}
                {key === 'sort' && openEntries.length > 0 && (
                  <span className="ml-1.5 text-[11px] opacity-70">({openEntries.length})</span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onSyncDump}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
          style={{ borderColor: 'var(--border-subtle)' }}
          title={dumpVault?.hasRemote ? t.git.syncButton : t.git.localOnly}
        >
          <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />
          {dumpVault?.dirtyCount ? `${dumpVault.dirtyCount}` : t.git.syncButton}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto scroller px-8 py-12">
        {tab === 'release' && (
          <div className="max-w-2xl mx-auto flex flex-col gap-10">
            <div className="flex flex-col items-center text-center gap-2.5">
              <div className="text-2xl" aria-hidden="true">
                🔮
              </div>
              <h1 className="text-2xl font-semibold tracking-tight">
                {t.dump.promptTitle}
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                {t.dump.promptSubtitle}
              </p>
            </div>

            <div
              className="rounded-2xl border overflow-hidden flex flex-col shadow-lg"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <WysiwygEditor
                grimoireId={dumpVault?.id ?? 'dump'}
                grimoirePath={dumpVault?.path ?? ''}
                notePath="__dump_draft__"
                value={draft}
                onChange={setDraft}
                compact
                autoFocus
                placeholder={t.dump.placeholder}
                onSubmitShortcut={() => void handleDrop()}
              />

              <div
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  {categoryOptions.map((opt) => {
                    const selected = category === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setCategory(opt.key)}
                        className="px-2.5 py-1 rounded-full text-xs transition-colors border"
                        style={{
                          backgroundColor: selected ? 'var(--accent-soft)' : 'transparent',
                          borderColor: selected
                            ? 'var(--border-strong)'
                            : 'var(--border-subtle)',
                          color: selected ? 'var(--accent)' : 'var(--text-muted)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3">
                  {savedNotice ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-success)]">
                      <Check className="w-3.5 h-3.5" />
                      {t.dump.savedToast}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {t.dump.shortcutHint}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDrop()}
                    disabled={!draft.trim() || submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white transition-opacity disabled:opacity-40"
                    style={{ backgroundColor: 'var(--accent-strong)' }}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {t.dump.dropButton}
                  </button>
                </div>
              </div>
            </div>

            {recentToday.length > 0 && (
              <div className="flex flex-col gap-3.5 pt-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    {t.dump.tonightTitle}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('sort')}
                    className="text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    {t.dump.sortAllLink}
                  </button>
                </div>
                <div className="flex flex-col gap-3">
                  {recentToday.map((entry) => {
                    const isEditing = editingEntryPath === entry.filePath;
                    return (
                      <div
                        key={entry.id}
                        className={`rounded-xl border text-sm overflow-hidden ${
                          isEditing ? 'p-0' : 'px-5 py-4 flex flex-col gap-3'
                        }`}
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: isEditing
                            ? 'var(--border-strong)'
                            : 'var(--border-subtle)',
                        }}
                      >
                        {isEditing ? (
                          renderInlineEditor(entry)
                        ) : (
                          <div className="flex items-start justify-between gap-4">
                            <DumpContentView
                              content={entry.content}
                              onToggleCheckbox={(next) =>
                                void handleToggleEntryCheckbox(entry, next)
                              }
                            />
                            <div className="shrink-0 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                              {entry.category && (
                                <span
                                  className="px-2 py-0.5 rounded-full"
                                  style={{
                                    backgroundColor: 'var(--accent-soft)',
                                    color: 'var(--accent)',
                                  }}
                                >
                                  #{entry.category}
                                </span>
                              )}
                              <span>{formatTimeOnly(entry.createdAt, locale)}</span>
                              <button
                                type="button"
                                title={t.dump.actions.edit}
                                aria-label={t.dump.actions.edit}
                                onClick={() => startEditing(entry)}
                                className="p-1 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'sort' && (
          <div className="max-w-3xl mx-auto flex flex-col gap-8">
            {groupedOpen.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-14 flex flex-col items-center text-center gap-5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <p className="text-sm text-[var(--text-muted)]">{t.dump.emptySort}</p>
                <button
                  type="button"
                  onClick={() => setTab('release')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-strong)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t.dump.emptySortCta}
                </button>
              </div>
            ) : (
              groupedOpen.map((group) => (
                <section key={group.key} className="flex flex-col gap-3.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] capitalize">
                    {group.label}
                  </h2>
                  <div className="flex flex-col gap-3.5">
                    {group.entries.map((entry) => {
                      const isEditing = editingEntryPath === entry.filePath;
                      return (
                        <div
                          key={entry.id}
                          className={`rounded-2xl border overflow-hidden ${
                            isEditing ? 'p-0' : 'p-5 flex flex-col gap-4'
                          }`}
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: isEditing
                              ? 'var(--border-strong)'
                              : 'var(--border-subtle)',
                          }}
                        >
                          {isEditing ? (
                            renderInlineEditor(entry)
                          ) : (
                            <>
                              <div className="flex items-start justify-between gap-4">
                                <DumpContentView
                                  content={entry.content}
                                  onToggleCheckbox={(next) =>
                                    void handleToggleEntryCheckbox(entry, next)
                                  }
                                />
                                <div className="shrink-0 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                                  {entry.category && (
                                    <span
                                      className="px-2 py-0.5 rounded-full"
                                      style={{
                                        backgroundColor: 'var(--accent-soft)',
                                        color: 'var(--accent)',
                                      }}
                                    >
                                      #{entry.category}
                                    </span>
                                  )}
                                  <span>{formatTimeOnly(entry.createdAt, locale)}</span>
                                </div>
                              </div>

                              <div
                                className="flex flex-wrap items-center justify-between gap-2.5 pt-3.5 border-t"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                <button
                                  type="button"
                                  onClick={() => startEditing(entry)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  {t.dump.actions.edit}
                                </button>

                                <div className="flex flex-wrap items-center gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() => openMoveDialog(entry)}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors"
                                    style={{
                                      backgroundColor: 'var(--accent-soft)',
                                      color: 'var(--accent)',
                                    }}
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    {t.dump.actions.sendToGrimoire}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleStatusChange(entry, 'released')}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    {t.dump.actions.markReleased}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleStatusChange(entry, 'archived')}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                    {t.dump.actions.archive}
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        )}

        {tab === 'archive' && (
          <div className="max-w-3xl mx-auto flex flex-col gap-3.5">
            {archivedEntries.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-14 flex flex-col items-center text-center gap-5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <p className="text-sm text-[var(--text-muted)]">{t.dump.emptyArchive}</p>
                <button
                  type="button"
                  onClick={() => setTab(openEntries.length > 0 ? 'sort' : 'release')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border hover:bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {openEntries.length > 0
                    ? t.dump.emptyArchiveSortCta
                    : t.dump.emptySortCta}
                </button>
              </div>
            ) : (
              archivedEntries.map((entry) => {
                const isEditing = editingEntryPath === entry.filePath;
                return (
                  <div
                    key={entry.id}
                    className={`rounded-2xl border overflow-hidden opacity-90 ${
                      isEditing ? 'p-0' : 'p-5 flex flex-col gap-3'
                    }`}
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: isEditing
                        ? 'var(--border-strong)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    {isEditing ? (
                      renderInlineEditor(entry)
                    ) : (
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex flex-col gap-2 min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                            <span
                              className="px-2 py-0.5 rounded-full"
                              style={{ backgroundColor: 'var(--bg-elevated)' }}
                            >
                              {entry.status === 'moved'
                                ? `${t.dump.statusLabel.moved} → ${entry.movedTo ?? ''}`
                                : entry.status === 'released'
                                  ? t.dump.statusLabel.released
                                  : t.dump.statusLabel.archived}
                            </span>
                            <span>{formatTimeOnly(entry.createdAt, locale)}</span>
                          </div>
                          <DumpContentView
                            content={entry.content}
                            onToggleCheckbox={(next) =>
                              void handleToggleEntryCheckbox(entry, next)
                            }
                          />
                        </div>

                        <div className="shrink-0 flex items-center gap-2">
                          <button
                            type="button"
                            title={t.dump.actions.edit}
                            aria-label={t.dump.actions.edit}
                            onClick={() => startEditing(entry)}
                            className="p-1.5 rounded-lg border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(entry, 'open')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs border transition-colors hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {t.dump.actions.restoreToSort}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      {/* Move thought to grimoire modal */}
      <Modal
        open={Boolean(moveTarget)}
        onClose={() => setMoveTarget(null)}
        title={t.dump.moveModal.title}
        maxWidthClass="w-[540px]"
      >
        <div className="p-6 flex flex-col gap-5">
          {otherGrimoires.length === 0 ? (
            <div className="flex flex-col gap-5">
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {t.dump.moveModal.noOtherGrimoire}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    const entryPath = moveTarget?.filePath;
                    setMoveTarget(null);
                    onCreateGrimoire(entryPath);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--accent-strong)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.dump.moveModal.createGrimoireCta}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const entryPath = moveTarget?.filePath;
                    setMoveTarget(null);
                    onOpenExistingGrimoire(entryPath);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  {t.dump.moveModal.openFolderCta}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const entryPath = moveTarget?.filePath;
                    setMoveTarget(null);
                    onCloneGrimoire(entryPath);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium border hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  {t.dump.moveModal.cloneRepoCta}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.dump.moveModal.targetGrimoire}
                </label>
                <select
                  value={targetGrimoireId}
                  onChange={(e) => setTargetGrimoireId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {otherGrimoires.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.emoji} {g.slug}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMoveMode('new_note')}
                  className="flex-1 py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors"
                  style={{
                    backgroundColor:
                      moveMode === 'new_note' ? 'var(--accent-soft)' : 'transparent',
                    borderColor:
                      moveMode === 'new_note'
                        ? 'var(--border-strong)'
                        : 'var(--border-subtle)',
                  }}
                >
                  {t.dump.moveModal.modeNew}
                </button>
                <button
                  type="button"
                  onClick={() => setMoveMode('append_note')}
                  className="flex-1 py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors"
                  style={{
                    backgroundColor:
                      moveMode === 'append_note' ? 'var(--accent-soft)' : 'transparent',
                    borderColor:
                      moveMode === 'append_note'
                        ? 'var(--border-strong)'
                        : 'var(--border-subtle)',
                  }}
                >
                  {t.dump.moveModal.modeAppend}
                </button>
                <button
                  type="button"
                  onClick={() => setMoveMode('add_task')}
                  className="flex-1 py-2.5 px-3 rounded-xl text-xs font-medium border transition-colors"
                  style={{
                    backgroundColor:
                      moveMode === 'add_task' ? 'var(--accent-soft)' : 'transparent',
                    borderColor:
                      moveMode === 'add_task'
                        ? 'var(--border-strong)'
                        : 'var(--border-subtle)',
                  }}
                >
                  {t.dump.moveModal.modeTask}
                </button>
              </div>

              {moveMode === 'new_note' ? (
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t.dump.moveModal.noteTitleLabel}
                  </label>
                  <input
                    type="text"
                    value={newNoteTitle}
                    onChange={(e) => setNewNoteTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              ) : moveMode === 'add_task' ? (
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t.dump.moveModal.existingNoteLabel}
                  </label>
                  <select
                    value={selectedNotePath}
                    onChange={(e) => setSelectedNotePath(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="">{t.tasks.defaultTargetFile}</option>
                    {targetNotes.map((n) => (
                      <option key={n.path} value={n.path}>
                        {n.title} ({n.path})
                      </option>
                    ))}
                  </select>
                </div>
              ) : targetNotes.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed p-5 flex flex-col items-center text-center gap-3"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <p className="text-xs text-[var(--text-muted)]">
                    {t.dump.moveModal.noNotesInGrimoire}
                  </p>
                  <button
                    type="button"
                    onClick={() => setMoveMode('new_note')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    {t.dump.moveModal.switchToNewNoteCta}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    {t.dump.moveModal.existingNoteLabel}
                  </label>
                  <select
                    value={selectedNotePath}
                    onChange={(e) => setSelectedNotePath(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {targetNotes.map((n) => (
                      <option key={n.path} value={n.path}>
                        {n.title} ({n.path})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setMoveTarget(null)}
                  className="px-4 py-2 rounded-xl text-xs font-medium border hover:bg-[var(--bg-elevated)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {t.dump.moveModal.cancel}
                </button>
                <button
                  type="button"
                  disabled={
                    moving ||
                    (moveMode === 'append_note' && !selectedNotePath)
                  }
                  onClick={() => void handleConfirmMove()}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-white disabled:opacity-40"
                  style={{ backgroundColor: 'var(--accent-strong)' }}
                >
                  {t.dump.moveModal.confirm}
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
