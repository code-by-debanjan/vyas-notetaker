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

Scenarios 0-7 have implementation commits: feasibility harness, hardened shell,
native menu/command pipeline, CodeMirror history, encoding-aware atomic saves,
clipboard toolbar, multiple tabs and unsaved-close handling. Native printing and
macOS verification remain open; feasibility decisions are provisional.
Search is intentionally disabled until its roadmap scenarios.

This is a development build. Save work before a forced exit: automatic draft
recovery is not implemented until Scenario 18. File contents stay local, and
clipboard text is not logged or persisted.

See [implementation progress](docs/implementation-progress.md) for scenario
results, dependency choices and remaining platform validation.