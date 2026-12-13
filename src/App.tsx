import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getVersion } from '@tauri-apps/api/app';
import { listen } from '@tauri-apps/api/event';
import { open as openFolderDialog } from '@tauri-apps/plugin-dialog';
import { MentalDumpView } from '@/components/dump/MentalDumpView';
import { HomeScreen } from '@/components/home/HomeScreen';
import { CommandPaletteModal } from '@/components/modals/CommandPaletteModal';
import { CommitSyncModal } from '@/components/modals/CommitSyncModal';
import { ConflictResolutionModal } from '@/components/modals/ConflictResolutionModal';
import {
  GrimoireSetupModal,
  type GrimoireModalMode,
} from '@/components/modals/GrimoireSetupModal';
import { QuickCaptureModal } from '@/components/modals/QuickCaptureModal';
import { SettingsModal } from '@/components/modals/SettingsModal';
import { Modal } from '@/components/ui/Modal';
import { WorkspaceLayout } from '@/components/workspace/WorkspaceLayout';
import { useAutoSync } from '@/hooks/useAutoSync';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useTheme } from '@/hooks/useTheme';
import { I18nProvider } from '@/i18n';
import { api } from '@/lib/tauri';
import type {
  AppConfig,
  BacklinkItem,
  DumpEntry,
  EditorViewMode,
  FileTreeNode,
  GitConflictFile,
  GrimoireCard,
  Locale,
  NoteIndexItem,
  SyncResult,
  ThemeMode,
  TodoItem,
} from '@/types';

type ScreenView = 'home' | 'dump' | 'workspace';

type PromptDialogState =
  | { kind: 'new-note'; parentDir?: string; value: string }
  | { kind: 'new-folder'; value: string }
  | { kind: 'delete-note'; relPath: string }
  | null;

function firstNotePath(nodes: FileTreeNode[]): string | null {
  for (const n of nodes) {
    if (!n.isDir) return n.path;
    const nested = firstNotePath(n.children);
    if (nested) return nested;
  }
  return null;
}

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [grimoires, setGrimoires] = useState<GrimoireCard[]>([]);
  const [dumpEntries, setDumpEntries] = useState<DumpEntry[]>([]);
  const [screen, setScreen] = useState<ScreenView>('home');
  const [activeGrimoireId, setActiveGrimoireId] = useState<string | null>(null);

  // Workspace state
  const [tree, setTree] = useState<FileTreeNode[]>([]);
  const [notesIndex, setNotesIndex] = useState<NoteIndexItem[]>([]);
  const [tasks, setTasks] = useState<TodoItem[]>([]);
  const [centerView, setCenterView] = useState<'editor' | 'tasks'>('editor');
  const [activeNotePath, setActiveNotePath] = useState<string | null>(null);
  const [noteContent, setNoteContent] = useState<string>('');
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'dirty'>('saved');
  const [viewMode, setViewMode] = useState<EditorViewMode>('wysiwyg');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [backlinksOpen, setBacklinksOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [backlinks, setBacklinks] = useState<BacklinkItem[]>([]);
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);

  // Modals & toast
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [commitModalOpen, setCommitModalOpen] = useState(false);
  const [commitTargetId, setCommitTargetId] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<GitConflictFile[]>([]);
  const [conflictGrimoireId, setConflictGrimoireId] = useState<string | null>(null);
  const [setupModal, setSetupModal] = useState<{
    open: boolean;
    mode: GrimoireModalMode;
    card: GrimoireCard | null;
  }>({ open: false, mode: 'create', card: null });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [promptDialog, setPromptDialog] = useState<PromptDialogState>(null);
  const [pendingDumpEntryPath, setPendingDumpEntryPath] = useState<string | null>(null);
  const [reopenMoveEntryPath, setReopenMoveEntryPath] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [appVersion, setAppVersion] = useState<string>(__APP_VERSION__);

  useEffect(() => {
    getVersion()
      .then((v) => setAppVersion(v))
      .catch(() => {});
  }, []);

  const lastTypedAtRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);
  const selfWriteUntilRef = useRef(0);
  const dirtyContentRef = useRef<{ path: string; content: string } | null>(null);

  const locale: Locale = (config?.locale as Locale) || 'fr';
  const { theme, setTheme } = useTheme((config?.theme as ThemeMode) || 'dark');

  const activeGrimoire = useMemo(
    () => grimoires.find((g) => g.id === activeGrimoireId) ?? null,
    [grimoires, activeGrimoireId]
  );

  const dumpVault = useMemo(
    () =>
      grimoires.find((g) => g.isDumpVault || g.id === config?.dumpGrimoireId) ?? null,
    [grimoires, config]
  );

  const defaultBaseDir = useMemo(() => {
    if (!dumpVault?.path) return '';
    const idx = dumpVault.path.lastIndexOf('/');
    return idx > 0 ? dumpVault.path.slice(0, idx) : '';
  }, [dumpVault]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notesIndex) {
      for (const tg of n.tags) set.add(tg);
    }
    return Array.from(set).sort();
  }, [notesIndex]);

  const openDumpCount = useMemo(
    () => dumpEntries.filter((e) => e.status === 'open').length,
    [dumpEntries]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const refreshAppState = useCallback(async () => {
    const [cfg, cards] = await api.getAppState();
    setConfig(cfg);
    setGrimoires(cards);
    return { cfg, cards };
  }, []);

  const refreshDumpEntries = useCallback(async () => {
    const entries = await api.listDumpEntries();
    setDumpEntries(entries);
  }, []);

  useEffect(() => {
    void Promise.all([refreshAppState(), refreshDumpEntries()]);
  }, [refreshAppState, refreshDumpEntries]);

  const loadGrimoireWorkspace = useCallback(
    async (grimoireId: string, preferredNote?: string | null) => {
      await api.watchGrimoire(grimoireId);
      const [fileTree, indexed, taskList] = await Promise.all([
        api.listFileTree(grimoireId),
        api.indexGrimoire(grimoireId),
        api.listTasks(grimoireId),
      ]);
      setTree(fileTree);
      setNotesIndex(indexed);
      setTasks(taskList);

      const candidate =
        preferredNote && indexed.some((n) => n.path === preferredNote)
          ? preferredNote
          : firstNotePath(fileTree);

      if (candidate) {
        const content = await api.readNote(grimoireId, candidate);
        setActiveNotePath(candidate);
        setNoteContent(content);
        setSaveStatus('saved');
      } else {
        setActiveNotePath(null);
        setNoteContent('');
      }
    },
    []
  );

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (dirtyContentRef.current && activeGrimoireId) {
      const { path, content } = dirtyContentRef.current;
      dirtyContentRef.current = null;
      setSaveStatus('saving');
      selfWriteUntilRef.current = Date.now() + 1000;
      await api.writeNote(activeGrimoireId, path, content);
      setSaveStatus('saved');
    }
  }, [activeGrimoireId]);

  const handleOpenGrimoire = useCallback(
    async (card: GrimoireCard, preferredNote?: string) => {
      await flushPendingSave();
      setActiveGrimoireId(card.id);
      setActiveTagFilter(null);
      setCenterView('editor');
      setScreen('workspace');
      await api.updateAppPreferences({ lastOpenedGrimoireId: card.id });
      await loadGrimoireWorkspace(card.id, preferredNote);
    },
    [flushPendingSave, loadGrimoireWorkspace]
  );

  const handleSelectNote = useCallback(
    async (relPath: string) => {
      if (!activeGrimoireId) return;
      setCenterView('editor');
      if (relPath === activeNotePath) return;
      await flushPendingSave();
      const content = await api.readNote(activeGrimoireId, relPath);
      setActiveNotePath(relPath);
      setNoteContent(content);
      setSaveStatus('saved');
    },
    [activeGrimoireId, activeNotePath, flushPendingSave]
  );

  // Refresh backlinks when active note or drawer state changes
  useEffect(() => {
    if (!activeGrimoireId || !activeNotePath || !backlinksOpen) return;
    api
      .getBacklinks(activeGrimoireId, activeNotePath)
      .then(setBacklinks)
      .catch(() => setBacklinks([]));
  }, [activeGrimoireId, activeNotePath, backlinksOpen, notesIndex]);

  // Listen for external filesystem changes via Tauri watcher
  useEffect(() => {
    const unlistenPromise = listen<string[]>('grimoire:fs-changed', async (event) => {
      if (!activeGrimoireId || screen !== 'workspace') return;
      const changed = event.payload ?? [];
      const [nextTree, nextIndex, nextTasks] = await Promise.all([
        api.listFileTree(activeGrimoireId),
        api.indexGrimoire(activeGrimoireId),
        api.listTasks(activeGrimoireId),
      ]);
      setTree(nextTree);
      setNotesIndex(nextIndex);
      setTasks(nextTasks);

      if (
        activeNotePath &&
        changed.includes(activeNotePath) &&
        Date.now() > selfWriteUntilRef.current &&
        !dirtyContentRef.current
      ) {
        try {
          const fresh = await api.readNote(activeGrimoireId, activeNotePath);
          setNoteContent(fresh);
        } catch {
          // Note may have been deleted externally
        }
      }
      void refreshAppState();
    });

    return () => {
      void unlistenPromise.then((fn) => fn());
    };
  }, [activeGrimoireId, activeNotePath, refreshAppState, screen]);

  const handleNoteChange = useCallback(
    (nextContent: string) => {
      if (!activeGrimoireId || !activeNotePath) return;
      setNoteContent(nextContent);
      setSaveStatus('dirty');
      lastTypedAtRef.current = Date.now();
      dirtyContentRef.current = { path: activeNotePath, content: nextContent };

      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
      const targetId = activeGrimoireId;
      const targetPath = activeNotePath;
      saveTimerRef.current = window.setTimeout(async () => {
        if (!dirtyContentRef.current) return;
        const payload = dirtyContentRef.current;
        dirtyContentRef.current = null;
        setSaveStatus('saving');
        selfWriteUntilRef.current = Date.now() + 1000;
        await api.writeNote(targetId, targetPath, payload.content);
        setSaveStatus('saved');
        const [idx, taskList] = await Promise.all([
          api.indexGrimoire(targetId),
          api.listTasks(targetId),
        ]);
        setNotesIndex(idx);
        setTasks(taskList);
        void refreshAppState();
      }, 600);
    },
    [activeGrimoireId, activeNotePath, refreshAppState]
  );

  const handleSyncResult = useCallback(
    async (grimoireId: string, res: SyncResult) => {
      if (res.status === 'conflicts') {
        setConflictGrimoireId(grimoireId);
        setConflicts(res.conflicts);
        return;
      }
      showToast(res.message);
      await refreshAppState();
      if (grimoireId === activeGrimoireId && screen === 'workspace') {
        await loadGrimoireWorkspace(grimoireId, activeNotePath);
      }
      if (dumpVault && grimoireId === dumpVault.id) {
        await refreshDumpEntries();
      }
    },
    [
      activeGrimoireId,
      activeNotePath,
      dumpVault,
      loadGrimoireWorkspace,
      refreshAppState,
      refreshDumpEntries,
      screen,
      showToast,
    ]
  );

  useAutoSync({
    grimoire: activeGrimoire,
    lastTypedAtRef,
    hasPendingConflicts: conflicts.length > 0,
    onSynced: (res) => {
      if (activeGrimoire) {
        void handleSyncResult(activeGrimoire.id, res);
      }
    },
  });

  const handleOpenWikilink = useCallback(
    async (target: string) => {
      if (!activeGrimoireId) return;
      const clean = target.trim().replace(/\.md$/i, '').toLowerCase();
      const match = notesIndex.find((n) => {
        const stem = n.path.split('/').pop()?.replace(/\.md$/i, '').toLowerCase();
        return (
          n.path.replace(/\.md$/i, '').toLowerCase() === clean ||
          stem === clean ||
          n.title.toLowerCase() === clean
        );
      });

      if (match) {
        await handleSelectNote(match.path);
      } else {
        const created = await api.createNote(activeGrimoireId, `${target.trim()}.md`);
        await loadGrimoireWorkspace(activeGrimoireId, created);
      }
    },
    [activeGrimoireId, handleSelectNote, loadGrimoireWorkspace, notesIndex]
  );

  const handleOpenExistingFolder = async (pendingEntryPath?: string) => {
    const selected = await openFolderDialog({ directory: true, multiple: false });
    if (typeof selected === 'string') {
      const card = await api.addExistingGrimoire(selected);
      await refreshAppState();
      if (pendingEntryPath) {
        setScreen('dump');
        setReopenMoveEntryPath(pendingEntryPath);
      } else {
        await handleOpenGrimoire(card);
      }
    }
  };

  const handlePromptConfirm = async () => {
    if (!promptDialog || !activeGrimoireId) return;
    if (promptDialog.kind === 'new-note') {
      const name = promptDialog.value.trim();
      if (!name) return;
      const rel = promptDialog.parentDir ? `${promptDialog.parentDir}/${name}` : name;
      const created = await api.createNote(activeGrimoireId, rel);
      setPromptDialog(null);
      await loadGrimoireWorkspace(activeGrimoireId, created);
    } else if (promptDialog.kind === 'new-folder') {
      const folder = promptDialog.value.trim();
      if (!folder) return;
      await api.createFolder(activeGrimoireId, folder);
      setPromptDialog(null);
      await loadGrimoireWorkspace(activeGrimoireId, activeNotePath);
    } else if (promptDialog.kind === 'delete-note') {
      await api.deleteNote(activeGrimoireId, promptDialog.relPath);
      const nextPreferred =
        activeNotePath === promptDialog.relPath ? null : activeNotePath;
      setPromptDialog(null);
      await refreshAppState();
      await loadGrimoireWorkspace(activeGrimoireId, nextPreferred);
    }
  };

  useKeyboardShortcuts({
    onCommandPalette: () => setPaletteOpen((v) => !v),
    onQuickCapture: () => setCaptureOpen(true),
    onOpenDump: () => setScreen('dump'),
    onOpenTasks: () => {
      if (activeGrimoireId) {
        setScreen('workspace');
        setCenterView('tasks');
      }
    },
    onSync: () => {
      const id = screen === 'dump' ? dumpVault?.id ?? null : activeGrimoireId;
      if (id) {
        setCommitTargetId(id);
        setCommitModalOpen(true);
      }
    },
    onSaveNow: () => {
      void flushPendingSave();
    },
    onCycleViewMode: () => {
      setViewMode((prev) =>
        prev === 'wysiwyg'
          ? 'live'
          : prev === 'live'
            ? 'source'
            : prev === 'source'
              ? 'reading'
              : 'wysiwyg'
      );
    },
  });

  const commitTargetGrimoire =
    grimoires.find((g) => g.id === commitTargetId) ?? activeGrimoire;

  return (
    <I18nProvider locale={locale}>
      <div className="h-full w-full overflow-hidden">
        {screen === 'home' && (
          <HomeScreen
            grimoires={grimoires}
            openDumpCount={openDumpCount}
            appVersion={appVersion}
            onOpenGrimoire={(card) => void handleOpenGrimoire(card)}
            onOpenDump={() => setScreen('dump')}
            onCreateNew={() =>
              setSetupModal({ open: true, mode: 'create', card: null })
            }
            onOpenExisting={() => void handleOpenExistingFolder()}
            onCloneRepo={() =>
              setSetupModal({ open: true, mode: 'clone', card: null })
            }
            onEditGrimoire={(card) =>
              setSetupModal({ open: true, mode: 'edit', card })
            }
            onRemoveGrimoire={async (card) => {
              await api.removeGrimoire(card.id);
              await refreshAppState();
            }}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {screen === 'dump' && (
          <MentalDumpView
            entries={dumpEntries}
            grimoires={grimoires}
            dumpVault={dumpVault}
            reopenMoveEntryPath={reopenMoveEntryPath}
            onConsumedReopenMove={() => setReopenMoveEntryPath(null)}
            onBackHome={() => setScreen('home')}
            onRefreshDump={async () => {
              await refreshDumpEntries();
              await refreshAppState();
            }}
            onSyncDump={() => {
              if (dumpVault) {
                setCommitTargetId(dumpVault.id);
                setCommitModalOpen(true);
              }
            }}
            onCreateGrimoire={(pendingPath) => {
              setPendingDumpEntryPath(pendingPath ?? null);
              setSetupModal({ open: true, mode: 'create', card: null });
            }}
            onOpenExistingGrimoire={(pendingPath) => {
              void handleOpenExistingFolder(pendingPath);
            }}
            onCloneGrimoire={(pendingPath) => {
              setPendingDumpEntryPath(pendingPath ?? null);
              setSetupModal({ open: true, mode: 'clone', card: null });
            }}
          />
        )}

        {screen === 'workspace' && activeGrimoire && (
          <WorkspaceLayout
            grimoire={activeGrimoire}
            allGrimoires={grimoires}
            tree={tree}
            notesIndex={notesIndex}
            allTags={allTags}
            tasks={tasks}
            centerView={centerView}
            activeNotePath={activeNotePath}
            noteContent={noteContent}
            saveStatus={saveStatus}
            viewMode={viewMode}
            sidebarOpen={sidebarOpen}
            backlinksOpen={backlinksOpen}
            historyOpen={historyOpen}
            backlinks={backlinks}
            activeTagFilter={activeTagFilter}
            syncing={syncing}
            onGoHome={async () => {
              await flushPendingSave();
              await refreshAppState();
              setScreen('home');
            }}
            onSwitchGrimoire={(card) => void handleOpenGrimoire(card)}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            onToggleBacklinks={() => setBacklinksOpen((v) => !v)}
            onToggleHistory={() => setHistoryOpen((v) => !v)}
            onChangeViewMode={setViewMode}
            onChangeCenterView={setCenterView}
            onSelectNote={(rel) => void handleSelectNote(rel)}
            onSelectTagFilter={setActiveTagFilter}
            onNoteChange={handleNoteChange}
            onCreateNote={(parentDir) =>
              setPromptDialog({ kind: 'new-note', parentDir, value: '' })
            }
            onCreateFolder={() => setPromptDialog({ kind: 'new-folder', value: '' })}
            onTogglePin={async (relPath) => {
              await api.togglePinnedNote(activeGrimoire.id, relPath);
              await refreshAppState();
            }}
            onRenameItem={async (oldRel, newRel) => {
              const next = await api.renameNote(activeGrimoire.id, oldRel, newRel);
              await loadGrimoireWorkspace(
                activeGrimoire.id,
                activeNotePath === oldRel ? next : activeNotePath
              );
            }}
            onDeleteItem={(relPath) =>
              setPromptDialog({ kind: 'delete-note', relPath })
            }
            onAddTask={async (params) => {
              const created = await api.addTask({
                grimoireId: activeGrimoire.id,
                relPath: params.relPath,
                text: params.text,
                dueDate: params.dueDate,
              });
              const [nextTree, nextIndex, nextTasks] = await Promise.all([
                api.listFileTree(activeGrimoire.id),
                api.indexGrimoire(activeGrimoire.id),
                api.listTasks(activeGrimoire.id),
              ]);
              setTree(nextTree);
              setNotesIndex(nextIndex);
              setTasks(nextTasks);
              if (created.path === activeNotePath) {
                const fresh = await api.readNote(activeGrimoire.id, activeNotePath);
                setNoteContent(fresh);
              }
              void refreshAppState();
            }}
            onToggleTask={async (item) => {
              await api.toggleTask(activeGrimoire.id, item.path, item.lineNumber);
              const nextTasks = await api.listTasks(activeGrimoire.id);
              setTasks(nextTasks);
              if (item.path === activeNotePath) {
                const fresh = await api.readNote(activeGrimoire.id, activeNotePath);
                setNoteContent(fresh);
              }
              void refreshAppState();
            }}
            onDeleteTask={async (item) => {
              await api.deleteTask(activeGrimoire.id, item.path, item.lineNumber);
              const nextTasks = await api.listTasks(activeGrimoire.id);
              setTasks(nextTasks);
              if (item.path === activeNotePath) {
                const fresh = await api.readNote(activeGrimoire.id, activeNotePath);
                setNoteContent(fresh);
              }
              void refreshAppState();
            }}
            onOpenWikilink={(target) => void handleOpenWikilink(target)}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenQuickCapture={() => setCaptureOpen(true)}
            onOpenDump={async () => {
              await flushPendingSave();
              setScreen('dump');
            }}
            onOpenCommitSync={() => {
              void flushPendingSave().then(() => {
                setCommitTargetId(activeGrimoire.id);
                setCommitModalOpen(true);
              });
            }}
            onRestoredVersion={async (restoredContent) => {
              setNoteContent(restoredContent);
              setSaveStatus('saved');
              await loadGrimoireWorkspace(activeGrimoire.id, activeNotePath);
              showToast('Version restaurée');
            }}
          />
        )}

        {/* Modals */}
        <CommandPaletteModal
          open={paletteOpen}
          grimoireId={activeGrimoireId}
          onClose={() => setPaletteOpen(false)}
          onSelectNote={(rel) => {
            if (screen !== 'workspace') setScreen('workspace');
            void handleSelectNote(rel);
          }}
          onCreateNoteNamed={async (name) => {
            if (!activeGrimoireId) return;
            const created = await api.createNote(activeGrimoireId, name);
            if (screen !== 'workspace') setScreen('workspace');
            await loadGrimoireWorkspace(activeGrimoireId, created);
          }}
          onOpenDump={() => setScreen('dump')}
          onOpenTasks={() => {
            if (activeGrimoireId) {
              setScreen('workspace');
              setCenterView('tasks');
            }
          }}
          onOpenQuickCapture={() => setCaptureOpen(true)}
          onNewNote={() => setPromptDialog({ kind: 'new-note', value: '' })}
          onCreateGrimoire={() => {
            setPendingDumpEntryPath(null);
            setSetupModal({ open: true, mode: 'create', card: null });
          }}
          onOpenFolder={() => void handleOpenExistingFolder()}
          onOpenSettings={() => setSettingsOpen(true)}
          onSync={() => {
            if (activeGrimoireId) {
              setCommitTargetId(activeGrimoireId);
              setCommitModalOpen(true);
            }
          }}
          onGoHome={() => setScreen('home')}
        />

        <QuickCaptureModal
          open={captureOpen}
          activeGrimoire={activeGrimoire}
          onClose={() => setCaptureOpen(false)}
          onCapturedToDump={() => {
            void refreshDumpEntries();
            void refreshAppState();
            showToast('Déposé dans le Sas nocturne 🔮');
          }}
          onCapturedToNote={(gId, relPath, openFull) => {
            void refreshAppState();
            if (openFull) {
              const card = grimoires.find((g) => g.id === gId);
              if (card) void handleOpenGrimoire(card, relPath);
            } else if (gId === activeGrimoireId) {
              void loadGrimoireWorkspace(gId, activeNotePath ?? relPath);
              showToast(`Ajouté à ${relPath}`);
            }
          }}
        />

        <CommitSyncModal
          open={commitModalOpen}
          grimoire={commitTargetGrimoire}
          onClose={() => setCommitModalOpen(false)}
          onConfigureRemote={(card) => {
            setPendingDumpEntryPath(null);
            setSetupModal({ open: true, mode: 'edit', card });
          }}
          onResult={(res) => {
            if (commitTargetGrimoire) {
              setSyncing(false);
              void handleSyncResult(commitTargetGrimoire.id, res);
            }
          }}
        />

        <ConflictResolutionModal
          open={conflicts.length > 0}
          grimoireId={conflictGrimoireId}
          conflicts={conflicts}
          onClose={() => {
            setConflicts([]);
            setConflictGrimoireId(null);
          }}
          onResolved={(res) => {
            const id = conflictGrimoireId;
            setConflicts([]);
            setConflictGrimoireId(null);
            if (id) void handleSyncResult(id, res);
          }}
        />

        <GrimoireSetupModal
          open={setupModal.open}
          mode={setupModal.mode}
          editingCard={setupModal.card}
          defaultBaseDir={defaultBaseDir}
          onClose={() => {
            setPendingDumpEntryPath(null);
            setSetupModal((s) => ({ ...s, open: false }));
          }}
          onCompleted={async (card, shouldOpen) => {
            await refreshAppState();
            if (pendingDumpEntryPath) {
              const entryPath = pendingDumpEntryPath;
              setPendingDumpEntryPath(null);
              setScreen('dump');
              setReopenMoveEntryPath(entryPath);
            } else if (shouldOpen) {
              await handleOpenGrimoire(card);
            }
          }}
        />

        <SettingsModal
          open={settingsOpen}
          theme={theme}
          locale={locale}
          appVersion={appVersion}
          dumpVault={dumpVault}
          onClose={() => setSettingsOpen(false)}
          onChangeTheme={async (nextTheme) => {
            setTheme(nextTheme);
            await api.updateAppPreferences({ theme: nextTheme });
            await refreshAppState();
          }}
          onChangeLocale={async (nextLocale) => {
            await api.updateAppPreferences({ locale: nextLocale });
            await refreshAppState();
          }}
          onConfigureDumpVault={(card) =>
            setSetupModal({ open: true, mode: 'edit', card })
          }
        />

        {/* Prompt / Confirm native dialog for note/folder creation & deletion */}
        <Modal
          open={Boolean(promptDialog)}
          onClose={() => setPromptDialog(null)}
          title={
            promptDialog?.kind === 'new-note'
              ? locale === 'en'
                ? 'New note'
                : 'Nouvelle note'
              : promptDialog?.kind === 'new-folder'
                ? locale === 'en'
                  ? 'New folder'
                  : 'Nouveau dossier'
                : locale === 'en'
                  ? 'Confirm deletion'
                  : 'Confirmer la suppression'
          }
          maxWidthClass="w-[420px]"
        >
          <div className="p-6 flex flex-col gap-5">
            {promptDialog?.kind === 'delete-note' ? (
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {locale === 'en'
                  ? `Delete "${promptDialog.relPath}" permanently from disk?`
                  : `Supprimer « ${promptDialog.relPath} » définitivement du disque ?`}
              </p>
            ) : (
              <input
                autoFocus
                type="text"
                value={promptDialog?.value ?? ''}
                onChange={(e) =>
                  setPromptDialog((prev) =>
                    prev && prev.kind !== 'delete-note'
                      ? { ...prev, value: e.target.value }
                      : prev
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handlePromptConfirm();
                }}
                placeholder={
                  promptDialog?.kind === 'new-folder' ? 'ex. projets' : 'ex. idées-nocturnes'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border text-sm bg-[var(--bg-elevated)] text-[var(--text-primary)] outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            )}

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                autoFocus={promptDialog?.kind === 'delete-note'}
                onClick={() => setPromptDialog(null)}
                className="px-4 py-2 rounded-xl text-xs border hover:bg-[var(--bg-elevated)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {locale === 'en' ? 'Cancel' : 'Annuler'}
              </button>
              <button
                type="button"
                onClick={() => void handlePromptConfirm()}
                className="px-4 py-2 rounded-xl text-xs font-medium text-white"
                style={{
                  backgroundColor:
                    promptDialog?.kind === 'delete-note'
                      ? 'var(--status-danger)'
                      : 'var(--accent-strong)',
                }}
              >
                {promptDialog?.kind === 'delete-note'
                  ? locale === 'en'
                    ? 'Delete'
                    : 'Supprimer'
                  : locale === 'en'
                    ? 'Create'
                    : 'Créer'}
              </button>
            </div>
          </div>
        </Modal>

        {/* Discreet bottom-right toast */}
        {toast && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border text-xs font-medium shadow-xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            {toast}
          </div>
        )}
      </div>
    </I18nProvider>
  );
}

export default App;
