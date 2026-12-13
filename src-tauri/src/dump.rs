use std::fs;
use std::path::Path;

use chrono::Local;
use uuid::Uuid;

use crate::models::DumpEntry;
use crate::notes::{extract_frontmatter_and_body, resolve_safe_path, write_note};

const THOUGHTS_DIR: &str = "thoughts";

fn serialize_dump_file(
    id: &str,
    created_at: &str,
    category: Option<&str>,
    status: &str,
    moved_to: Option<&str>,
    content: &str,
) -> String {
    let mut lines = vec![
        "---".to_string(),
        format!("id: {id}"),
        format!("createdAt: {created_at}"),
        format!("status: {status}"),
    ];
    if let Some(cat) = category.filter(|c| !c.trim().is_empty()) {
        lines.push(format!("category: {}", cat.trim()));
    }
    if let Some(dest) = moved_to.filter(|d| !d.trim().is_empty()) {
        lines.push(format!("movedTo: {}", dest.trim()));
    }
    lines.push("---".to_string());
    format!("{}\n\n{}\n", lines.join("\n"), content.trim_end())
}

fn parse_dump_file(rel_path: &str, raw: &str) -> Option<DumpEntry> {
    let (fm, body) = extract_frontmatter_and_body(raw);
    let mut id = Path::new(rel_path)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("thought")
        .to_string();
    let mut created_at = Local::now().to_rfc3339();
    let mut status = "open".to_string();
    let mut category = None;
    let mut moved_to = None;

    if let Some(yaml) = fm {
        for line in yaml.lines() {
            if let Some((k, v)) = line.split_once(':') {
                let key = k.trim();
                let val = v.trim().trim_matches('"').trim_matches('\'').to_string();
                match key {
                    "id" if !val.is_empty() => id = val,
                    "createdAt" if !val.is_empty() => created_at = val,
                    "status" if !val.is_empty() => status = val,
                    "category" if !val.is_empty() => category = Some(val),
                    "movedTo" if !val.is_empty() => moved_to = Some(val),
                    _ => {}
                }
            }
        }
    }

    Some(DumpEntry {
        id,
        file_path: rel_path.to_string(),
        content: body.trim().to_string(),
        created_at,
        category,
        status,
        moved_to,
    })
}

pub fn list_dump_entries(dump_path: &Path) -> Result<Vec<DumpEntry>, String> {
    let dir = dump_path.join(THOUGHTS_DIR);
    if !dir.exists() {
        return Ok(Vec::new());
    }

    let mut entries = Vec::new();
    let read = fs::read_dir(&dir).map_err(|e| format!("Erreur lecture sas de décharge : {e}"))?;
    for item in read.flatten() {
        let path = item.path();
        if !path.is_file()
            || path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| !e.eq_ignore_ascii_case("md"))
                .unwrap_or(true)
        {
            continue;
        }
        let rel = path
            .strip_prefix(dump_path)
            .unwrap_or(&path)
            .to_string_lossy()
            .replace('\\', "/");
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Some(entry) = parse_dump_file(&rel, &raw) {
                entries.push(entry);
            }
        }
    }

    entries.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(entries)
}

pub fn add_dump_entry(
    dump_path: &Path,
    content: &str,
    category: Option<String>,
) -> Result<DumpEntry, String> {
    let trimmed = content.trim();
    if trimmed.is_empty() {
        return Err("La pensée est vide".to_string());
    }

    let now = Local::now();
    let id = Uuid::new_v4().to_string();
    let short_hex = &id[..4];
    let filename = format!("{}-{short_hex}.md", now.format("%Y-%m-%d-%H%M%S"));
    let rel_path = format!("{THOUGHTS_DIR}/{filename}");
    let created_at = now.to_rfc3339();
    let cat_clean = category.and_then(|c| {
        let t = c.trim().to_string();
        if t.is_empty() {
            None
        } else {
            Some(t)
        }
    });

    let serialized = serialize_dump_file(
        &id,
        &created_at,
        cat_clean.as_deref(),
        "open",
        None,
        trimmed,
    );
    write_note(dump_path, &rel_path, &serialized)?;

    Ok(DumpEntry {
        id,
        file_path: rel_path,
        content: trimmed.to_string(),
        created_at,
        category: cat_clean,
        status: "open".to_string(),
        moved_to: None,
    })
}

pub fn update_dump_entry_status(
    dump_path: &Path,
    file_path: &str,
    status: &str,
    moved_to: Option<String>,
) -> Result<DumpEntry, String> {
    let abs = resolve_safe_path(dump_path, file_path)?;
    let raw = fs::read_to_string(&abs)
        .map_err(|e| format!("Pensée introuvable : {e}"))?;
    let mut entry = parse_dump_file(file_path, &raw)
        .ok_or_else(|| "Format de pensée invalide".to_string())?;

    entry.status = status.to_string();
    if moved_to.is_some() {
        entry.moved_to = moved_to;
    }

    let serialized = serialize_dump_file(
        &entry.id,
        &entry.created_at,
        entry.category.as_deref(),
        &entry.status,
        entry.moved_to.as_deref(),
        &entry.content,
    );
    write_note(dump_path, file_path, &serialized)?;
    Ok(entry)
}

pub fn update_dump_entry_content(
    dump_path: &Path,
    file_path: &str,
    content: &str,
    category: Option<Option<String>>,
) -> Result<DumpEntry, String> {
    let trimmed = content.trim();
    if trimmed.is_empty() {
        return Err("La pensée est vide".to_string());
    }
    let abs = resolve_safe_path(dump_path, file_path)?;
    let raw = fs::read_to_string(&abs)
        .map_err(|e| format!("Pensée introuvable : {e}"))?;
    let mut entry = parse_dump_file(file_path, &raw)
        .ok_or_else(|| "Format de pensée invalide".to_string())?;

    entry.content = trimmed.to_string();
    if let Some(cat_opt) = category {
        entry.category = cat_opt.and_then(|c| {
            let t = c.trim().to_string();
            if t.is_empty() {
                None
            } else {
                Some(t)
            }
        });
    }

    let serialized = serialize_dump_file(
        &entry.id,
        &entry.created_at,
        entry.category.as_deref(),
        &entry.status,
        entry.moved_to.as_deref(),
        &entry.content,
    );
    write_note(dump_path, file_path, &serialized)?;
    Ok(entry)
}

fn sanitize_filename(title: &str) -> String {
    let cleaned: String = title
        .trim()
        .chars()
        .map(|c| match c {
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '-',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim_matches('.').trim();
    if trimmed.is_empty() {
        format!("pensée-{}", Local::now().format("%Y%m%d-%H%M"))
    } else {
        trimmed.to_string()
    }
}

pub fn move_dump_entry_to_grimoire(
    dump_path: &Path,
    entry_file_path: &str,
    target_grimoire_path: &Path,
    target_grimoire_slug: &str,
    mode: &str,
    target_rel_path: Option<String>,
    new_note_title: Option<String>,
) -> Result<(DumpEntry, String), String> {
    let abs_entry = resolve_safe_path(dump_path, entry_file_path)?;
    let raw = fs::read_to_string(&abs_entry)
        .map_err(|e| format!("Pensée introuvable : {e}"))?;
    let entry = parse_dump_file(entry_file_path, &raw)
        .ok_or_else(|| "Format de pensée invalide".to_string())?;

    let created_rel = if mode == "add_task" {
        let condensed = entry
            .content
            .lines()
            .map(|l| l.trim())
            .filter(|l| !l.is_empty())
            .collect::<Vec<_>>()
            .join(" — ");
        let tags: Vec<String> = entry.category.iter().cloned().collect();
        let item = crate::tasks::add_task(
            target_grimoire_path,
            target_rel_path,
            &condensed,
            None,
            &tags,
        )?;
        item.path
    } else if mode == "append_note" {
        let rel = target_rel_path
            .ok_or_else(|| "Note cible requise pour l'ajout".to_string())?;
        let abs_target = resolve_safe_path(target_grimoire_path, &rel)?;
        let existing = fs::read_to_string(&abs_target).unwrap_or_default();
        let stamp = Local::now().format("%Y-%m-%d · %H:%M").to_string();
        let sep = if existing.ends_with("\n\n") || existing.is_empty() {
            ""
        } else if existing.ends_with('\n') {
            "\n"
        } else {
            "\n\n"
        };
        let next = format!("{existing}{sep}## Pensée du {stamp}\n\n{}\n", entry.content);
        write_note(target_grimoire_path, &rel, &next)?;
        rel
    } else {
        let title = new_note_title
            .filter(|t| !t.trim().is_empty())
            .unwrap_or_else(|| {
                entry
                    .content
                    .lines()
                    .next()
                    .unwrap_or("Pensée nocturne")
                    .chars()
                    .take(48)
                    .collect()
            });
        let base_name = sanitize_filename(&title);
        let mut candidate = format!("{base_name}.md");
        let mut idx = 2;
        while target_grimoire_path.join(&candidate).exists() {
            candidate = format!("{base_name} ({idx}).md");
            idx += 1;
        }
        let tag_header = entry
            .category
            .as_deref()
            .map(|c| format!("#{c}\n\n"))
            .unwrap_or_default();
        let body = format!("# {title}\n\n{tag_header}{}\n", entry.content);
        write_note(target_grimoire_path, &candidate, &body)?;
        candidate
    };

    let moved_ref = format!("{target_grimoire_slug}/{created_rel}");
    let updated = update_dump_entry_status(dump_path, entry_file_path, "moved", Some(moved_ref))?;
    Ok((updated, created_rel))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn test_dump_lifecycle_and_move() {
        let tmp = TempDir::new().unwrap();
        let dump_dir = tmp.path().join("dump");
        let target_dir = tmp.path().join("work");
        fs::create_dir_all(&dump_dir).unwrap();
        fs::create_dir_all(&target_dir).unwrap();

        let entry = add_dump_entry(&dump_dir, "Refactoriser le module auth demain", Some("boulot".to_string())).unwrap();
        assert_eq!(entry.status, "open");
        assert_eq!(entry.category.as_deref(), Some("boulot"));

        let list = list_dump_entries(&dump_dir).unwrap();
        assert_eq!(list.len(), 1);

        let (moved, target_rel) = move_dump_entry_to_grimoire(
            &dump_dir,
            &entry.file_path,
            &target_dir,
            "luna/work",
            "new_note",
            None,
            Some("Auth Refactor".to_string()),
        )
        .unwrap();
        assert_eq!(moved.status, "moved");
        assert_eq!(target_rel, "Auth Refactor.md");
        assert!(target_dir.join("Auth Refactor.md").exists());

        // Test append_note mode
        let entry2 = add_dump_entry(&dump_dir, "Penser aussi aux tests e2e", None).unwrap();
        let (moved2, _) = move_dump_entry_to_grimoire(
            &dump_dir,
            &entry2.file_path,
            &target_dir,
            "luna/work",
            "append_note",
            Some("Auth Refactor.md".to_string()),
            None,
        )
        .unwrap();
        assert_eq!(moved2.status, "moved");
        let combined = fs::read_to_string(target_dir.join("Auth Refactor.md")).unwrap();
        assert!(combined.contains("Refactoriser le module auth demain"));
        assert!(combined.contains("Penser aussi aux tests e2e"));

        // Test add_task mode
        let entry3 = add_dump_entry(&dump_dir, "Envoyer la facture", Some("boulot".to_string())).unwrap();
        let (moved3, task_rel) = move_dump_entry_to_grimoire(
            &dump_dir,
            &entry3.file_path,
            &target_dir,
            "luna/work",
            "add_task",
            None,
            None,
        )
        .unwrap();
        assert_eq!(moved3.status, "moved");
        assert_eq!(task_rel, "taches.md");
        let tasks_raw = fs::read_to_string(target_dir.join("taches.md")).unwrap();
        assert!(tasks_raw.contains("- [ ] Envoyer la facture #boulot"));

        // Test update_dump_entry_content
        let updated = update_dump_entry_content(
            &dump_dir,
            &entry3.file_path,
            "- [x] Envoyer la facture **urgente**",
            Some(Some("perso".to_string())),
        )
        .unwrap();
        assert_eq!(updated.id, entry3.id);
        assert_eq!(updated.category.as_deref(), Some("perso"));
        assert_eq!(updated.content, "- [x] Envoyer la facture **urgente**");
    }
}
