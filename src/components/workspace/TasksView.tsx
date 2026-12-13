import { useMemo, useRef, useState } from 'react';
import { Calendar, CheckSquare, FileText, Hash, Plus, Search, Trash2 } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { NoteIndexItem, TodoItem } from '@/types';

type TaskFilter = 'open' | 'done' | 'all';

interface TasksViewProps {
  tasks: TodoItem[];
  notesIndex: NoteIndexItem[];
  onAddTask: (params: { text: string; relPath?: string; dueDate?: string }) => Promise<void>;
  onToggleTask: (item: TodoItem) => Promise<void>;
  onDeleteTask: (item: TodoItem) => Promise<void>;
  onOpenNote: (relPath: string) => void;
}

export function TasksView({
  tasks,
  notesIndex,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onOpenNote,
}: TasksViewProps) {
  const { t } = useI18n();
  const [newText, setNewText] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [targetFile, setTargetFile] = useState('');
  const [filter, setFilter] = useState<TaskFilter>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

  const openCount = useMemo(() => tasks.filter((item) => !item.completed).length, [tasks]);
  const doneCount = useMemo(() => tasks.filter((item) => item.completed).length, [tasks]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const item of tasks) {
      for (const tg of item.tags) set.add(tg);
    }
    return Array.from(set).sort();
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((item) => {
      if (filter === 'open' && item.completed) return false;
      if (filter === 'done' && !item.completed) return false;
      if (selectedTag && !item.tags.includes(selectedTag)) return false;
      if (q) {
        const hay = `${item.text} ${item.noteTitle} ${item.path}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, filter, selectedTag, searchQuery]);

  const handleSubmit = async () => {
    const trimmed = newText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAddTask({
        text: trimmed,
        relPath: targetFile || undefined,
        dueDate: dueDate || undefined,
      });
      setNewText('');
      setDueDate('');
      inputRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto scroller px-8 py-8">
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2.5">
            <CheckSquare className="w-5 h-5 text-[var(--accent)]" />
            <span>{t.tasks.title}</span>
          </h1>
          <p className="text-xs text-[var(--text-muted)]">{t.tasks.subtitle}</p>
        </div>

        {/* Quick add task bar */}
        <div
          className="rounded-2xl border p-5 flex flex-col gap-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-3">
            <input
              ref={inputRef}
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder={t.tasks.addPlaceholder}
              className="flex-1 px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
            <button
              type="button"
              disabled={!newText.trim() || submitting}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium text-white disabled:opacity-40 shrink-0"
              style={{ backgroundColor: 'var(--accent-strong)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              {t.tasks.addButton}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs text-[var(--text-secondary)]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Calendar className="w-3.5 h-3.5 text-[var(--accent)]" />
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="bg-transparent border-0 outline-none text-xs text-[var(--text-primary)]"
              />
            </label>

            <select
              value={targetFile}
              onChange={(e) => setTargetFile(e.target.value)}
              className="px-3 py-1.5 rounded-xl border text-xs bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <option value="">{t.tasks.defaultTargetFile}</option>
              {notesIndex.map((n) => (
                <option key={n.path} value={n.path}>
                  {n.title} ({n.path})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="inline-flex items-center p-0.5 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {(
              [
                ['open', t.tasks.filterOpen(openCount)],
                ['done', t.tasks.filterDone(doneCount)],
                ['all', t.tasks.filterAll(tasks.length)],
              ] as [TaskFilter, string][]
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                  style={active ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.tasks.searchPlaceholder}
              className="bg-transparent border-0 outline-none text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] w-44"
            />
          </div>
        </div>

        {/* Tag pills */}
        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className="px-2.5 py-1 rounded-full text-xs border transition-colors"
              style={{
                backgroundColor: !selectedTag ? 'var(--accent-soft)' : 'transparent',
                borderColor: !selectedTag ? 'var(--border-strong)' : 'var(--border-subtle)',
                color: !selectedTag ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {t.tasks.allTags}
            </button>
            {availableTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(active ? null : tag)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    borderColor: active ? 'var(--border-strong)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <Hash className="w-3 h-3" />
                  {tag}
                </button>
              );
            })}
          </div>
        )}

        {/* Task list */}
        {filteredTasks.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed p-12 flex flex-col items-center text-center gap-4"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <p className="text-sm text-[var(--text-muted)]">
              {tasks.length === 0
                ? t.tasks.emptyAll
                : filter === 'open' && doneCount > 0 && !searchQuery && !selectedTag
                  ? t.tasks.emptyOpen
                  : t.tasks.emptyFilter}
            </p>
            {tasks.length === 0 ? (
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--accent-strong)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                {t.tasks.emptyAllCta}
              </button>
            ) : (
              filter === 'open' &&
              doneCount > 0 &&
              !searchQuery &&
              !selectedTag && (
                <button
                  type="button"
                  onClick={() => setFilter('done')}
                  className="px-4 py-2 rounded-xl text-xs font-medium border hover:bg-[var(--bg-elevated)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {t.tasks.emptyOpenCta}
                </button>
              )
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 pb-12">
            {filteredTasks.map((item) => {
              const isOverdue = Boolean(item.dueDate && !item.completed && item.dueDate < todayStr);
              const isDueToday = Boolean(item.dueDate && !item.completed && item.dueDate === todayStr);

              return (
                <div
                  key={item.id}
                  className="group rounded-2xl border px-4 py-3.5 flex items-start justify-between gap-4 transition-colors hover:border-[var(--border-strong)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={() => void onToggleTask(item)}
                      aria-label={item.text}
                      className="mt-0.5 w-4 h-4 shrink-0 cursor-pointer accent-[var(--accent-strong)]"
                    />
                    <div className="flex flex-col gap-2 min-w-0 flex-1">
                      <span
                        className={`text-sm leading-relaxed break-words ${
                          item.completed
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.text}
                      </span>

                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onOpenNote(item.path)}
                          title={t.tasks.openNoteTooltip}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border hover:border-[var(--border-strong)] text-[var(--text-secondary)]"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <FileText className="w-3 h-3 text-[var(--accent)]" />
                          <span>{item.noteTitle}</span>
                        </button>

                        {item.dueDate && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium"
                            style={{
                              backgroundColor: isOverdue
                                ? 'rgba(248, 113, 113, 0.14)'
                                : isDueToday
                                  ? 'rgba(251, 191, 36, 0.14)'
                                  : 'var(--bg-elevated)',
                              color: isOverdue
                                ? 'var(--status-danger)'
                                : isDueToday
                                  ? 'var(--status-warning)'
                                  : 'var(--text-secondary)',
                            }}
                          >
                            <Calendar className="w-3 h-3" />
                            <span>
                              {isOverdue
                                ? `${t.tasks.overdue} · ${item.dueDate}`
                                : isDueToday
                                  ? t.tasks.dueToday
                                  : item.dueDate}
                            </span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onDeleteTask(item)}
                    title={t.tasks.deleteTaskTooltip}
                    aria-label={t.tasks.deleteTaskTooltip}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--status-danger)] transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
