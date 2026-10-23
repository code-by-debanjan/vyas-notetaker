# Release Preparation

## Current Status

Local Windows NSIS/MSI development bundles build successfully. Both were inspected
as NotSigned. No installer was executed and no clean-machine test is claimed.
macOS `.app`/`.dmg` targets are configured but cannot be built on this Windows host.
No GitHub Actions workflows were added. Production release completion is blocked.

The version source is `src-tauri/tauri.conf.json`; Tauri uses it for app metadata,
installers and About. Current local tooling: Node 24.20.0, Rust 1.93.1/MSVC.
Use committed lockfiles with `npm ci` and `cargo ... --locked` for repeatable input.

## Local Commands

- `npm run package:windows`: local tests/audits/notices, NSIS + MSI, SHA256SUMS.
- `npm run package:macos`: same local gates on macOS, `.app` + `.dmg`, SHA256SUMS.
- `npm run notices`: inventories installed locked dependencies and copies license texts.
- `npm run test:packaging`: host targets, checksums, hardening and no-workflow checks.

Outputs are ignored build artifacts under `src-tauri/target/release/bundle`.
The runner stops if any gate fails and only hashes freshly produced installers.
It never elevates privileges, imports signing keys, installs packages or publishes.
Cargo-audit must already be installed. Install Node/Rust/platform prerequisites first.

## Observed Windows Artifacts

| Artifact       | Bytes     | Signature | SHA-256                                                            |
| -------------- | --------- | --------- | ------------------------------------------------------------------ |
| NSIS 0.1.0 x64 | 2,172,166 | NotSigned | `010eada4a54f0913bf5ed3281630616c317a4acc70f2c02e7b2588d1d4ccab41` |
| MSI 0.1.0 x64  | 3,158,016 | NotSigned | `71808b8e458a2c747191cc9eb2d5a3e92df317bcb0a848bbc4551986063ae4b8` |

These hashes identify this local sample only. Rebuilding can change them; always
use the fresh generated SHA256SUMS manifest for the actual artifacts being tested.

## Unfinished Release Gates

- Windows Authenticode signing identity, timestamp policy and restricted key custody.
- macOS Developer ID signing, notarization and a real macOS build/installation pass.
- CI-only production artifact policy (Security SEC-44); CI is explicitly disabled now.
- Clean Windows 10/11/macOS installation, native WebView/print/input and accessibility QA.
- Security-supported OS/WebView2 minimum policy. macOS 14 is a conservative proposed floor.
- App Sandbox/bookmark decision; current desktop development build is unsandboxed.
- Security contact and final owner approval of provisional roadmap decisions.
- Third-party license review: generated inventory has 537 entries, 38 need license-text review.

No signing secrets belong in this repository or chat. Use protected CI secrets or
an approved OS certificate/keychain service when a release process is authorized.
The local development runner does not claim to satisfy the CI-only release policy.

## Dependency Audit Triage

The local npm audit found zero advisories. Cargo audit found no vulnerability
errors but reported five warnings in Linux-side transitive dependencies:
proc-macro-error, zbus_names, zvariant, zvariant_derive (unmaintained), and glib
(unsound iterator advisory). These were not suppressed; Linux is backlog, and an
owner must review upstream status/target relevance before any production release.
The generated notices conservatively include target/build dependencies as well.
