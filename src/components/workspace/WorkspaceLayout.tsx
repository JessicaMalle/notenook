import {
  CheckSquare,
  ChevronDown,
  Eye,
  FileText,
  GitBranch,
  History,
  Home,
  Link2,
  Moon,
  PanelLeft,
  Search,
  Sparkles,
} from 'lucide-react';
import { MarkdownEditor } from '@/components/editor/MarkdownEditor';
import { ReadingView } from '@/components/editor/ReadingView';
import { WysiwygEditor } from '@/components/editor/WysiwygEditor';
import { FileHistoryPanel } from '@/components/git/FileHistoryPanel';
import { useI18n } from '@/i18n';
import type {
  BacklinkItem,
  EditorViewMode,
  FileTreeNode,
  GrimoireCard,
  NoteIndexItem,
  TodoItem,
} from '@/types';
import { BacklinksPanel } from './BacklinksPanel';
import { Sidebar } from './Sidebar';
import { TasksView } from './TasksView';

interface WorkspaceLayoutProps {
  grimoire: GrimoireCard;
  allGrimoires: GrimoireCard[];
  tree: FileTreeNode[];
  notesIndex: NoteIndexItem[];
  allTags: string[];
  tasks: TodoItem[];
  centerView: 'editor' | 'tasks';
  activeNotePath: string | null;
  noteContent: string;
  saveStatus: 'saved' | 'saving' | 'dirty';
  viewMode: EditorViewMode;
  sidebarOpen: boolean;
  backlinksOpen: boolean;
  historyOpen: boolean;
  backlinks: BacklinkItem[];
  activeTagFilter: string | null;
  syncing: boolean;
  onGoHome: () => void;
  onSwitchGrimoire: (card: GrimoireCard) => void;
  onToggleSidebar: () => void;
  onToggleBacklinks: () => void;
  onToggleHistory: () => void;
  onChangeViewMode: (mode: EditorViewMode) => void;
  onChangeCenterView: (view: 'editor' | 'tasks') => void;
  onSelectNote: (relPath: string) => void;
  onSelectTagFilter: (tag: string | null) => void;
  onNoteChange: (nextContent: string) => void;
  onCreateNote: (parentDir?: string) => void;
  onCreateFolder: () => void;
  onTogglePin: (relPath: string) => void;
  onRenameItem: (oldRel: string, newRel: string) => void;
  onDeleteItem: (relPath: string) => void;
  onAddTask: (params: { text: string; relPath?: string; dueDate?: string }) => Promise<void>;
  onToggleTask: (item: TodoItem) => Promise<void>;
  onDeleteTask: (item: TodoItem) => Promise<void>;
  onOpenWikilink: (target: string) => void;
  onOpenPalette: () => void;
  onOpenQuickCapture: () => void;
  onOpenDump: () => void;
  onOpenCommitSync: () => void;
  onRestoredVersion: (restoredContent: string) => void;
}

export function WorkspaceLayout({
  grimoire,
  allGrimoires,
  tree,
  notesIndex,
  allTags,
  tasks,
  centerView,
  activeNotePath,
  noteContent,
  saveStatus,
  viewMode,
  sidebarOpen,
  backlinksOpen,
  historyOpen,
  backlinks,
  activeTagFilter,
  syncing,
  onGoHome,
  onSwitchGrimoire,
  onToggleSidebar,
  onToggleBacklinks,
  onToggleHistory,
  onChangeViewMode,
  onChangeCenterView,
  onSelectNote,
  onSelectTagFilter,
  onNoteChange,
  onCreateNote,
  onCreateFolder,
  onTogglePin,
  onRenameItem,
  onDeleteItem,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onOpenWikilink,
  onOpenPalette,
  onOpenQuickCapture,
  onOpenDump,
  onOpenCommitSync,
  onRestoredVersion,
}: WorkspaceLayoutProps) {
  const { t } = useI18n();
  const noteGrimoires = allGrimoires.filter((g) => !g.isDumpVault && !g.missingOnDisk);
  const openTasksCount = tasks.filter((item) => !item.completed).length;

  return (
    <div className="h-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top workspace header with macOS traffic light clearance */}
      <header
        data-tauri-drag-region
        className="h-12 shrink-0 flex items-center justify-between pl-20 pr-4 border-b select-none gap-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Left group: Home, Sidebar toggle, Grimoire switcher, Note breadcrumb */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onGoHome}
            title={t.workspace.home}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors"
          >
            <Home className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleSidebar}
            title="Sidebar"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="relative flex items-center">
            <select
              aria-label="Grimoire"
              value={grimoire.id}
              onChange={(e) => {
                const found = noteGrimoires.find((g) => g.id === e.target.value);
                if (found) onSwitchGrimoire(found);
              }}
              className="appearance-none pl-2.5 pr-6 py-1 rounded-lg text-xs font-semibold bg-[var(--bg-elevated)] border text-[var(--text-primary)] cursor-pointer outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {noteGrimoires.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.emoji} {g.slug}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 pointer-events-none -ml-5 text-[var(--text-muted)]" />
          </div>

          {activeNotePath && (
            <span className="ml-2 text-xs text-[var(--text-muted)] truncate max-w-[200px]">
              / {activeNotePath.replace(/\.md$/i, '')}
            </span>
          )}
        </div>

        {/* Center search trigger */}
        <button
          type="button"
          onClick={onOpenPalette}
          className="hidden md:inline-flex items-center gap-2 px-3 py-1 rounded-lg border text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Search className="w-3.5 h-3.5" />
          <span>{t.workspace.searchPlaceholder}</span>
        </button>

        {/* Right group: View mode, Sas, Quick capture, Drawers, Git Sync */}
        <div className="flex items-center gap-1.5 shrink-0">
          {activeNotePath && (
            <span className="hidden lg:inline text-[11px] text-[var(--text-muted)] mr-1">
              {t.workspace.saveStatus[saveStatus]}
            </span>
          )}

          {/* Segmented view mode */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {(['wysiwyg', 'live', 'source', 'reading'] as EditorViewMode[]).map((mode) => {
              const active = viewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeViewMode(mode)}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors ${
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                  style={active ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                >
                  {mode === 'reading' ? (
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3 h-3" />
                      {t.workspace.viewModes[mode]}
                    </span>
                  ) : (
                    t.workspace.viewModes[mode]
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onChangeCenterView(centerView === 'tasks' ? 'editor' : 'tasks')}
            title={t.tasks.title}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors ${
              centerView === 'tasks'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                : 'hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{t.tasks.title}</span>
            {openTasksCount > 0 && (
              <span className="text-[11px] opacity-75">({openTasksCount})</span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenDump}
            title={t.workspace.dumpShortcut}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--accent)] transition-colors"
          >
            <Moon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenQuickCapture}
            title={t.workspace.quickCapture}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
          >
            <Sparkles className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleBacklinks}
            title={t.workspace.backlinks}
            className={`p-1.5 rounded-lg transition-colors ${
              backlinksOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            <Link2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleHistory}
            title={t.workspace.history}
            className={`p-1.5 rounded-lg transition-colors ${
              historyOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            <History className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenCommitSync}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors hover:border-[var(--border-strong)]"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <GitBranch className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              {syncing
                ? t.git.syncing
                : grimoire.dirtyCount > 0
                  ? t.git.dirtyBadge(grimoire.dirtyCount)
                  : t.git.syncButton}
            </span>
          </button>
        </div>
      </header>

      {/* Main 3-pane body */}
      <div className="flex-1 min-h-0 flex">
        {sidebarOpen && (
          <Sidebar
            tree={tree}
            notesIndex={notesIndex}
            pinnedPaths={grimoire.pinnedPaths}
            activeNotePath={activeNotePath}
            activeTagFilter={activeTagFilter}
            isTasksView={centerView === 'tasks'}
            openTasksCount={openTasksCount}
            onOpenTasks={() => onChangeCenterView('tasks')}
            onSelectNote={onSelectNote}
            onSelectTagFilter={onSelectTagFilter}
            onCreateNote={onCreateNote}
            onCreateFolder={onCreateFolder}
            onTogglePin={onTogglePin}
            onRenameItem={onRenameItem}
            onDeleteItem={onDeleteItem}
          />
        )}

        <main className="flex-1 min-w-0 h-full overflow-hidden">
          {centerView === 'tasks' ? (
            <TasksView
              tasks={tasks}
              notesIndex={notesIndex}
              onAddTask={onAddTask}
              onToggleTask={onToggleTask}
              onDeleteTask={onDeleteTask}
              onOpenNote={onSelectNote}
            />
          ) : !activeNotePath ? (
            <div className="h-full flex flex-col items-center justify-center gap-5 text-center px-6">
              <FileText className="w-10 h-10 text-[var(--text-muted)] opacity-50" />
              <p className="text-sm text-[var(--text-secondary)]">
                {t.workspace.noNoteSelected}
              </p>
              <button
                type="button"
                onClick={() => onCreateNote()}
                className="px-4 py-2.5 rounded-xl text-xs font-medium text-white"
                style={{ backgroundColor: 'var(--accent-strong)' }}
              >
                {t.workspace.createFirstNote}
              </button>
            </div>
          ) : viewMode === 'reading' ? (
            <ReadingView
              grimoirePath={grimoire.path}
              content={noteContent}
              onOpenWikilink={onOpenWikilink}
            />
          ) : viewMode === 'wysiwyg' ? (
            <WysiwygEditor
              grimoireId={grimoire.id}
              grimoirePath={grimoire.path}
              notePath={activeNotePath}
              value={noteContent}
              onChange={onNoteChange}
            />
          ) : (
            <MarkdownEditor
              grimoireId={grimoire.id}
              grimoirePath={grimoire.path}
              notePath={activeNotePath}
              value={noteContent}
              viewMode={viewMode}
              notesIndex={notesIndex}
              allTags={allTags}
              onChange={onNoteChange}
              onOpenWikilink={onOpenWikilink}
            />
          )}
        </main>

        {backlinksOpen && activeNotePath && (
          <BacklinksPanel
            activeNotePath={activeNotePath}
            backlinks={backlinks}
            onOpenNote={onSelectNote}
          />
        )}

        {historyOpen && activeNotePath && (
          <FileHistoryPanel
            grimoireId={grimoire.id}
            notePath={activeNotePath}
            currentContent={noteContent}
            onRestored={onRestoredVersion}
            onCreateSnapshot={onOpenCommitSync}
          />
        )}
      </div>
    </div>
  );
}
