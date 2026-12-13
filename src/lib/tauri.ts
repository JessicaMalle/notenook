import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import type {
  AppConfig,
  BacklinkItem,
  ConflictResolution,
  DumpEntry,
  FileTreeNode,
  GitCommitItem,
  GitStatusInfo,
  GrimoireCard,
  GrimoireSettingsUpdate,
  NoteIndexItem,
  SearchResult,
  SyncResult,
  TodoItem,
} from '@/types';

export const api = {
  getAppState: () => invoke<[AppConfig, GrimoireCard[]]>('get_app_state'),

  updateAppPreferences: (prefs: {
    theme?: string;
    locale?: string;
    lastOpenedGrimoireId?: string | null;
  }) =>
    invoke<AppConfig>('update_app_preferences', {
      theme: prefs.theme,
      locale: prefs.locale,
      lastOpenedGrimoireId:
        prefs.lastOpenedGrimoireId === undefined ? undefined : prefs.lastOpenedGrimoireId,
    }),

  addExistingGrimoire: (path: string) =>
    invoke<GrimoireCard>('add_existing_grimoire', { path }),

  createNewGrimoire: (params: {
    path: string;
    name?: string;
    description?: string;
    emoji?: string;
    visibility?: string;
    remoteUrl?: string;
  }) => invoke<GrimoireCard>('create_new_grimoire', params),

  cloneGrimoire: (remoteUrl: string, destPath: string) =>
    invoke<GrimoireCard>('clone_grimoire', { remoteUrl, destPath }),

  removeGrimoire: (id: string) => invoke<void>('remove_grimoire', { id }),

  updateGrimoireSettings: (update: GrimoireSettingsUpdate) =>
    invoke<GrimoireCard>('update_grimoire_settings', { update }),

  togglePinnedNote: (grimoireId: string, relPath: string) =>
    invoke<string[]>('toggle_pinned_note', { grimoireId, relPath }),

  setDumpVaultGrimoire: (grimoireId: string) =>
    invoke<AppConfig>('set_dump_vault_grimoire', { grimoireId }),

  watchGrimoire: (grimoireId: string) =>
    invoke<void>('watch_grimoire', { grimoireId }),

  listFileTree: (grimoireId: string) =>
    invoke<FileTreeNode[]>('list_file_tree', { grimoireId }),

  indexGrimoire: (grimoireId: string) =>
    invoke<NoteIndexItem[]>('index_grimoire', { grimoireId }),

  readNote: (grimoireId: string, relPath: string) =>
    invoke<string>('read_note', { grimoireId, relPath }),

  writeNote: (grimoireId: string, relPath: string, content: string) =>
    invoke<void>('write_note', { grimoireId, relPath, content }),

  createNote: (grimoireId: string, relPath: string, initialContent?: string) =>
    invoke<string>('create_note', { grimoireId, relPath, initialContent }),

  createFolder: (grimoireId: string, relPath: string) =>
    invoke<void>('create_folder', { grimoireId, relPath }),

  renameNote: (grimoireId: string, oldRel: string, newRel: string) =>
    invoke<string>('rename_note', { grimoireId, oldRel, newRel }),

  deleteNote: (grimoireId: string, relPath: string) =>
    invoke<void>('delete_note', { grimoireId, relPath }),

  getBacklinks: (grimoireId: string, relPath: string) =>
    invoke<BacklinkItem[]>('get_backlinks', { grimoireId, relPath }),

  searchNotes: (grimoireId: string, query: string) =>
    invoke<SearchResult[]>('search_notes', { grimoireId, query }),

  savePastedImage: (grimoireId: string, filenameHint: string, base64Data: string) =>
    invoke<string>('save_pasted_image', { grimoireId, filenameHint, base64Data }),

  appendQuickCapture: (
    grimoireId: string,
    content: string,
    tags: string[],
    modeOverride?: string
  ) =>
    invoke<string>('append_quick_capture', {
      grimoireId,
      content,
      tags,
      modeOverride,
    }),

  getGitStatus: (grimoireId: string) =>
    invoke<GitStatusInfo>('get_git_status', { grimoireId }),

  commitAndSync: (grimoireId: string, message?: string, push = true) =>
    invoke<SyncResult>('commit_and_sync', { grimoireId, message, push }),

  resolveGitConflicts: (grimoireId: string, resolutions: ConflictResolution[]) =>
    invoke<SyncResult>('resolve_git_conflicts', { grimoireId, resolutions }),

  getFileHistory: (grimoireId: string, relPath: string) =>
    invoke<GitCommitItem[]>('get_file_history', { grimoireId, relPath }),

  getFileAtCommit: (grimoireId: string, relPath: string, commitHash: string) =>
    invoke<string>('get_file_at_commit', { grimoireId, relPath, commitHash }),

  restoreFileVersion: (grimoireId: string, relPath: string, commitHash: string) =>
    invoke<string>('restore_file_version', { grimoireId, relPath, commitHash }),

  listDumpEntries: () => invoke<DumpEntry[]>('list_dump_entries'),

  addDumpEntry: (content: string, category?: string) =>
    invoke<DumpEntry>('add_dump_entry', { content, category }),

  updateDumpEntryStatus: (filePath: string, status: string) =>
    invoke<DumpEntry>('update_dump_entry_status', { filePath, status }),

  updateDumpEntryContent: (
    filePath: string,
    content: string,
    category?: string | null
  ) =>
    invoke<DumpEntry>('update_dump_entry_content', {
      filePath,
      content,
      category: category === undefined ? undefined : category,
    }),

  moveDumpEntryToGrimoire: (params: {
    entryFilePath: string;
    targetGrimoireId: string;
    mode: 'new_note' | 'append_note' | 'add_task';
    targetRelPath?: string;
    newNoteTitle?: string;
  }) => invoke<[DumpEntry, string]>('move_dump_entry_to_grimoire', params),

  listTasks: (grimoireId: string) =>
    invoke<TodoItem[]>('list_tasks', { grimoireId }),

  addTask: (params: {
    grimoireId: string;
    relPath?: string;
    text: string;
    dueDate?: string;
    tags?: string[];
  }) =>
    invoke<TodoItem>('add_task', {
      grimoireId: params.grimoireId,
      relPath: params.relPath,
      text: params.text,
      dueDate: params.dueDate,
      tags: params.tags ?? [],
    }),

  toggleTask: (grimoireId: string, relPath: string, lineNumber: number) =>
    invoke<TodoItem>('toggle_task', { grimoireId, relPath, lineNumber }),

  deleteTask: (grimoireId: string, relPath: string, lineNumber: number) =>
    invoke<void>('delete_task', { grimoireId, relPath, lineNumber }),
};

export function resolveLocalAssetUrl(grimoirePath: string, relativeAssetPath: string): string {
  const cleanRoot = grimoirePath.replace(/\/+$/, '');
  const cleanRel = relativeAssetPath.replace(/^\/+/, '');
  return convertFileSrc(`${cleanRoot}/${cleanRel}`);
}
