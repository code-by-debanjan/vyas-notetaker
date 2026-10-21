# Vyas Notetaker

Offline plain-text editor built with Tauri 2, React, TypeScript and CodeMirror 6.
Native Windows title/menu bars; native macOS title bar and global menu.

## Development

Install a current Node LTS, Rust stable (MSVC on Windows), and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).
From this directory run `npm ci`, then `npm run tauri dev`.
For a browser-only preview run `npm run dev`; native file/clipboard operations
are only available inside Tauri. `npm run build` typechecks and bundles.

Local checks: `npm run test:security`, `npm test`, and
`cargo test --locked --manifest-path src-tauri/Cargo.toml`.
No GitHub Actions workflows are enabled or installed.

## Current Milestone

Implementation milestones now cover the v1 roadmap through packaging: native
menus, encoding-aware atomic files, tabs, clipboard, formatting, worker-bounded
search/replace, snapshot Compare, sessions/drafts, Preferences/About, status,
platform polish and rectangular selection. Platform/release acceptance is not
complete; see the progress log and manual QA checklist.

This remains a development build. Plaintext drafts are cached in per-user app
data after a debounce; Preferences can disable caching. Drafts are not encrypted
and cannot guarantee recovery before the debounce or after storage failure.
File contents stay local; clipboard text is not logged or persisted.

## Packaging

On Windows run `npm run package:windows`; on macOS run `npm run package:macos`.
These local commands run tests/audits, generate third-party notices, build host
installers and write SHA-256 checksums under `src-tauri/target/release/bundle`.
Unsigned local builds are development-only. Signing, notarization, license review
and clean-machine validation remain release gates; CI stays disabled.
See [release preparation](docs/release-preparation.md) and
[platform QA](docs/platform-qa.md).

See [implementation progress](docs/implementation-progress.md) for scenario
results, dependency choices and remaining platform validation.
