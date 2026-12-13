use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub grimoires: Vec<GrimoireEntry>,
    pub dump_grimoire_id: Option<String>,
    pub theme: String,
    pub locale: String,
    pub last_opened_grimoire_id: Option<String>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            grimoires: Vec::new(),
            dump_grimoire_id: None,
            theme: "dark".to_string(),
            locale: "fr".to_string(),
            last_opened_grimoire_id: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrimoireEntry {
    pub id: String,
    pub path: String,
    #[serde(default)]
    pub auto_sync_enabled: bool,
    #[serde(default = "default_auto_sync_interval")]
    pub auto_sync_interval_secs: u64,
    #[serde(default)]
    pub pinned_paths: Vec<String>,
}

fn default_auto_sync_interval() -> u64 {
    300
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrimoireMeta {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slug: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub emoji: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub visibility: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assets_dir: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub capture_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub journal_dir: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub inbox_file: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrimoireCard {
    pub id: String,
    pub path: String,
    pub slug: String,
    pub display_name: String,
    pub description: String,
    pub emoji: String,
    pub visibility: String,
    pub last_commit_message: Option<String>,
    pub last_commit_timestamp: Option<i64>,
    pub branch: Option<String>,
    pub dirty_count: usize,
    pub ahead: usize,
    pub behind: usize,
    pub has_remote: bool,
    pub remote_url: Option<String>,
    pub is_git_repo: bool,
    pub is_dump_vault: bool,
    pub missing_on_disk: bool,
    pub auto_sync_enabled: bool,
    pub auto_sync_interval_secs: u64,
    pub pinned_paths: Vec<String>,
    pub assets_dir: String,
    pub capture_mode: String,
    pub journal_dir: String,
    pub inbox_file: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrimoireSettingsUpdate {
    pub id: String,
    pub name: Option<String>,
    pub slug: Option<String>,
    pub description: Option<String>,
    pub emoji: Option<String>,
    pub visibility: Option<String>,
    pub assets_dir: Option<String>,
    pub capture_mode: Option<String>,
    pub journal_dir: Option<String>,
    pub inbox_file: Option<String>,
    pub auto_sync_enabled: Option<bool>,
    pub auto_sync_interval_secs: Option<u64>,
    pub remote_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileTreeNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Vec<FileTreeNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteIndexItem {
    pub path: String,
    pub title: String,
    pub tags: Vec<String>,
    pub wikilinks: Vec<String>,
    pub updated_at: i64,
    pub excerpt: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BacklinkItem {
    pub source_path: String,
    pub source_title: String,
    pub snippet: String,
    pub line_number: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResult {
    pub path: String,
    pub title: String,
    pub line_number: usize,
    pub snippet: String,
    pub score: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatusFile {
    pub path: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatusInfo {
    pub branch: String,
    pub has_remote: bool,
    pub remote_url: Option<String>,
    pub ahead: usize,
    pub behind: usize,
    pub files: Vec<GitStatusFile>,
    pub suggested_message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitCommitItem {
    pub hash: String,
    pub message: String,
    pub timestamp: i64,
    pub author: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitConflictFile {
    pub path: String,
    pub local_content: String,
    pub remote_content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ConflictChoice {
    KeepLocal,
    KeepRemote,
    KeepBoth,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConflictResolution {
    pub path: String,
    pub choice: ConflictChoice,
    pub local_content: String,
    pub remote_content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncResult {
    pub status: String,
    pub committed: bool,
    pub pushed: bool,
    pub conflicts: Vec<GitConflictFile>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DumpEntry {
    pub id: String,
    pub file_path: String,
    pub content: String,
    pub created_at: String,
    pub category: Option<String>,
    pub status: String,
    pub moved_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TodoItem {
    pub id: String,
    pub path: String,
    pub note_title: String,
    pub line_number: usize,
    pub text: String,
    pub completed: bool,
    pub tags: Vec<String>,
    pub due_date: Option<String>,
}
