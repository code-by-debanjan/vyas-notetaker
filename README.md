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
GitHub Actions release builds run manually only; push and pull-request builds remain disabled.

## Current Milestone

Implementation milestones now cover the v1 roadmap through packaging: native
menus, encoding-aware atomic files, tabs, clipboard, formatting, worker-bounded
search/replace, snapshot Compare, sessions/drafts, Preferences/About, status,
platform polish and rectangular selection. Platform/release acceptance is not
complete; signed releases and clean-machine/platform QA remain external gates.

This remains a development build. Plaintext drafts are cached in per-user app
data after a debounce; Preferences can disable caching. Drafts are not encrypted
and cannot guarantee recovery before the debounce or after storage failure.
File contents stay local; clipboard text is not logged or persisted.

## Packaging

On Windows run `npm run package:windows`; on Linux run `npm run package:linux`;
on macOS run `npm run package:macos`.
These local commands run tests/audits, generate third-party notices, build host
installers and write SHA-256 checksums under `src-tauri/target/release/bundle`.
Unsigned local builds are development-only. Signing, notarization, license review
and clean-machine validation remain release gates.

## GitHub Releases

Open Actions, select **Build and Release**, and choose **Run workflow** from the
default branch. Enter a required `major.minor.patch` version without `v`, then
choose whether to publish a prerelease (the default). Versions respect MSI limits:
major/minor at most 255 and patch at most 65535. Existing release tags are rejected.

The workflow synchronizes Tauri, npm, Cargo and lockfile versions, commits the
version update when needed, and builds that exact commit on Windows and Linux.
Only after both jobs succeed does it tag the commit and publish a GitHub Release.
It does not run automatically on ordinary commits, pull requests or tag pushes.

Release assets include Windows NSIS `.exe`, `.msi`, real `.wixpdb` symbols and a
portable `.zip`; Linux `.deb`, `.rpm`, `.AppImage` and portable `.tar.gz`; and
source `.zip`/`.tar.gz` archives of the exact build commit. `SHA256SUMS.txt` covers
all uploaded files. Portable Windows requires WebView2; the Linux portable binary
requires compatible GTK/WebKitGTK 4.1 libraries. macOS packaging remains local-only.

These artifacts are unsigned. Publishing a prerelease is not signing, notarization
or platform certification. Branch rules must allow the workflow's version commit;
no signing keys or personal access tokens are required for the default workflow.
