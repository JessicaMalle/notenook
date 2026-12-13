use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use regex::Regex;

use crate::models::TodoItem;
use crate::notes::{index_grimoire, parse_note_metadata, resolve_safe_path, write_note};

const DEFAULT_TASKS_FILE: &str = "taches.md";

fn task_line_regex() -> Regex {
    Regex::new(r"^(\s*[-*+]\s+\[)([ xX])(\]\s+)(.+)$").unwrap()
}

fn tag_regex() -> Regex {
    Regex::new(r"(?:^|[\s(])#([A-Za-zÀ-ÖØ-öø-ÿ0-9_-]+)").unwrap()
}

fn due_date_regex() -> Regex {
    Regex::new(r"(?:@|📅\s*)(\d{4}-\d{2}-\d{2})\b").unwrap()
}

fn parse_task_line(
    rel_path: &str,
    note_title: &str,
    line_number: usize,
    line: &str,
    task_re: &Regex,
    tag_re: &Regex,
    due_re: &Regex,
) -> Option<TodoItem> {
    let cap = task_re.captures(line)?;
    let mark = cap.get(2)?.as_str();
    let body = cap.get(4)?.as_str().trim().to_string();
    if body.is_empty() {
        return None;
    }

    let completed = mark.eq_ignore_ascii_case("x");
    let mut tags = BTreeSet::new();
    for tcap in tag_re.captures_iter(&body) {
        if let Some(m) = tcap.get(1) {
            tags.insert(m.as_str().to_string());
        }
    }

    let due_date = due_re
        .captures(&body)
        .and_then(|c| c.get(1).map(|m| m.as_str().to_string()));

    Some(TodoItem {
        id: format!("{rel_path}:{line_number}"),
        path: rel_path.to_string(),
        note_title: note_title.to_string(),
        line_number,
        text: body,
        completed,
        tags: tags.into_iter().collect(),
        due_date,
    })
}

pub fn list_tasks(repo_path: &Path, assets_dir: &str) -> Result<Vec<TodoItem>, String> {
    let indexed = index_grimoire(repo_path, assets_dir)?;
    let task_re = task_line_regex();
    let tag_re = tag_regex();
    let due_re = due_date_regex();

    let mut items = Vec::new();
    for note in indexed {
        let abs = repo_path.join(&note.path);
        let Ok(content) = fs::read_to_string(&abs) else {
            continue;
        };

        let mut in_fence = false;
        for (idx, line) in content.lines().enumerate() {
            let trimmed = line.trim();
            if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
                in_fence = !in_fence;
                continue;
            }
            if in_fence {
                continue;
            }

            if let Some(item) = parse_task_line(
                &note.path,
                &note.title,
                idx + 1,
                line,
                &task_re,
                &tag_re,
                &due_re,
            ) {
                items.push(item);
            }
        }
    }

    items.sort_by(|a, b| {
        a.completed
            .cmp(&b.completed)
            .then_with(|| match (&a.due_date, &b.due_date) {
                (Some(da), Some(db)) => da.cmp(db),
                (Some(_), None) => std::cmp::Ordering::Less,
                (None, Some(_)) => std::cmp::Ordering::Greater,
                (None, None) => std::cmp::Ordering::Equal,
            })
            .then_with(|| a.path.cmp(&b.path))
            .then_with(|| a.line_number.cmp(&b.line_number))
    });

    Ok(items)
}

pub fn toggle_task(
    repo_path: &Path,
    rel_path: &str,
    line_number: usize,
) -> Result<TodoItem, String> {
    if line_number == 0 {
        return Err("Numéro de ligne invalide".to_string());
    }
    let abs = resolve_safe_path(repo_path, rel_path)?;
    let content = fs::read_to_string(&abs)
        .map_err(|e| format!("Impossible de lire la note : {e}"))?;

    let had_trailing_newline = content.ends_with('\n');
    let mut lines: Vec<String> = content.lines().map(|l| l.to_string()).collect();
    if line_number > lines.len() {
        return Err("Ligne de tâche introuvable".to_string());
    }

    let target_idx = line_number - 1;
    let task_re = task_line_regex();
    let tag_re = tag_regex();
    let due_re = due_date_regex();

    let cap = task_re
        .captures(&lines[target_idx])
        .ok_or_else(|| "La ligne ciblée n'est pas une tâche Markdown".to_string())?;

    let prefix = cap.get(1).unwrap().as_str();
    let mark = cap.get(2).unwrap().as_str();
    let mid = cap.get(3).unwrap().as_str();
    let rest = cap.get(4).unwrap().as_str();

    let next_mark = if mark.eq_ignore_ascii_case("x") {
        " "
    } else {
        "x"
    };

    let updated_line = format!("{prefix}{next_mark}{mid}{rest}");
    lines[target_idx] = updated_line.clone();

    let mut next_content = lines.join("\n");
    if had_trailing_newline {
        next_content.push('\n');
    }
    write_note(repo_path, rel_path, &next_content)?;

    let (note_title, _, _, _) = parse_note_metadata(rel_path, &next_content);
    parse_task_line(
        rel_path,
        &note_title,
        line_number,
        &updated_line,
        &task_re,
        &tag_re,
        &due_re,
    )
    .ok_or_else(|| "Erreur de lecture de la tâche mise à jour".to_string())
}

pub fn add_task(
    repo_path: &Path,
    rel_path: Option<String>,
    text: &str,
    due_date: Option<String>,
    tags: &[String],
) -> Result<TodoItem, String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err("Le texte de la tâche est vide".to_string());
    }

    let target_rel = rel_path
        .map(|s| s.trim().trim_start_matches('/').to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| DEFAULT_TASKS_FILE.to_string());

    let abs = resolve_safe_path(repo_path, &target_rel)?;
    let existing = if abs.exists() {
        fs::read_to_string(&abs).map_err(|e| format!("Impossible de lire la note : {e}"))?
    } else {
        "# Tâches\n\n".to_string()
    };

    let mut parts = vec![trimmed.to_string()];
    for tag in tags {
        let clean = tag.trim().trim_start_matches('#');
        if !clean.is_empty() && !trimmed.contains(&format!("#{clean}")) {
            parts.push(format!("#{clean}"));
        }
    }
    if let Some(due) = due_date.as_deref().map(|d| d.trim()).filter(|d| !d.is_empty()) {
        if !trimmed.contains(&format!("@{due}")) && !trimmed.contains(due) {
            parts.push(format!("@{due}"));
        }
    }

    let task_line = format!("- [ ] {}", parts.join(" "));
    let sep = if existing.is_empty() || existing.ends_with('\n') {
        ""
    } else {
        "\n"
    };
    let next_content = format!("{existing}{sep}{task_line}\n");
    write_note(repo_path, &target_rel, &next_content)?;

    let line_number = next_content.lines().count();
    let (note_title, _, _, _) = parse_note_metadata(&target_rel, &next_content);
    let task_re = task_line_regex();
    let tag_re = tag_regex();
    let due_re = due_date_regex();

    parse_task_line(
        &target_rel,
        &note_title,
        line_number,
        &task_line,
        &task_re,
        &tag_re,
        &due_re,
    )
    .ok_or_else(|| "Impossible de créer la tâche".to_string())
}

pub fn delete_task(
    repo_path: &Path,
    rel_path: &str,
    line_number: usize,
) -> Result<(), String> {
    if line_number == 0 {
        return Err("Numéro de ligne invalide".to_string());
    }
    let abs = resolve_safe_path(repo_path, rel_path)?;
    let content = fs::read_to_string(&abs)
        .map_err(|e| format!("Impossible de lire la note : {e}"))?;

    let had_trailing_newline = content.ends_with('\n');
    let mut lines: Vec<String> = content.lines().map(|l| l.to_string()).collect();
    if line_number > lines.len() {
        return Err("Ligne de tâche introuvable".to_string());
    }

    let target_idx = line_number - 1;
    let task_re = task_line_regex();
    if !task_re.is_match(&lines[target_idx]) {
        return Err("La ligne ciblée n'est pas une tâche Markdown".to_string());
    }

    lines.remove(target_idx);
    let mut next_content = lines.join("\n");
    if had_trailing_newline && !next_content.is_empty() {
        next_content.push('\n');
    }
    write_note(repo_path, rel_path, &next_content)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_tasks_list_add_toggle_delete() {
        let tmp = TempDir::new().unwrap();
        let repo = tmp.path();

        write_note(
            repo,
            "projet.md",
            "# Mon Projet\n\n  - [ ] Relire la spec #dev @2026-12-20\n- [x] Initialiser repo\n```md\n- [ ] Faux todo dans code\n```\n",
        )
        .unwrap();

        let added = add_task(
            repo,
            None,
            "Acheter du café",
            Some("2026-12-14".to_string()),
            &["perso".to_string()],
        )
        .unwrap();
        assert_eq!(added.path, "taches.md");
        assert!(!added.completed);
        assert_eq!(added.due_date.as_deref(), Some("2026-12-14"));
        assert_eq!(added.tags, vec!["perso".to_string()]);

        let list = list_tasks(repo, "assets").unwrap();
        // Should find 3 real tasks (ignoring the fenced code block)
        assert_eq!(list.len(), 3);
        // Open tasks sorted by due date first
        assert_eq!(list[0].text, "Acheter du café #perso @2026-12-14");
        assert_eq!(list[1].path, "projet.md");
        assert!(list[2].completed);

        // Toggle indented task and preserve indentation
        let toggled = toggle_task(repo, "projet.md", 3).unwrap();
        assert!(toggled.completed);
        let raw_proj = fs::read_to_string(repo.join("projet.md")).unwrap();
        assert!(raw_proj.contains("  - [x] Relire la spec #dev @2026-12-20"));

        // Delete the task from taches.md
        delete_task(repo, "taches.md", added.line_number).unwrap();
        let list_after = list_tasks(repo, "assets").unwrap();
        assert_eq!(list_after.len(), 2);
    }
}
