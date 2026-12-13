# Changelog

All notable changes to **NoteNook** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1] - 2026-12-13

### Security
- Sanitized WYSIWYG Markdown-to-TipTap HTML via **DOMPurify** (`src/editor/markdownBridge.ts`) and strengthened Reading View wikilink HTML escaping & forbidden tags (`script`, `style`, `iframe`, `object`, `embed`, `form`).
- Removed `'unsafe-inline'` from `script-src` in `tauri.conf.json` (moved theme init to `/theme-init.js`) and scoped `assetProtocol` away from wildcard `**` to `["$HOME/**", "/Volumes/**", "$TEMP/**"]`.
- Hardened Git remote/clone URLs (`protocol.ext.allow=never`, `validate_git_remote_url`, `--` delimiters) and enforced `0700`/`0600` permissions on config directory/file.
- Added `SECURITY.md`.

## [0.1.0] - 2026-12-13

### Added
- Native macOS **Tauri v2** local-first Markdown knowledge base (**Grimoires**) & personal sanctuary.
- **Mental Dump Sanctuary**: distraction-free quiet inbox to capture late-night thoughts and triage or move entries directly into a Grimoire.
- **WYSIWYG Markdown Editor** (TipTap) + source/reading modes, clean `.md` storage on disk, wikilinks (`[[...]]`), backlinks panel, `#tags`, image pasting, and global command palette (`Cmd+K`).
- **Integrated Todo Lists**: track tasks across every note and toggle checkboxes interactively.
- **Git Sync & History**: commit, pull/push to **GitNook** or GitHub, interactive conflict resolution modal, and per-file Git history/restore.
- Custom flat-design kawaii **Grimoire Nooki** mascot avatar, empty-state artwork, macOS squircle app icon, and discreet `vX.Y.Z` version badges alongside `scripts/bump-version.sh`.
