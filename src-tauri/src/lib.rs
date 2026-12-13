mod config;
mod dump;
mod git;
mod models;
mod notes;
mod tasks;
mod watcher;

use std::path::PathBuf;

use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

use crate::models::{
    AppConfig, BacklinkItem, ConflictResolution, DumpEntry, FileTreeNode, GitCommitItem,
    GitStatusInfo, GrimoireCard, GrimoireEntry, GrimoireMeta, GrimoireSettingsUpdate,
    NoteIndexItem, SearchResult, SyncResult, TodoItem,
};
use crate::watcher::WatcherState;

fn app_config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map_err(|e| format!("Impossible de récupérer le dossier config : {e}"))
}

fn find_grimoire_entry<'a>(config: &'a AppConfig, id: &str) -> Result<&'a GrimoireEntry, String> {
    config
        .grimoires
        .iter()
        .find(|g| g.id == id)
        .ok_or_else(|| "Grimoire introuvable".to_string())
}

#[tauri::command]
fn get_app_state(app: AppHandle) -> Result<(AppConfig, Vec<GrimoireCard>), String> {
    let dir = app_config_dir(&app)?;
    let config = config::ensure_default_dump_vault(&dir)?;
    let dump_id = config.dump_grimoire_id.as_deref();
    let cards = config
        .grimoires
        .iter()
        .map(|g| config::build_grimoire_card(g, dump_id))
        .collect();
    Ok((config, cards))
}

#[tauri::command]
fn update_app_preferences(
    app: AppHandle,
    theme: Option<String>,
    locale: Option<String>,
    last_opened_grimoire_id: Option<Option<String>>,
) -> Result<AppConfig, String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    if let Some(t) = theme {
        cfg.theme = t;
    }
    if let Some(l) = locale {
        cfg.locale = l;
    }
    if let Some(last) = last_opened_grimoire_id {
        cfg.last_opened_grimoire_id = last;
    }
    config::save_config(&dir, &cfg)?;
    Ok(cfg)
}

#[tauri::command]
fn add_existing_grimoire(app: AppHandle, path: String) -> Result<GrimoireCard, String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    let target = PathBuf::from(&path);
    if !target.exists() || !target.is_dir() {
        return Err("Le dossier sélectionné n'existe pas".to_string());
    }

    let canon = target
        .canonicalize()
        .unwrap_or(target)
        .to_string_lossy()
        .to_string();

    if let Some(existing) = cfg.grimoires.iter().find(|g| g.path == canon) {
        return Ok(config::build_grimoire_card(
            existing,
            cfg.dump_grimoire_id.as_deref(),
        ));
    }

    let entry = GrimoireEntry {
        id: Uuid::new_v4().to_string(),
        path: canon,
        auto_sync_enabled: false,
        auto_sync_interval_secs: 300,
        pinned_paths: Vec::new(),
    };
    cfg.grimoires.push(entry.clone());
    config::save_config(&dir, &cfg)?;
    Ok(config::build_grimoire_card(
        &entry,
        cfg.dump_grimoire_id.as_deref(),
    ))
}

#[tauri::command]
fn create_new_grimoire(
    app: AppHandle,
    path: String,
    name: Option<String>,
    description: Option<String>,
    emoji: Option<String>,
    visibility: Option<String>,
    remote_url: Option<String>,
) -> Result<GrimoireCard, String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    let target = PathBuf::from(&path);

    git::init_grimoire_repo(&target, remote_url.as_deref())?;

    if name.is_some() || description.is_some() || emoji.is_some() || visibility.is_some() {
        let meta = GrimoireMeta {
            name,
            description,
            emoji,
            visibility,
            ..Default::default()
        };
        config::write_grimoire_meta(&target, &meta)?;
    }

    let canon = target
        .canonicalize()
        .unwrap_or(target)
        .to_string_lossy()
        .to_string();

    if let Some(existing) = cfg.grimoires.iter().find(|g| g.path == canon) {
        return Ok(config::build_grimoire_card(
            existing,
            cfg.dump_grimoire_id.as_deref(),
        ));
    }

    let entry = GrimoireEntry {
        id: Uuid::new_v4().to_string(),
        path: canon,
        auto_sync_enabled: false,
        auto_sync_interval_secs: 300,
        pinned_paths: Vec::new(),
    };
    cfg.grimoires.push(entry.clone());
    config::save_config(&dir, &cfg)?;
    Ok(config::build_grimoire_card(
        &entry,
        cfg.dump_grimoire_id.as_deref(),
    ))
}

#[tauri::command]
fn clone_grimoire(app: AppHandle, remote_url: String, dest_path: String) -> Result<GrimoireCard, String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    let target = PathBuf::from(&dest_path);

    git::clone_grimoire_repo(&remote_url, &target)?;

    let canon = target
        .canonicalize()
        .unwrap_or(target)
        .to_string_lossy()
        .to_string();

    let entry = GrimoireEntry {
        id: Uuid::new_v4().to_string(),
        path: canon,
        auto_sync_enabled: false,
        auto_sync_interval_secs: 300,
        pinned_paths: Vec::new(),
    };
    cfg.grimoires.push(entry.clone());
    config::save_config(&dir, &cfg)?;
    Ok(config::build_grimoire_card(
        &entry,
        cfg.dump_grimoire_id.as_deref(),
    ))
}

#[tauri::command]
fn remove_grimoire(app: AppHandle, id: String) -> Result<(), String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    if cfg.dump_grimoire_id.as_deref() == Some(id.as_str()) {
        return Err("Le sas de décharge ne peut pas être supprimé depuis ici".to_string());
    }
    cfg.grimoires.retain(|g| g.id != id);
    if cfg.last_opened_grimoire_id.as_deref() == Some(id.as_str()) {
        cfg.last_opened_grimoire_id = None;
    }
    config::save_config(&dir, &cfg)
}

#[tauri::command]
fn update_grimoire_settings(
    app: AppHandle,
    update: GrimoireSettingsUpdate,
) -> Result<GrimoireCard, String> {
    let dir = app_config_dir(&app)?;
    config::update_grimoire_settings(&dir, update)
}

#[tauri::command]
fn toggle_pinned_note(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
) -> Result<Vec<String>, String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    let entry = cfg
        .grimoires
        .iter_mut()
        .find(|g| g.id == grimoire_id)
        .ok_or_else(|| "Grimoire introuvable".to_string())?;
    if let Some(pos) = entry.pinned_paths.iter().position(|p| p == &rel_path) {
        entry.pinned_paths.remove(pos);
    } else {
        entry.pinned_paths.push(rel_path);
    }
    let result = entry.pinned_paths.clone();
    config::save_config(&dir, &cfg)?;
    Ok(result)
}

#[tauri::command]
fn set_dump_vault_grimoire(app: AppHandle, grimoire_id: String) -> Result<AppConfig, String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    let _ = find_grimoire_entry(&cfg, &grimoire_id)?;
    cfg.dump_grimoire_id = Some(grimoire_id);
    config::save_config(&dir, &cfg)?;
    Ok(cfg)
}

#[tauri::command]
fn watch_grimoire(
    app: AppHandle,
    watcher_state: State<WatcherState>,
    grimoire_id: String,
) -> Result<(), String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    watcher::start_watching(&watcher_state, app, PathBuf::from(&entry.path))
}

#[tauri::command]
fn list_file_tree(app: AppHandle, grimoire_id: String) -> Result<Vec<FileTreeNode>, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    let repo = PathBuf::from(&entry.path);
    let meta = config::read_grimoire_meta(&repo);
    let assets_dir = meta.assets_dir.unwrap_or_else(|| "assets".to_string());
    notes::list_file_tree(&repo, &assets_dir)
}

#[tauri::command]
fn index_grimoire(app: AppHandle, grimoire_id: String) -> Result<Vec<NoteIndexItem>, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    let repo = PathBuf::from(&entry.path);
    let meta = config::read_grimoire_meta(&repo);
    let assets_dir = meta.assets_dir.unwrap_or_else(|| "assets".to_string());
    notes::index_grimoire(&repo, &assets_dir)
}

#[tauri::command]
fn read_note(app: AppHandle, grimoire_id: String, rel_path: String) -> Result<String, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    notes::read_note(Path::new(&entry.path), &rel_path)
}

#[tauri::command]
fn write_note(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
    content: String,
) -> Result<(), String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    notes::write_note(Path::new(&entry.path), &rel_path, &content)
}

#[tauri::command]
fn create_note(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
    initial_content: Option<String>,
) -> Result<String, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    notes::create_note(
        Path::new(&entry.path),
        &rel_path,
        initial_content.as_deref().unwrap_or(""),
    )
}

#[tauri::command]
fn create_folder(app: AppHandle, grimoire_id: String, rel_path: String) -> Result<(), String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    notes::create_folder(Path::new(&entry.path), &rel_path)
}

#[tauri::command]
fn rename_note(
    app: AppHandle,
    grimoire_id: String,
    old_rel: String,
    new_rel: String,
) -> Result<String, String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    let entry = cfg
        .grimoires
        .iter_mut()
        .find(|g| g.id == grimoire_id)
        .ok_or_else(|| "Grimoire introuvable".to_string())?;
    let next_rel = notes::rename_note(Path::new(&entry.path), &old_rel, &new_rel)?;
    for p in entry.pinned_paths.iter_mut() {
        if p == &old_rel {
            *p = next_rel.clone();
        }
    }
    config::save_config(&dir, &cfg)?;
    Ok(next_rel)
}

#[tauri::command]
fn delete_note(app: AppHandle, grimoire_id: String, rel_path: String) -> Result<(), String> {
    let dir = app_config_dir(&app)?;
    let mut cfg = config::load_config(&dir)?;
    let entry = cfg
        .grimoires
        .iter_mut()
        .find(|g| g.id == grimoire_id)
        .ok_or_else(|| "Grimoire introuvable".to_string())?;
    notes::delete_note(Path::new(&entry.path), &rel_path)?;
    entry.pinned_paths.retain(|p| p != &rel_path);
    config::save_config(&dir, &cfg)?;
    Ok(())
}

#[tauri::command]
fn get_backlinks(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
) -> Result<Vec<BacklinkItem>, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    let repo = PathBuf::from(&entry.path);
    let meta = config::read_grimoire_meta(&repo);
    let assets_dir = meta.assets_dir.unwrap_or_else(|| "assets".to_string());
    notes::get_backlinks(&repo, &rel_path, &assets_dir)
}

#[tauri::command]
fn search_notes(
    app: AppHandle,
    grimoire_id: String,
    query: String,
) -> Result<Vec<SearchResult>, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    let repo = PathBuf::from(&entry.path);
    let meta = config::read_grimoire_meta(&repo);
    let assets_dir = meta.assets_dir.unwrap_or_else(|| "assets".to_string());
    notes::search_notes(&repo, &query, &assets_dir)
}

#[tauri::command]
fn save_pasted_image(
    app: AppHandle,
    grimoire_id: String,
    filename_hint: String,
    base64_data: String,
) -> Result<String, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    let repo = PathBuf::from(&entry.path);
    let meta = config::read_grimoire_meta(&repo);
    let assets_dir = meta.assets_dir.unwrap_or_else(|| "assets".to_string());
    notes::save_pasted_image(&repo, &assets_dir, &filename_hint, &base64_data)
}

#[tauri::command]
fn append_quick_capture(
    app: AppHandle,
    grimoire_id: String,
    content: String,
    tags: Vec<String>,
    mode_override: Option<String>,
) -> Result<String, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    let repo = PathBuf::from(&entry.path);
    let meta = config::read_grimoire_meta(&repo);
    let mode = mode_override
        .or(meta.capture_mode)
        .unwrap_or_else(|| "daily".to_string());
    let journal_dir = meta.journal_dir.unwrap_or_else(|| "journal".to_string());
    let inbox_file = meta.inbox_file.unwrap_or_else(|| "inbox.md".to_string());
    notes::append_quick_capture(&repo, &content, &tags, &mode, &journal_dir, &inbox_file)
}

#[tauri::command]
fn get_git_status(app: AppHandle, grimoire_id: String) -> Result<GitStatusInfo, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    git::get_git_status(Path::new(&entry.path))
}

#[tauri::command]
fn commit_and_sync(
    app: AppHandle,
    grimoire_id: String,
    message: Option<String>,
    push: bool,
) -> Result<SyncResult, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    git::commit_and_sync(Path::new(&entry.path), message, push)
}

#[tauri::command]
fn resolve_git_conflicts(
    app: AppHandle,
    grimoire_id: String,
    resolutions: Vec<ConflictResolution>,
) -> Result<SyncResult, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    git::resolve_git_conflicts(Path::new(&entry.path), resolutions)
}

#[tauri::command]
fn get_file_history(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
) -> Result<Vec<GitCommitItem>, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    git::get_file_history(Path::new(&entry.path), &rel_path)
}

#[tauri::command]
fn get_file_at_commit(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
    commit_hash: String,
) -> Result<String, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    git::get_file_at_commit(Path::new(&entry.path), &rel_path, &commit_hash)
}

#[tauri::command]
fn restore_file_version(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
    commit_hash: String,
) -> Result<String, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    git::restore_file_version(Path::new(&entry.path), &rel_path, &commit_hash)
}

#[tauri::command]
fn list_dump_entries(app: AppHandle) -> Result<Vec<DumpEntry>, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::ensure_default_dump_vault(&dir)?;
    let dump_id = cfg
        .dump_grimoire_id
        .as_deref()
        .ok_or_else(|| "Sas de décharge non configuré".to_string())?;
    let entry = find_grimoire_entry(&cfg, dump_id)?;
    dump::list_dump_entries(Path::new(&entry.path))
}

#[tauri::command]
fn add_dump_entry(
    app: AppHandle,
    content: String,
    category: Option<String>,
) -> Result<DumpEntry, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::ensure_default_dump_vault(&dir)?;
    let dump_id = cfg
        .dump_grimoire_id
        .as_deref()
        .ok_or_else(|| "Sas de décharge non configuré".to_string())?;
    let entry = find_grimoire_entry(&cfg, dump_id)?;
    dump::add_dump_entry(Path::new(&entry.path), &content, category)
}

#[tauri::command]
fn update_dump_entry_status(
    app: AppHandle,
    file_path: String,
    status: String,
) -> Result<DumpEntry, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::ensure_default_dump_vault(&dir)?;
    let dump_id = cfg
        .dump_grimoire_id
        .as_deref()
        .ok_or_else(|| "Sas de décharge non configuré".to_string())?;
    let entry = find_grimoire_entry(&cfg, dump_id)?;
    dump::update_dump_entry_status(Path::new(&entry.path), &file_path, &status, None)
}

#[tauri::command]
fn update_dump_entry_content(
    app: AppHandle,
    file_path: String,
    content: String,
    category: Option<Option<String>>,
) -> Result<DumpEntry, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::ensure_default_dump_vault(&dir)?;
    let dump_id = cfg
        .dump_grimoire_id
        .as_deref()
        .ok_or_else(|| "Sas de décharge non configuré".to_string())?;
    let entry = find_grimoire_entry(&cfg, dump_id)?;
    dump::update_dump_entry_content(Path::new(&entry.path), &file_path, &content, category)
}

#[tauri::command]
fn move_dump_entry_to_grimoire(
    app: AppHandle,
    entry_file_path: String,
    target_grimoire_id: String,
    mode: String,
    target_rel_path: Option<String>,
    new_note_title: Option<String>,
) -> Result<(DumpEntry, String), String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::ensure_default_dump_vault(&dir)?;
    let dump_id = cfg
        .dump_grimoire_id
        .as_deref()
        .ok_or_else(|| "Sas de décharge non configuré".to_string())?;
    let dump_entry = find_grimoire_entry(&cfg, dump_id)?;
    let target_entry = find_grimoire_entry(&cfg, &target_grimoire_id)?;
    let target_card = config::build_grimoire_card(target_entry, Some(dump_id));

    dump::move_dump_entry_to_grimoire(
        Path::new(&dump_entry.path),
        &entry_file_path,
        Path::new(&target_entry.path),
        &target_card.slug,
        &mode,
        target_rel_path,
        new_note_title,
    )
}

#[tauri::command]
fn list_tasks(app: AppHandle, grimoire_id: String) -> Result<Vec<TodoItem>, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    let repo = PathBuf::from(&entry.path);
    let meta = config::read_grimoire_meta(&repo);
    let assets_dir = meta.assets_dir.unwrap_or_else(|| "assets".to_string());
    tasks::list_tasks(&repo, &assets_dir)
}

#[tauri::command]
fn add_task(
    app: AppHandle,
    grimoire_id: String,
    rel_path: Option<String>,
    text: String,
    due_date: Option<String>,
    tags: Vec<String>,
) -> Result<TodoItem, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    tasks::add_task(Path::new(&entry.path), rel_path, &text, due_date, &tags)
}

#[tauri::command]
fn toggle_task(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
    line_number: usize,
) -> Result<TodoItem, String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    tasks::toggle_task(Path::new(&entry.path), &rel_path, line_number)
}

#[tauri::command]
fn delete_task(
    app: AppHandle,
    grimoire_id: String,
    rel_path: String,
    line_number: usize,
) -> Result<(), String> {
    let dir = app_config_dir(&app)?;
    let cfg = config::load_config(&dir)?;
    let entry = find_grimoire_entry(&cfg, &grimoire_id)?;
    tasks::delete_task(Path::new(&entry.path), &rel_path, line_number)
}

use std::path::Path;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(WatcherState::default())
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            let _ = config::ensure_default_dump_vault(&dir);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_state,
            update_app_preferences,
            add_existing_grimoire,
            create_new_grimoire,
            clone_grimoire,
            remove_grimoire,
            update_grimoire_settings,
            toggle_pinned_note,
            set_dump_vault_grimoire,
            watch_grimoire,
            list_file_tree,
            index_grimoire,
            read_note,
            write_note,
            create_note,
            create_folder,
            rename_note,
            delete_note,
            get_backlinks,
            search_notes,
            save_pasted_image,
            append_quick_capture,
            get_git_status,
            commit_and_sync,
            resolve_git_conflicts,
            get_file_history,
            get_file_at_commit,
            restore_file_version,
            list_dump_entries,
            add_dump_entry,
            update_dump_entry_status,
            update_dump_entry_content,
            move_dump_entry_to_grimoire,
            list_tasks,
            add_task,
            toggle_task,
            delete_task,
        ])
        .run(tauri::generate_context!())
        .expect("error while running NoteNook");
}
