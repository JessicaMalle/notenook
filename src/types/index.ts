export type ThemeMode = 'dark' | 'light' | 'system';
export type Locale = 'fr' | 'en';
export type EditorViewMode = 'wysiwyg' | 'live' | 'source' | 'reading';

export interface AppConfig {
  grimoires: GrimoireEntry[];
  dumpGrimoireId: string | null;
  theme: ThemeMode;
  locale: Locale;
  lastOpenedGrimoireId: string | null;
}

export interface GrimoireEntry {
  id: string;
  path: string;
  autoSyncEnabled: boolean;
  autoSyncIntervalSecs: number;
  pinnedPaths: string[];
}

export interface GrimoireCard {
  id: string;
  path: string;
  slug: string;
  displayName: string;
  description: string;
  emoji: string;
  visibility: 'private' | 'public' | 'local' | string;
  lastCommitMessage: string | null;
  lastCommitTimestamp: number | null;
  branch: string | null;
  dirtyCount: number;
  ahead: number;
  behind: number;
  hasRemote: boolean;
  remoteUrl: string | null;
  isGitRepo: boolean;
  isDumpVault: boolean;
  missingOnDisk: boolean;
  autoSyncEnabled: boolean;
  autoSyncIntervalSecs: number;
  pinnedPaths: string[];
  assetsDir: string;
  captureMode: 'daily' | 'inbox' | string;
  journalDir: string;
  inboxFile: string;
}

export interface GrimoireSettingsUpdate {
  id: string;
  name?: string;
  slug?: string;
  description?: string;
  emoji?: string;
  visibility?: string;
  assetsDir?: string;
  captureMode?: string;
  journalDir?: string;
  inboxFile?: string;
  autoSyncEnabled?: boolean;
  autoSyncIntervalSecs?: number;
  remoteUrl?: string;
}

export interface FileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: FileTreeNode[];
}

export interface NoteIndexItem {
  path: string;
  title: string;
  tags: string[];
  wikilinks: string[];
  updatedAt: number;
  excerpt: string;
}

export interface BacklinkItem {
  sourcePath: string;
  sourceTitle: string;
  snippet: string;
  lineNumber: number;
}

export interface SearchResult {
  path: string;
  title: string;
  lineNumber: number;
  snippet: string;
  score: number;
}

export interface GitStatusFile {
  path: string;
  status: string;
}

export interface GitStatusInfo {
  branch: string;
  hasRemote: boolean;
  remoteUrl: string | null;
  ahead: number;
  behind: number;
  files: GitStatusFile[];
  suggestedMessage: string;
}

export interface GitCommitItem {
  hash: string;
  message: string;
  timestamp: number;
  author: string;
}

export interface GitConflictFile {
  path: string;
  localContent: string;
  remoteContent: string;
}

export type ConflictChoice = 'keep_local' | 'keep_remote' | 'keep_both';

export interface ConflictResolution {
  path: string;
  choice: ConflictChoice;
  localContent: string;
  remoteContent: string;
}

export interface SyncResult {
  status: 'synced' | 'committed' | 'no_remote' | 'conflicts' | string;
  committed: boolean;
  pushed: boolean;
  conflicts: GitConflictFile[];
  message: string;
}

export interface DumpEntry {
  id: string;
  filePath: string;
  content: string;
  createdAt: string;
  category: string | null;
  status: 'open' | 'released' | 'archived' | 'moved' | string;
  movedTo: string | null;
}

export interface TodoItem {
  id: string;
  path: string;
  noteTitle: string;
  lineNumber: number;
  text: string;
  completed: boolean;
  tags: string[];
  dueDate: string | null;
}
