<div align="center">
  <img src="https://raw.githubusercontent.com/JessicaMalle/notenook/main/docs/nooki.png" alt="Nooki — NoteNook mascot" width="132" />
  <h1>NoteNook</h1>
</div>

A cozy, local-first Markdown notes, mental dump sanctuary & todo list desktop app, synced with Git.

## The Nook Family

- **[GitNook](https://github.com/JessicaMalle/gitnook)** — *"Not GitHub, just enough."* Single-binary self-hosted Git forge in Rust + SQLite + embedded SSH + Docker.
- **[GitNook Desktop](https://github.com/JessicaMalle/gitnook-desktop)** — Visual macOS Git client (Dock + Menu Bar) with lightweight AI commits, multi-remote sync, and 1-click GitNook linking.
- **[NoteNook](https://github.com/JessicaMalle/notenook)** *(this repository)* — Local-first Markdown notes (**Grimoires**), mental dump sanctuary, WYSIWYG editor, todo lists, and Git sync (works seamlessly with GitNook or GitHub).

## Features

- **Grimoires (Vaults)**: organize your local-first Markdown folders, switch vaults easily, pin notes, and browse folders, backlinks, and search.
- **Mental Dump Sanctuary**: a dedicated quiet space to unload late-night thoughts, worries, and ideas out of your head and triage or file them into a Grimoire later.
- **WYSIWYG Markdown Editor**: rich formatting toolbar, clean Markdown storage on disk, interactive task checkboxes, and image pasting.
- **Integrated Todo Lists**: track tasks directly across your notes with interactive checkboxes.
- **Git Sync & History**: commit, sync, resolve conflicts, and browse/restore file history directly from NoteNook — compatible with self-hosted **GitNook** servers or GitHub.

## Development & Build

```bash
npm install

# Development mode
npm run tauri dev

# Build macOS app bundle (.app)
npm run tauri build -- --bundles app
```

## Contributing & Sharing

Issues and **Pull Requests** are warmly welcome!

If you enjoy NoteNook, feel free to share **[GitNook](https://github.com/JessicaMalle/gitnook)**, **[GitNook Desktop](https://github.com/JessicaMalle/gitnook-desktop)**, and **NoteNook** with others or drop a ⭐! ✨
