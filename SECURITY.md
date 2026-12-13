# Security Policy

## Supported Versions

Security updates are applied to the latest release on the `main` branch.

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via GitHub:
1. Go to the **Security** tab of this repository.
2. Click **Report a vulnerability** (GitHub Private Vulnerability Reporting).
3. Include steps to reproduce, the affected version, and any potential impact.

## Local Security Design

- Both the WYSIWYG Markdown bridge and Reading View sanitize rendered HTML through **DOMPurify** with dangerous tags and unsafe protocols stripped.
- All note file operations strictly resolve and canonicalize paths inside the active Grimoire root to prevent path traversal.
- Tauri enforces strict CSP (`script-src 'self'`) and scoped `assetProtocol` access.
