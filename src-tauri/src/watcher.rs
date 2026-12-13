use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use notify::{Config, Event, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter};

pub struct WatcherState {
    inner: Mutex<Option<ActiveWatcher>>,
}

struct ActiveWatcher {
    _watcher: RecommendedWatcher,
    root: PathBuf,
}

impl Default for WatcherState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(None),
        }
    }
}

pub fn start_watching(
    state: &WatcherState,
    app: AppHandle,
    repo_path: PathBuf,
) -> Result<(), String> {
    let mut guard = state.inner.lock().map_err(|e| e.to_string())?;
    if let Some(ref current) = *guard {
        if current.root == repo_path {
            return Ok(());
        }
    }
    *guard = None;

    if !repo_path.exists() {
        return Ok(());
    }

    let root_for_thread = repo_path.clone();
    let pending_paths: Arc<Mutex<HashSet<String>>> = Arc::new(Mutex::new(HashSet::new()));
    let last_event: Arc<Mutex<Option<Instant>>> = Arc::new(Mutex::new(None));

    let pending_clone = Arc::clone(&pending_paths);
    let last_clone = Arc::clone(&last_event);
    let root_clone = root_for_thread.clone();

    let mut watcher = RecommendedWatcher::new(
        move |res: Result<Event, notify::Error>| {
            if let Ok(ev) = res {
                let mut added = false;
                if let Ok(mut set) = pending_clone.lock() {
                    for p in &ev.paths {
                        if is_git_internal(&root_clone, p) {
                            continue;
                        }
                        if let Ok(rel) = p.strip_prefix(&root_clone) {
                            let s = rel.to_string_lossy().replace('\\', "/");
                            if !s.is_empty() {
                                set.insert(s);
                                added = true;
                            }
                        }
                    }
                }
                if added {
                    if let Ok(mut t) = last_clone.lock() {
                        *t = Some(Instant::now());
                    }
                }
            }
        },
        Config::default(),
    )
    .map_err(|e| format!("Impossible d'initialiser le file watcher : {e}"))?;

    watcher
        .watch(&repo_path, RecursiveMode::Recursive)
        .map_err(|e| format!("Erreur watcher : {e}"))?;

    let app_clone = app.clone();
    let stop_root = repo_path.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(250));
        if !stop_root.exists() {
            break;
        }
        let should_emit = {
            if let Ok(mut t) = last_event.lock() {
                if let Some(instant) = *t {
                    if instant.elapsed() >= Duration::from_millis(250) {
                        *t = None;
                        true
                    } else {
                        false
                    }
                } else {
                    false
                }
            } else {
                break;
            }
        };

        if should_emit {
            let paths: Vec<String> = {
                if let Ok(mut set) = pending_paths.lock() {
                    set.drain().collect()
                } else {
                    Vec::new()
                }
            };
            if !paths.is_empty() {
                let _ = app_clone.emit("grimoire:fs-changed", paths);
            }
        }
    });

    *guard = Some(ActiveWatcher {
        _watcher: watcher,
        root: repo_path,
    });

    Ok(())
}

fn is_git_internal(root: &Path, path: &Path) -> bool {
    if let Ok(rel) = path.strip_prefix(root) {
        for comp in rel.components() {
            let s = comp.as_os_str().to_string_lossy();
            if s == ".git" || s.ends_with(".tmp") {
                return true;
            }
        }
    }
    false
}
