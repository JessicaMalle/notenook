use std::fs;
use std::path::{Path, PathBuf};

use uuid::Uuid;

use crate::git;
use crate::models::{AppConfig, GrimoireCard, GrimoireEntry, GrimoireMeta, GrimoireSettingsUpdate};

const META_FILENAME: &str = ".notenook.json";

pub fn get_config_file_path(app_config_dir: &Path) -> PathBuf {
    app_config_dir.join("config.json")
}

pub fn load_config(app_config_dir: &Path) -> Result<AppConfig, String> {
    let path = get_config_file_path(app_config_dir);
    if !path.exists() {
        return Ok(AppConfig::default());
    }
    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("Impossible de lire la configuration : {e}"))?;
    serde_json::from_str::<AppConfig>(&raw)
        .map_err(|e| format!("Configuration JSON invalide : {e}"))
}

pub fn save_config(app_config_dir: &Path, config: &AppConfig) -> Result<(), String> {
    fs::create_dir_all(app_config_dir)
        .map_err(|e| format!("Impossible de créer le dossier de configuration : {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(app_config_dir, fs::Permissions::from_mode(0o700));
    }
    let path = get_config_file_path(app_config_dir);
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Erreur de sérialisation config : {e}"))?;
    let tmp = app_config_dir.join(format!(".config.{}.tmp", Uuid::new_v4()));
    fs::write(&tmp, json).map_err(|e| format!("Erreur d'écriture config : {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    }
    fs::rename(&tmp, &path).map_err(|e| format!("Erreur de sauvegarde config : {e}"))?;
    Ok(())
}

pub fn read_grimoire_meta(repo_path: &Path) -> GrimoireMeta {
    let meta_path = repo_path.join(META_FILENAME);
    if !meta_path.exists() {
        return GrimoireMeta::default();
    }
    match fs::read_to_string(&meta_path) {
        Ok(raw) => serde_json::from_str::<GrimoireMeta>(&raw).unwrap_or_default(),
        Err(_) => GrimoireMeta::default(),
    }
}

pub fn write_grimoire_meta(repo_path: &Path, meta: &GrimoireMeta) -> Result<(), String> {
    let meta_path = repo_path.join(META_FILENAME);
    let json = serde_json::to_string_pretty(meta)
        .map_err(|e| format!("Erreur de sérialisation .notenook.json : {e}"))?;
    let tmp = repo_path.join(format!(".notenook.{}.tmp", Uuid::new_v4()));
    fs::write(&tmp, format!("{json}\n"))
        .map_err(|e| format!("Erreur d'écriture .notenook.json : {e}"))?;
    fs::rename(&tmp, &meta_path)
        .map_err(|e| format!("Erreur de sauvegarde .notenook.json : {e}"))?;
    Ok(())
}

pub fn ensure_default_dump_vault(app_config_dir: &Path) -> Result<AppConfig, String> {
    let mut config = load_config(app_config_dir)?;
    if let Some(ref dump_id) = config.dump_grimoire_id {
        if config.grimoires.iter().any(|g| &g.id == dump_id) {
            return Ok(config);
        }
    }

    let base_docs = dirs::document_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Impossible de localiser le dossier Documents".to_string())?;
    let dump_dir = base_docs.join("NoteNook").join("sas-de-decharge");
    fs::create_dir_all(dump_dir.join("thoughts"))
        .map_err(|e| format!("Impossible de créer le dossier du sas de décharge : {e}"))?;

    if !dump_dir.join(".git").exists() {
        git::init_grimoire_repo(&dump_dir, None)?;
    }

    let meta_path = dump_dir.join(META_FILENAME);
    if !meta_path.exists() {
        let meta = GrimoireMeta {
            name: Some("Sas de décharge".to_string()),
            slug: Some("luna/sas-de-decharge".to_string()),
            description: Some("Sas de décharge mentale & idées tardives".to_string()),
            emoji: Some("🔮".to_string()),
            visibility: Some("local".to_string()),
            assets_dir: Some("assets".to_string()),
            capture_mode: Some("inbox".to_string()),
            journal_dir: Some("journal".to_string()),
            inbox_file: Some("inbox.md".to_string()),
        };
        write_grimoire_meta(&dump_dir, &meta)?;
    }

    let dump_path_str = dump_dir.to_string_lossy().to_string();
    let id = if let Some(existing) = config.grimoires.iter().find(|g| g.path == dump_path_str) {
        existing.id.clone()
    } else {
        let new_id = Uuid::new_v4().to_string();
        config.grimoires.push(GrimoireEntry {
            id: new_id.clone(),
            path: dump_path_str,
            auto_sync_enabled: false,
            auto_sync_interval_secs: 300,
            pinned_paths: Vec::new(),
        });
        new_id
    };

    config.dump_grimoire_id = Some(id);
    save_config(app_config_dir, &config)?;
    Ok(config)
}

pub fn build_grimoire_card(entry: &GrimoireEntry, dump_grimoire_id: Option<&str>) -> GrimoireCard {
    let repo_path = PathBuf::from(&entry.path);
    let missing_on_disk = !repo_path.exists();
    let is_dump_vault = dump_grimoire_id == Some(entry.id.as_str());

    let folder_name = repo_path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("grimoire")
        .to_string();

    if missing_on_disk {
        return GrimoireCard {
            id: entry.id.clone(),
            path: entry.path.clone(),
            slug: folder_name.clone(),
            display_name: folder_name,
            description: "Dossier introuvable sur le disque".to_string(),
            emoji: "⚠️".to_string(),
            visibility: "local".to_string(),
            last_commit_message: None,
            last_commit_timestamp: None,
            branch: None,
            dirty_count: 0,
            ahead: 0,
            behind: 0,
            has_remote: false,
            remote_url: None,
            is_git_repo: false,
            is_dump_vault,
            missing_on_disk: true,
            auto_sync_enabled: entry.auto_sync_enabled,
            auto_sync_interval_secs: entry.auto_sync_interval_secs,
            pinned_paths: entry.pinned_paths.clone(),
            assets_dir: "assets".to_string(),
            capture_mode: "daily".to_string(),
            journal_dir: "journal".to_string(),
            inbox_file: "inbox.md".to_string(),
        };
    }

    let meta = read_grimoire_meta(&repo_path);
    let summary = git::get_repo_summary(&repo_path);

    let default_slug = summary
        .remote_url
        .as_deref()
        .and_then(git::parse_remote_slug)
        .unwrap_or_else(|| folder_name.clone());

    let slug = meta
        .slug
        .clone()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(default_slug);

    let display_name = meta
        .name
        .clone()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| folder_name.clone());

    let visibility = meta.visibility.clone().unwrap_or_else(|| {
        if summary.has_remote {
            "private".to_string()
        } else {
            "local".to_string()
        }
    });

    let description = meta
        .description
        .clone()
        .unwrap_or_else(|| "Grimoire de notes Markdown".to_string());
    let emoji = meta.emoji.clone().unwrap_or_else(|| "🔮".to_string());

    GrimoireCard {
        id: entry.id.clone(),
        path: entry.path.clone(),
        slug,
        display_name,
        description,
        emoji,
        visibility,
        last_commit_message: summary.last_commit_message,
        last_commit_timestamp: summary.last_commit_timestamp,
        branch: summary.branch,
        dirty_count: summary.dirty_count,
        ahead: summary.ahead,
        behind: summary.behind,
        has_remote: summary.has_remote,
        remote_url: summary.remote_url,
        is_git_repo: summary.is_git_repo,
        is_dump_vault,
        missing_on_disk: false,
        auto_sync_enabled: entry.auto_sync_enabled,
        auto_sync_interval_secs: entry.auto_sync_interval_secs,
        pinned_paths: entry.pinned_paths.clone(),
        assets_dir: meta.assets_dir.unwrap_or_else(|| "assets".to_string()),
        capture_mode: meta.capture_mode.unwrap_or_else(|| "daily".to_string()),
        journal_dir: meta.journal_dir.unwrap_or_else(|| "journal".to_string()),
        inbox_file: meta.inbox_file.unwrap_or_else(|| "inbox.md".to_string()),
    }
}

pub fn update_grimoire_settings(
    app_config_dir: &Path,
    update: GrimoireSettingsUpdate,
) -> Result<GrimoireCard, String> {
    let mut config = load_config(app_config_dir)?;
    let entry = config
        .grimoires
        .iter_mut()
        .find(|g| g.id == update.id)
        .ok_or_else(|| "Grimoire introuvable".to_string())?;

    if let Some(enabled) = update.auto_sync_enabled {
        entry.auto_sync_enabled = enabled;
    }
    if let Some(interval) = update.auto_sync_interval_secs {
        entry.auto_sync_interval_secs = interval.max(30);
    }

    let repo_path = PathBuf::from(&entry.path);
    if !repo_path.exists() {
        return Err("Le dossier du grimoire n'existe pas sur le disque".to_string());
    }

    let has_meta_changes = update.name.is_some()
        || update.slug.is_some()
        || update.description.is_some()
        || update.emoji.is_some()
        || update.visibility.is_some()
        || update.assets_dir.is_some()
        || update.capture_mode.is_some()
        || update.journal_dir.is_some()
        || update.inbox_file.is_some();

    if has_meta_changes {
        let mut meta = read_grimoire_meta(&repo_path);
        if let Some(v) = update.name {
            meta.name = non_empty(v);
        }
        if let Some(v) = update.slug {
            meta.slug = non_empty(v);
        }
        if let Some(v) = update.description {
            meta.description = non_empty(v);
        }
        if let Some(v) = update.emoji {
            meta.emoji = non_empty(v);
        }
        if let Some(v) = update.visibility {
            meta.visibility = non_empty(v);
        }
        if let Some(v) = update.assets_dir {
            meta.assets_dir = non_empty(v);
        }
        if let Some(v) = update.capture_mode {
            meta.capture_mode = non_empty(v);
        }
        if let Some(v) = update.journal_dir {
            meta.journal_dir = non_empty(v);
        }
        if let Some(v) = update.inbox_file {
            meta.inbox_file = non_empty(v);
        }
        write_grimoire_meta(&repo_path, &meta)?;
    }

    if let Some(remote) = update.remote_url {
        let trimmed = remote.trim();
        if !trimmed.is_empty() {
            git::set_remote_origin(&repo_path, trimmed)?;
        }
    }

    let updated_entry = entry.clone();
    let dump_id = config.dump_grimoire_id.clone();
    save_config(app_config_dir, &config)?;
    Ok(build_grimoire_card(&updated_entry, dump_id.as_deref()))
}

fn non_empty(s: String) -> Option<String> {
    let trimmed = s.trim().to_string();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    }
}
