use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use chrono::Local;
use regex::Regex;

use crate::models::{
    ConflictChoice, ConflictResolution, GitCommitItem, GitConflictFile, GitStatusFile,
    GitStatusInfo, SyncResult,
};

#[derive(Debug, Clone, Default)]
pub struct RepoSummary {
    pub is_git_repo: bool,
    pub branch: Option<String>,
    pub last_commit_message: Option<String>,
    pub last_commit_timestamp: Option<i64>,
    pub dirty_count: usize,
    pub ahead: usize,
    pub behind: usize,
    pub has_remote: bool,
    pub remote_url: Option<String>,
}

fn git_cmd(repo_path: &Path) -> Command {
    let mut cmd = Command::new("git");
    cmd.args(["-c", "protocol.ext.allow=never"])
        .current_dir(repo_path)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "never");
    cmd
}

fn git_raw_cmd() -> Command {
    let mut cmd = Command::new("git");
    cmd.args(["-c", "protocol.ext.allow=never"])
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "never");
    cmd
}

pub fn validate_git_remote_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    if trimmed.is_empty()
        || trimmed.starts_with('-')
        || trimmed.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return Err("URL ou chemin Git invalide".to_string());
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("ext::") || lower.starts_with("fd::") {
        return Err("Protocole Git interdit".to_string());
    }
    let is_scheme = lower.starts_with("https://")
        || lower.starts_with("http://")
        || lower.starts_with("ssh://");
    let is_scp = trimmed.contains('@') && trimmed.contains(':') && !trimmed.contains("://");
    let is_local_dir = Path::new(trimmed).is_absolute() && Path::new(trimmed).is_dir();
    if !is_scheme && !is_scp && !is_local_dir {
        return Err("URL de dépôt Git non autorisée".to_string());
    }
    Ok(())
}

pub fn parse_remote_slug(url: &str) -> Option<String> {
    let trimmed = url.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return None;
    }

    // Match ssh://git@host[:port]/owner/repo(.git) or https://host/owner/repo(.git)
    if trimmed.contains("://") {
        let after_scheme = trimmed.split("://").nth(1)?;
        let path_part = after_scheme.splitn(2, '/').nth(1)?;
        let cleaned = path_part.trim_end_matches(".git").trim_matches('/');
        let segments: Vec<&str> = cleaned.split('/').filter(|s| !s.is_empty()).collect();
        if segments.len() >= 2 {
            return Some(format!(
                "{}/{}",
                segments[segments.len() - 2],
                segments[segments.len() - 1]
            ));
        }
        return segments.last().map(|s| s.to_string());
    }

    // Match SCP-like git@host:owner/repo.git
    if let Some((_, path_part)) = trimmed.split_once(':') {
        let cleaned = path_part.trim_end_matches(".git").trim_matches('/');
        let segments: Vec<&str> = cleaned.split('/').filter(|s| !s.is_empty()).collect();
        if segments.len() >= 2 {
            return Some(format!(
                "{}/{}",
                segments[segments.len() - 2],
                segments[segments.len() - 1]
            ));
        }
        return segments.last().map(|s| s.to_string());
    }

    None
}

pub fn init_grimoire_repo(repo_path: &Path, remote_url: Option<&str>) -> Result<(), String> {
    fs::create_dir_all(repo_path)
        .map_err(|e| format!("Impossible de créer le dossier du dépôt : {e}"))?;

    if !repo_path.join(".git").exists() {
        let out = git_cmd(repo_path)
            .args(["init", "-b", "main"])
            .output()
            .or_else(|_| git_cmd(repo_path).arg("init").output())
            .map_err(|e| format!("Impossible de lancer git init : {e}"))?;
        if !out.status.success() {
            let fallback = git_cmd(repo_path)
                .arg("init")
                .output()
                .map_err(|e| format!("Erreur git init : {e}"))?;
            if !fallback.status.success() {
                return Err(String::from_utf8_lossy(&fallback.stderr).to_string());
            }
        }
    }

    // Ensure a local git identity fallback only if neither global nor local user.name is configured
    ensure_git_identity(repo_path);

    let gitignore_path = repo_path.join(".gitignore");
    if !gitignore_path.exists() {
        let _ = fs::write(&gitignore_path, ".DS_Store\n*.tmp\n");
    }

    if let Some(url) = remote_url {
        let trimmed = url.trim();
        if !trimmed.is_empty() {
            set_remote_origin(repo_path, trimmed)?;
        }
    }

    // Create an initial commit if the repo has no commits yet
    let has_head = git_cmd(repo_path)
        .args(["rev-parse", "--verify", "HEAD"])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);

    if !has_head {
        let readme = repo_path.join("README.md");
        if !readme.exists() {
            let folder_name = repo_path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("Grimoire");
            let _ = fs::write(
                &readme,
                format!("# {folder_name}\n\nGrimoire créé avec NoteNook.\n"),
            );
        }
        let _ = git_cmd(repo_path).args(["add", "-A"]).output();
        let _ = git_cmd(repo_path)
            .args(["commit", "-m", "docs: initialize grimoire"])
            .output();
    }

    Ok(())
}

pub fn clone_grimoire_repo(url: &str, dest_path: &Path) -> Result<(), String> {
    let trimmed = url.trim();
    validate_git_remote_url(trimmed)?;
    if let Some(parent) = dest_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Impossible de créer le dossier parent : {e}"))?;
    }
    let out = git_raw_cmd()
        .arg("clone")
        .arg("--")
        .arg(trimmed)
        .arg(dest_path)
        .output()
        .map_err(|e| format!("Impossible d'exécuter git clone : {e}"))?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if stderr.is_empty() {
            "Échec du clonage Git".to_string()
        } else {
            stderr
        });
    }
    Ok(())
}

pub fn set_remote_origin(repo_path: &Path, url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    validate_git_remote_url(trimmed)?;
    let exists = git_cmd(repo_path)
        .args(["remote", "get-url", "origin"])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);

    let out = if exists {
        git_cmd(repo_path)
            .args(["remote", "set-url", "origin", "--", trimmed])
            .output()
    } else {
        git_cmd(repo_path)
            .args(["remote", "add", "origin", "--", trimmed])
            .output()
    }
    .map_err(|e| format!("Erreur git remote : {e}"))?;

    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(())
}

fn ensure_git_identity(repo_path: &Path) {
    let has_name = git_cmd(repo_path)
        .args(["config", "user.name"])
        .output()
        .map(|o| o.status.success() && !String::from_utf8_lossy(&o.stdout).trim().is_empty())
        .unwrap_or(false);
    if !has_name {
        let _ = git_cmd(repo_path)
            .args(["config", "user.name", "NoteNook"])
            .output();
    }
    let has_email = git_cmd(repo_path)
        .args(["config", "user.email"])
        .output()
        .map(|o| o.status.success() && !String::from_utf8_lossy(&o.stdout).trim().is_empty())
        .unwrap_or(false);
    if !has_email {
        let _ = git_cmd(repo_path)
            .args(["config", "user.email", "notenook@local"])
            .output();
    }
}

fn current_branch(repo_path: &Path) -> Option<String> {
    let out = git_cmd(repo_path)
        .args(["symbolic-ref", "--short", "HEAD"])
        .output()
        .ok()?;
    if out.status.success() {
        let b = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if !b.is_empty() {
            return Some(b);
        }
    }
    let out = git_cmd(repo_path)
        .args(["rev-parse", "--abbrev-ref", "HEAD"])
        .output()
        .ok()?;
    if out.status.success() {
        let b = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if !b.is_empty() && b != "HEAD" {
            return Some(b);
        }
    }
    None
}

fn remote_origin_url(repo_path: &Path) -> Option<String> {
    let out = git_cmd(repo_path)
        .args(["remote", "get-url", "origin"])
        .output()
        .ok()?;
    if out.status.success() {
        let url = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if !url.is_empty() {
            return Some(url);
        }
    }
    None
}

fn ahead_behind(repo_path: &Path) -> (usize, usize) {
    let out = git_cmd(repo_path)
        .args(["rev-list", "--left-right", "--count", "HEAD...@{upstream}"])
        .output();
    if let Ok(o) = out {
        if o.status.success() {
            let text = String::from_utf8_lossy(&o.stdout);
            let mut parts = text.split_whitespace();
            let ahead = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
            let behind = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
            return (ahead, behind);
        }
    }
    (0, 0)
}

pub fn get_repo_summary(repo_path: &Path) -> RepoSummary {
    let is_git = git_cmd(repo_path)
        .args(["rev-parse", "--is-inside-work-tree"])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false);

    if !is_git {
        return RepoSummary::default();
    }

    let branch = current_branch(repo_path);
    let remote_url = remote_origin_url(repo_path);
    let has_remote = remote_url.is_some();

    let (last_commit_message, last_commit_timestamp) = git_cmd(repo_path)
        .args(["log", "-1", "--format=%s%x1f%at"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| {
            let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
            let (msg, ts) = s.split_once('\x1f')?;
            Some((Some(msg.to_string()), ts.trim().parse::<i64>().ok()))
        })
        .unwrap_or((None, None));

    let dirty_count = git_cmd(repo_path)
        .args(["status", "--porcelain"])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .lines()
                .filter(|l| !l.trim().is_empty())
                .count()
        })
        .unwrap_or(0);

    let (ahead, behind) = ahead_behind(repo_path);

    RepoSummary {
        is_git_repo: true,
        branch,
        last_commit_message,
        last_commit_timestamp,
        dirty_count,
        ahead,
        behind,
        has_remote,
        remote_url,
    }
}

pub fn get_git_status(repo_path: &Path) -> Result<GitStatusInfo, String> {
    let branch = current_branch(repo_path).unwrap_or_else(|| "main".to_string());
    let remote_url = remote_origin_url(repo_path);
    let has_remote = remote_url.is_some();
    let (ahead, behind) = ahead_behind(repo_path);

    let out = git_cmd(repo_path)
        .args(["status", "--porcelain", "-uall"])
        .output()
        .map_err(|e| format!("Erreur git status : {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }

    let mut files = Vec::new();
    for line in String::from_utf8_lossy(&out.stdout).lines() {
        if line.len() < 4 {
            continue;
        }
        let code = line[..2].trim().to_string();
        let raw_path = line[3..].trim();
        let clean_path = raw_path
            .trim_matches('"')
            .split(" -> ")
            .last()
            .unwrap_or(raw_path)
            .to_string();
        let status = match code.as_str() {
            "??" => "untracked",
            "D" | "AD" | "MD" => "deleted",
            "A" => "added",
            "R" => "renamed",
            _ => "modified",
        }
        .to_string();
        files.push(GitStatusFile {
            path: clean_path,
            status,
        });
    }

    let suggested_message = suggest_commit_message(&files);

    Ok(GitStatusInfo {
        branch,
        has_remote,
        remote_url,
        ahead,
        behind,
        files,
        suggested_message,
    })
}

fn suggest_commit_message(files: &[GitStatusFile]) -> String {
    let md_files: Vec<&GitStatusFile> = files
        .iter()
        .filter(|f| f.path.ends_with(".md"))
        .collect();
    if md_files.len() == 1 {
        let stem = Path::new(&md_files[0].path)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("note");
        return format!("docs: update {stem}");
    }
    if files.iter().any(|f| f.path.starts_with("thoughts/")) {
        return "docs: capture midnight thoughts".to_string();
    }
    if !files.is_empty() {
        return format!("docs: organize {} notes", files.len());
    }
    "docs: organize midnight ideas".to_string()
}

fn abort_rebase_safely(repo_path: &Path) {
    let _ = git_cmd(repo_path).args(["rebase", "--abort"]).output();
}

fn read_stage_content(repo_path: &Path, stage: u8, rel_path: &str) -> String {
    let spec = format!(":{stage}:{rel_path}");
    git_cmd(repo_path)
        .args(["show", &spec])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).to_string())
        .unwrap_or_default()
}

fn remote_branch_exists(repo_path: &Path, branch: &str) -> bool {
    let remote_ref = format!("refs/remotes/origin/{branch}");
    git_cmd(repo_path)
        .args(["show-ref", "--verify", "--quiet", &remote_ref])
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

pub fn commit_and_sync(
    repo_path: &Path,
    message: Option<String>,
    push: bool,
) -> Result<SyncResult, String> {
    if !repo_path.join(".git").exists() {
        return Err("Ce dossier n'est pas un dépôt Git".to_string());
    }

    ensure_git_identity(repo_path);
    let status_info = get_git_status(repo_path)?;
    let mut committed = false;

    if !status_info.files.is_empty() {
        let add_out = git_cmd(repo_path)
            .args(["add", "-A"])
            .output()
            .map_err(|e| format!("Erreur git add : {e}"))?;
        if !add_out.status.success() {
            return Err(String::from_utf8_lossy(&add_out.stderr).trim().to_string());
        }

        let commit_msg = message
            .map(|m| m.trim().to_string())
            .filter(|m| !m.is_empty())
            .unwrap_or(status_info.suggested_message);

        let commit_out = git_cmd(repo_path)
            .args(["commit", "-m", &commit_msg])
            .output()
            .map_err(|e| format!("Erreur git commit : {e}"))?;
        if !commit_out.status.success() {
            let err = String::from_utf8_lossy(&commit_out.stderr).trim().to_string();
            let out = String::from_utf8_lossy(&commit_out.stdout).trim().to_string();
            if !out.contains("nothing to commit") {
                return Err(if err.is_empty() { out } else { err });
            }
        } else {
            committed = true;
        }
    }

    if !push {
        return Ok(SyncResult {
            status: "committed".to_string(),
            committed,
            pushed: false,
            conflicts: Vec::new(),
            message: if committed {
                "Snapshot enregistré localement".to_string()
            } else {
                "Aucune modification à enregistrer".to_string()
            },
        });
    }

    if !status_info.has_remote {
        return Ok(SyncResult {
            status: "no_remote".to_string(),
            committed,
            pushed: false,
            conflicts: Vec::new(),
            message: if committed {
                "Snapshot local enregistré (aucun dépôt distant configuré)".to_string()
            } else {
                "Aucun dépôt distant configuré".to_string()
            },
        });
    }

    let branch = current_branch(repo_path).unwrap_or_else(|| "main".to_string());

    let fetch_out = git_cmd(repo_path)
        .args(["fetch", "origin"])
        .output()
        .map_err(|e| format!("Erreur git fetch : {e}"))?;
    if !fetch_out.status.success() {
        return Err(format!(
            "Impossible de joindre le dépôt distant : {}",
            String::from_utf8_lossy(&fetch_out.stderr).trim()
        ));
    }

    if !remote_branch_exists(repo_path, &branch) {
        let push_out = git_cmd(repo_path)
            .args(["push", "-u", "origin", "HEAD"])
            .output()
            .map_err(|e| format!("Erreur git push : {e}"))?;
        if !push_out.status.success() {
            return Err(String::from_utf8_lossy(&push_out.stderr).trim().to_string());
        }
        return Ok(SyncResult {
            status: "synced".to_string(),
            committed,
            pushed: true,
            conflicts: Vec::new(),
            message: "Branche publiée et synchronisée".to_string(),
        });
    }

    let pull_out = git_cmd(repo_path)
        .args(["pull", "--rebase", "--autostash", "origin", &branch])
        .output()
        .map_err(|e| format!("Erreur git pull --rebase : {e}"))?;

    if !pull_out.status.success() {
        let unmerged_out = git_cmd(repo_path)
            .args(["diff", "--name-only", "--diff-filter=U"])
            .output()
            .map_err(|e| format!("Erreur inspection conflits : {e}"))?;

        let conflicted_paths: Vec<String> = String::from_utf8_lossy(&unmerged_out.stdout)
            .lines()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();

        if !conflicted_paths.is_empty() {
            // CRITICAL: During `git rebase`, stage :2 is the upstream/remote commit being rebased onto,
            // and stage :3 is the local commit being replayed.
            let mut conflicts = Vec::with_capacity(conflicted_paths.len());
            for rel_path in conflicted_paths {
                let remote_content = read_stage_content(repo_path, 2, &rel_path);
                let local_content = read_stage_content(repo_path, 3, &rel_path);
                conflicts.push(GitConflictFile {
                    path: rel_path,
                    local_content,
                    remote_content,
                });
            }
            abort_rebase_safely(repo_path);
            return Ok(SyncResult {
                status: "conflicts".to_string(),
                committed,
                pushed: false,
                conflicts,
                message: "Des modifications concurrentes nécessitent votre choix".to_string(),
            });
        }

        abort_rebase_safely(repo_path);
        return Err(format!(
            "Échec de synchronisation : {}",
            String::from_utf8_lossy(&pull_out.stderr).trim()
        ));
    }

    let push_out = git_cmd(repo_path)
        .args(["push", "origin", "HEAD"])
        .output()
        .map_err(|e| format!("Erreur git push : {e}"))?;
    if !push_out.status.success() {
        return Err(String::from_utf8_lossy(&push_out.stderr).trim().to_string());
    }

    Ok(SyncResult {
        status: "synced".to_string(),
        committed,
        pushed: true,
        conflicts: Vec::new(),
        message: "Synchronisé avec le dépôt distant".to_string(),
    })
}

fn uniquify_conflict_path(repo_path: &Path, rel_path: &str, date_str: &str) -> PathBuf {
    let orig = Path::new(rel_path);
    let parent = orig.parent().unwrap_or_else(|| Path::new(""));
    let stem = orig.file_stem().and_then(|s| s.to_str()).unwrap_or("note");
    let ext = orig.extension().and_then(|s| s.to_str()).unwrap_or("md");

    let candidate = repo_path.join(parent).join(format!("{stem} (conflit {date_str}).{ext}"));
    if !candidate.exists() {
        return candidate;
    }

    for idx in 2..=99 {
        let numbered = repo_path
            .join(parent)
            .join(format!("{stem} (conflit {date_str} #{idx}).{ext}"));
        if !numbered.exists() {
            return numbered;
        }
    }
    repo_path
        .join(parent)
        .join(format!("{stem} (conflit {date_str}-copie).{ext}"))
}

pub fn resolve_git_conflicts(
    repo_path: &Path,
    resolutions: Vec<ConflictResolution>,
) -> Result<SyncResult, String> {
    ensure_git_identity(repo_path);
    let branch = current_branch(repo_path).unwrap_or_else(|| "main".to_string());

    let fetch_out = git_cmd(repo_path)
        .args(["fetch", "origin"])
        .output()
        .map_err(|e| format!("Erreur git fetch : {e}"))?;
    if !fetch_out.status.success() {
        return Err(String::from_utf8_lossy(&fetch_out.stderr).trim().to_string());
    }

    let remote_ref = format!("origin/{branch}");
    let merge_out = git_cmd(repo_path)
        .args(["merge", "--no-commit", "--no-ff", "-X", "theirs", &remote_ref])
        .output()
        .map_err(|e| format!("Erreur git merge : {e}"))?;

    if !merge_out.status.success() {
        // Resolve any remaining structural index conflicts in favor of theirs before writing exact user choices
        let _ = git_cmd(repo_path).args(["checkout", "--theirs", "."]).output();
    }

    let today = Local::now().format("%Y-%m-%d").to_string();
    for res in &resolutions {
        let abs = crate::notes::resolve_safe_path(repo_path, &res.path)?;
        if let Some(parent) = abs.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("Erreur dossier conflit : {e}"))?;
        }
        match res.choice {
            ConflictChoice::KeepLocal => {
                fs::write(&abs, &res.local_content)
                    .map_err(|e| format!("Erreur écriture version locale : {e}"))?;
            }
            ConflictChoice::KeepRemote => {
                fs::write(&abs, &res.remote_content)
                    .map_err(|e| format!("Erreur écriture version distante : {e}"))?;
            }
            ConflictChoice::KeepBoth => {
                fs::write(&abs, &res.remote_content)
                    .map_err(|e| format!("Erreur écriture version distante : {e}"))?;
                let copy_path = uniquify_conflict_path(repo_path, &res.path, &today);
                if let Some(parent) = copy_path.parent() {
                    fs::create_dir_all(parent)
                        .map_err(|e| format!("Erreur dossier copie conflit : {e}"))?;
                }
                fs::write(&copy_path, &res.local_content)
                    .map_err(|e| format!("Erreur écriture copie locale : {e}"))?;
            }
        }
    }

    let add_out = git_cmd(repo_path)
        .args(["add", "-A"])
        .output()
        .map_err(|e| format!("Erreur git add : {e}"))?;
    if !add_out.status.success() {
        return Err(String::from_utf8_lossy(&add_out.stderr).trim().to_string());
    }

    let commit_out = git_cmd(repo_path)
        .args(["commit", "-m", "docs: resolve sync conflicts"])
        .output()
        .map_err(|e| format!("Erreur git commit : {e}"))?;
    if !commit_out.status.success() {
        let out = String::from_utf8_lossy(&commit_out.stdout).to_string();
        let err = String::from_utf8_lossy(&commit_out.stderr).to_string();
        if !out.contains("nothing to commit") && !err.contains("nothing to commit") {
            return Err(if err.trim().is_empty() { out } else { err });
        }
    }

    let push_out = git_cmd(repo_path)
        .args(["push", "origin", "HEAD"])
        .output()
        .map_err(|e| format!("Erreur git push : {e}"))?;
    if !push_out.status.success() {
        return Err(String::from_utf8_lossy(&push_out.stderr).trim().to_string());
    }

    Ok(SyncResult {
        status: "synced".to_string(),
        committed: true,
        pushed: true,
        conflicts: Vec::new(),
        message: "Conflits résolus et synchronisés".to_string(),
    })
}

pub fn get_file_history(repo_path: &Path, rel_path: &str) -> Result<Vec<GitCommitItem>, String> {
    let _ = crate::notes::resolve_safe_path(repo_path, rel_path)?;
    let out = git_cmd(repo_path)
        .args([
            "log",
            "-n",
            "40",
            "--format=%H%x1f%s%x1f%at%x1f%an",
            "--",
            rel_path,
        ])
        .output()
        .map_err(|e| format!("Erreur git log : {e}"))?;
    if !out.status.success() {
        return Ok(Vec::new());
    }

    let mut items = Vec::new();
    for line in String::from_utf8_lossy(&out.stdout).lines() {
        let parts: Vec<&str> = line.split('\x1f').collect();
        if parts.len() >= 4 {
            items.push(GitCommitItem {
                hash: parts[0].to_string(),
                message: parts[1].to_string(),
                timestamp: parts[2].trim().parse::<i64>().unwrap_or(0),
                author: parts[3].to_string(),
            });
        }
    }
    Ok(items)
}

pub fn get_file_at_commit(
    repo_path: &Path,
    rel_path: &str,
    commit_hash: &str,
) -> Result<String, String> {
    let _ = crate::notes::resolve_safe_path(repo_path, rel_path)?;
    let hash_re = Regex::new(r"^[0-9a-fA-F]{4,40}$").unwrap();
    if !hash_re.is_match(commit_hash.trim()) {
        return Err("Hash de commit invalide".to_string());
    }
    let spec = format!("{}:{rel_path}", commit_hash.trim());
    let out = git_cmd(repo_path)
        .args(["show", &spec])
        .output()
        .map_err(|e| format!("Erreur git show : {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

pub fn restore_file_version(
    repo_path: &Path,
    rel_path: &str,
    commit_hash: &str,
) -> Result<String, String> {
    let content = get_file_at_commit(repo_path, rel_path, commit_hash)?;
    crate::notes::write_note(repo_path, rel_path, &content)?;
    Ok(content)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn run_git(dir: &Path, args: &[&str]) {
        let out = Command::new("git")
            .current_dir(dir)
            .env("GIT_TERMINAL_PROMPT", "0")
            .args(args)
            .output()
            .expect("git command failed");
        assert!(
            out.status.success(),
            "git {:?} failed: {}",
            args,
            String::from_utf8_lossy(&out.stderr)
        );
    }

    #[test]
    fn test_parse_remote_slug() {
        assert_eq!(
            parse_remote_slug("git@github.com:luna/gitnook-notes.git"),
            Some("luna/gitnook-notes".to_string())
        );
        assert_eq!(
            parse_remote_slug("https://github.com/luna/gitnook-notes.git"),
            Some("luna/gitnook-notes".to_string())
        );
        assert_eq!(
            parse_remote_slug("ssh://git@gitnook.dev:2222/luna/gitnook-notes"),
            Some("luna/gitnook-notes".to_string())
        );
        assert_eq!(parse_remote_slug(""), None);
    }

    #[test]
    fn test_end_to_end_sync_history_and_conflict_resolution() {
        let tmp = TempDir::new().unwrap();
        let bare = tmp.path().join("remote.git");
        fs::create_dir_all(&bare).unwrap();
        run_git(&bare, &["init", "--bare", "-b", "main"]);

        let clone_a = tmp.path().join("clone_a");
        let clone_b = tmp.path().join("clone_b");
        let bare_url = bare.to_string_lossy().to_string();

        // Initialize clone A and push initial commit
        init_grimoire_repo(&clone_a, Some(&bare_url)).unwrap();
        fs::write(clone_a.join("midnight.md"), "# Midnight\n\nInitial line\n").unwrap();
        let sync1 = commit_and_sync(&clone_a, Some("docs: initial note".to_string()), true).unwrap();
        assert_eq!(sync1.status, "synced");

        // Clone B from bare
        clone_grimoire_repo(&bare_url, &clone_b).unwrap();
        ensure_git_identity(&clone_b);

        // Verify file history on clone A
        let hist = get_file_history(&clone_a, "midnight.md").unwrap();
        assert_eq!(hist.len(), 1);
        assert_eq!(hist[0].message, "docs: initial note");

        // Create a real conflict on midnight.md
        fs::write(clone_b.join("midnight.md"), "# Midnight\n\nRemote edit from B\n").unwrap();
        let sync_b = commit_and_sync(&clone_b, Some("docs: edit from B".to_string()), true).unwrap();
        assert_eq!(sync_b.status, "synced");

        fs::write(clone_a.join("midnight.md"), "# Midnight\n\nLocal edit from A\n").unwrap();
        let sync_conflict =
            commit_and_sync(&clone_a, Some("docs: edit from A".to_string()), true).unwrap();

        assert_eq!(sync_conflict.status, "conflicts");
        assert_eq!(sync_conflict.conflicts.len(), 1);
        let c = &sync_conflict.conflicts[0];
        assert_eq!(c.path, "midnight.md");
        // Verify local_content and remote_content are NOT inverted!
        assert!(c.local_content.contains("Local edit from A"), "local was: {}", c.local_content);
        assert!(c.remote_content.contains("Remote edit from B"), "remote was: {}", c.remote_content);
        // Verify rebase was cleanly aborted (no .git/rebase-merge left)
        assert!(!clone_a.join(".git/rebase-merge").exists());

        // Resolve with KeepBoth
        let resolved = resolve_git_conflicts(
            &clone_a,
            vec![ConflictResolution {
                path: c.path.clone(),
                choice: ConflictChoice::KeepBoth,
                local_content: c.local_content.clone(),
                remote_content: c.remote_content.clone(),
            }],
        )
        .unwrap();
        assert_eq!(resolved.status, "synced");

        let main_content = fs::read_to_string(clone_a.join("midnight.md")).unwrap();
        assert!(main_content.contains("Remote edit from B"));

        let today = Local::now().format("%Y-%m-%d").to_string();
        let copy_path = clone_a.join(format!("midnight (conflit {today}).md"));
        assert!(copy_path.exists());
        let copy_content = fs::read_to_string(copy_path).unwrap();
        assert!(copy_content.contains("Local edit from A"));
    }

    #[test]
    fn test_rejects_unsafe_remote_urls() {
        assert!(validate_git_remote_url("--upload-pack=evil").is_err());
        assert!(validate_git_remote_url("ext::sh -c id").is_err());
        assert!(validate_git_remote_url("fd::3").is_err());
        assert!(validate_git_remote_url("https://github.com/JessicaMalle/notenook.git").is_ok());
        assert!(validate_git_remote_url("git@github.com:JessicaMalle/notenook.git").is_ok());
    }
}
