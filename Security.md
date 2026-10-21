# Vyas Notetaker — Security Guide

**Companion to:** `notepad-app-tauri-technical-spec.md`, `Design.md`
**Applies to:** Tauri 2 build (Windows & macOS)
**Status:** Draft v1 — requirement IDs (`SEC-n`) are meant to be tested or checked in CI/review

> Permission identifiers, config keys, and plugin behavior named below should be **verified against the Tauri version you pin** (the generated capability schema is the authority). Items marked **[verify]** are the ones most likely to differ.

---

## 1. Scope & security posture

Vyas Notetaker is a **local, offline, single-user text editor**. It has no accounts, no server, no network features, and no telemetry in v1. Its security job is therefore narrow and concrete:

1. **Don't let file *content* become code or commands.** The app opens arbitrary files from arbitrary sources.
2. **Don't let the web layer reach the OS beyond what the editor needs.** The UI is a webview; treat it as less trusted than the Rust core.
3. **Don't lose or corrupt the user's data** (integrity) and **don't leak it** (drafts, logs, temp files).
4. **Ship a trustworthy binary** (signing, dependencies, updates).

**Non-goals (v1):** protecting against a user with full control of their own machine, malware already running as the user, encrypting files at rest, sandboxing against the user's own file choices.

---

## 2. Assets & trust boundaries

| Asset | Where it lives | Sensitivity |
| --- | --- | --- |
| Open file contents | Frontend memory; on disk | High — may be credentials, notes, source |
| Draft cache (`drafts/`) | App-data dir, plaintext | High — copies of unsaved content |
| `session.json`, named sessions | App-data / user-chosen path | Medium — reveals file paths |
| Settings | App-data | Low |
| Release signing keys | Build infrastructure | Critical |

```
 [ Files, args, drag-drop, session files ]   ← UNTRUSTED input
                  │
        ┌─────────▼──────────┐  IPC (typed commands)  ┌───────────────────┐
        │ Webview frontend    │ ─────────────────────▶ │ Rust core          │
        │ (less trusted)      │ ◀───────────────────── │ (trusted, validates)│
        └─────────────────────┘      events            └─────────┬─────────┘
                                                                  │
                                                           OS: disk, trash,
                                                           shell-open, printing
```

**Rule:** the Rust core **never trusts the frontend's arguments**, and the frontend **never trusts file content**.

---

## 3. Threat model (STRIDE-lite)

| # | Threat | Vector | Mitigation (see section) |
| --- | --- | --- | --- |
| T1 | Script injection into the webview (XSS) | File content or file name rendered as HTML | §4.3, §5.1 |
| T2 | Compromised webview calls powerful APIs | XSS, malicious dependency | §4.1, §4.2 |
| T3 | Path abuse | Crafted session file, drag-drop, CLI arg, rename | §6 |
| T4 | Command injection | Print Now, reveal/open helpers shelling out | §6.5 |
| T5 | Data corruption/loss | Wrong decode, crash mid-write, symlink replacement | §6.2–6.4 |
| T6 | Denial of service | Huge/binary file, pathological regex, huge diff | §7 |
| T7 | Deception via text | Bidi/control characters, look-alike file names | §5.2 |
| T8 | Data leakage | Plaintext drafts, logs, temp print files, crash dumps | §8 |
| T9 | Second-instance hijack | Another process sends args to the running instance | §6.6 |
| T10 | Supply-chain compromise | npm/crates dependency, build pipeline, updater | §9, §10 |
| T11 | Tampered installer/update | Unsigned or replaced binary | §10 |

---

## 4. Tauri hardening (configuration requirements)

### 4.1 Capabilities (principle of least privilege)

- **SEC-1** Capabilities are scoped to the `main` window only; no capability grants remote URLs.
- **SEC-2** **No `fs:*` permissions are granted to the webview.** All disk access goes through our own audited Rust commands.
- **SEC-3** No shell/process-execution permission is exposed to the webview. Rust-side process spawning (Print Now only) is not reachable with arbitrary arguments.
- **SEC-4** `opener` is limited to *reveal item in dir* and *open path*, and the Rust side re-validates the path before calling it, rather than exposing the plugin directly to arbitrary frontend input. **[verify scope options]**
- **SEC-5** Every new permission needs a PR note explaining why it is needed.

Starting point for `src-tauri/capabilities/default.json` (names to be checked against the generated schema **[verify]**):

```json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "core:window:allow-set-theme",
    "dialog:allow-open",
    "dialog:allow-save",
    "dialog:allow-message",
    "dialog:allow-ask",
    "clipboard-manager:allow-read-text",
    "clipboard-manager:allow-write-text",
    "window-state:default",
    "os:allow-platform"
  ]
}
```

Our own commands (`read_file`, `write_file`, …) are registered through the app's command allow-list; keep the list as small as the feature set.

### 4.2 Config switches

| Setting | Required value | Why |
| --- | --- | --- |
| `app.withGlobalTauri` | `false` | Don't expose the IPC object globally to injected scripts |
| `app.security.freezePrototype` | `true` | Blocks prototype-pollution attacks on JS built-ins **[verify key]** |
| Devtools in release builds | Off (don't enable the `devtools` feature in release) | Prevents inspecting/modifying the running app |
| Asset protocol / remote URL access | Disabled | No need; we don't load local files into the webview by URL |
| Window `url` / navigation | Only the bundled app; block navigation to any other origin | See §4.3 |
| Updater / deep-link / extra protocols | Off unless explicitly approved (Q31) | Each adds attack surface |

### 4.3 Content Security Policy

- **SEC-6** A strict CSP is set in `tauri.conf.json`. Baseline:

```
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';   /* CodeMirror injects <style>; prefer nonces if Tauri/CM allow [verify] */
img-src 'self' data:;
font-src 'self';
connect-src ipc: http://ipc.localhost;   /* Tauri IPC only; no other network */
object-src 'none';
base-uri 'none';
frame-ancestors 'none';
form-action 'none';
```

- **SEC-7** No inline scripts, no `eval`/`new Function`, no remote scripts or fonts. All assets are bundled.
- **SEC-8** The webview blocks navigation and `window.open` to external URLs; external links (if any, e.g. About) go through `opener` with an allow-list of hosts.
- **SEC-9** The app makes **no outbound network requests** in v1. A CI check greps the built bundle for `fetch`/`XMLHttpRequest`/`WebSocket` to non-IPC targets.

---

## 5. Handling untrusted content

### 5.1 Never render file content as HTML

- **SEC-10** File text is only ever placed in CodeMirror (text nodes) or `textContent`. **`dangerouslySetInnerHTML`, `innerHTML`, and `insertAdjacentHTML` are banned** by lint rule, with no exceptions for file names, paths, error messages, or compare output.
- **SEC-11** File names and paths are treated as untrusted strings everywhere they're displayed (tabs, tooltips, dialogs, window title, session lists).
- **SEC-12** Print output is built from text nodes in a print-only element, not from HTML strings.

### 5.2 Deceptive characters

Plain-text editors are a classic place to hide misleading text (e.g. bidirectional-override "Trojan Source" tricks, invisible characters, look-alike glyphs).

- **SEC-13** Render control and special characters visibly (CodeMirror's special-character highlighting). Confirm coverage of **bidi controls and zero-width characters**; extend the set if the default misses any **[verify]**.
- **SEC-14** Long file names are shortened in the middle (never the extension), and the full path is available in the tooltip. Right-to-left characters in a file name must not reorder the displayed extension.
- **SEC-15** Rename validation rejects control characters and reserved names (see §6.3).

---

## 6. File system & process safety

### 6.1 Path validation (all Rust commands)

- **SEC-16** Paths are accepted only as absolute, normalized paths. Reject empty paths, NUL bytes, and (on Windows) device/reserved names (`CON`, `NUL`, `\\.\…`) unless the user explicitly picked them in a native dialog.
- **SEC-17** Paths from **session files, `session.json`, CLI args, and drag-drop are untrusted.** Opening them is allowed (the user chose the session/file), but they are never executed, never passed to a shell, and never used to write anything other than the user's own explicit Save.
- **SEC-18** Session files are parsed with a strict schema (`version`, `tabs[]` of `{ path, encoding }`); unknown fields ignored; size-capped (e.g. 1 MB); a malformed session never partially applies.

### 6.2 Safe writing

- **SEC-19** Saves are **atomic**: write to a temp file in the same directory → flush/`fsync` → rename over the target. On failure the original is untouched.
- **SEC-20** Before replacing, **resolve symlinks**: write to the link's target rather than replacing the link itself. Preserve file permissions/read-only attributes where the OS allows; warn on read-only instead of forcing.
- **SEC-21** Never write to a path the user did not choose in this action, except app-owned files (settings, session, drafts) in the app-data directory.
- **SEC-22** Detect decode errors (`hadErrors`) and **block silent overwrite** when saving would permanently replace unrepresentable bytes with U+FFFD. Convert-to-encoding warns on unrepresentable characters before applying.
- **SEC-23** A "file changed on disk since opened" check (mtime/size) runs before Save; on mismatch, prompt rather than overwrite.

### 6.3 Rename & delete

- **SEC-24** `rename_file` takes a **new file name, not a path**: no path separators, no `..`, no control characters, no trailing dot/space on Windows, no reserved names; the target stays in the same directory; it **fails if the target exists** (no silent overwrite).
- **SEC-25** "Move to Recycle Bin/Trash" uses the OS trash facility only (never permanent delete), always after a confirmation dialog the Rust core knows was shown/approved by a user gesture — not by a bare IPC call alone **[design note: have the confirmation happen in a Rust-invoked native dialog if feasible]**.
- **SEC-26** Permanent deletion is never offered.

### 6.4 Backups & temp files

- **SEC-27** Temp files for atomic saves and printing are created with restrictive permissions in an app-owned or same-directory location, and removed on success **and** on failure paths.

### 6.5 Spawning OS helpers (Print Now, reveal, open)

- **SEC-28** Use `Command` with an **argument array — never string concatenation and never `sh -c` / `cmd /c`** with user-derived data.
- **SEC-29** The only file passed to the print helper is a temp file the app just created; the printer is the OS default, never a frontend-supplied value.
- **SEC-30** "Open in Default Viewer" can launch **executables if the user opens an `.exe`/`.app`/`.bat`** with the OS handler. Mitigation: for risky extensions (executable, script, shortcut, installer types) show a confirmation naming the file, or refuse. Maintain the list in one Rust module with tests.

### 6.6 Second instances & file-open events

- **SEC-31** Arguments forwarded by the single-instance plugin, macOS "open file" events, and drag-drop are validated like any other path (§6.1) and only ever **open a tab**. They cannot trigger save, delete, rename, or print.
- **SEC-32** A cap on the number of files opened from a single event (e.g. 50) prevents a flood from freezing the app.

---

## 7. Denial-of-service resilience

| Risk | Control |
| --- | --- |
| Huge file | Read size checked before load; above a hard limit (e.g. 100 MB) refuse with a clear message; above a soft limit (e.g. 20 MB) warn and offer read-only/limited mode. Limits are configurable constants. |
| Binary file | Detect NUL-heavy/invalid content; warn "this doesn't look like text" and default to read-only unless confirmed. |
| Pathological regex (**ReDoS**) | JS `RegExp` can hang the UI on catastrophic backtracking. Run searches **in a Web Worker with a timeout** (or incremental chunks with a time budget) and surface "search timed out" instead of freezing. Regex is user-supplied but must not be able to lock the app. |
| Huge diff | Compare runs on a blocking Rust thread with size caps and a cancel button; never on the UI thread. |
| Very long lines | CodeMirror long-line behavior tested (Spike S6); degrade gracefully (disable wrapping/highlighting above a threshold). |
| Event floods | Debounce draft writes, menu-state pushes, and cursor updates. |
| Many tabs/restores | Lazy hydration; restore only the active tab eagerly. |

---

## 8. Privacy & data handling

- **SEC-33** **Drafts contain plaintext copies of unsaved text.** Store them only in the per-user app-data directory (user-only permissions), delete them on save/close-discard, and cap total size and age (e.g. purge orphan drafts after 30 days). Document this clearly to users; offer a setting to disable draft caching (Q23).
- **SEC-34** Logs never contain file content or full file paths by default. Log levels: errors and lifecycle events only; a verbose mode must redact paths.
- **SEC-35** No analytics, telemetry, or crash upload in v1. If added later, it is opt-in, documented, and excludes content and paths.
- **SEC-36** The clipboard is accessed only in response to a user command (menu, toolbar, shortcut) — never polled for content. The "Paste enabled?" check reads **availability/text presence on window focus**, and the value is not logged or stored.
- **SEC-37** `session.json` and named sessions store paths, not content; warn that session files reveal file locations if shared.
- **SEC-38** Crash/OS reports may include memory; note this limitation in the privacy section of the docs.

---

## 9. Dependencies & build integrity

- **SEC-39** Lockfiles committed (`Cargo.lock`, `package-lock.json`); CI installs with `--locked` / `npm ci`.
- **SEC-40** CI runs `cargo audit` (or `cargo deny`) and `npm audit` on every PR and on a weekly schedule; high/critical findings block release.
- **SEC-41** Pin Tauri and plugins to reviewed versions; update deliberately and read changelogs for security fixes. Subscribe to Tauri and WebView2 security advisories.
- **SEC-42** Prefer few, well-maintained dependencies. Any new crate/package needs a one-line justification in the PR (what it does, maintenance status, license).
- **SEC-43** `cargo deny` license check; record third-party notices in the About/docs.
- **SEC-44** Build in CI from a clean checkout on pinned runner images; release artifacts are produced **only** by CI, not developer machines.
- **SEC-45** Frontend lint rules in CI: ban `eval`, `new Function`, `innerHTML`-family APIs (SEC-10), and imports of Tauri APIs outside `platform/ipc.ts`.

---

## 10. Signing, distribution & updates

- **SEC-46** **Windows:** Authenticode-sign the installer and executable; **macOS:** sign with a Developer ID, enable the **hardened runtime**, and **notarize**. Unsigned builds are dev-only.
- **SEC-47** macOS entitlements are minimal: none beyond what the hardened runtime needs. Decide explicitly whether to use **App Sandbox** (if sandboxed, file access depends on user-selected-file entitlements and security-scoped bookmarks — which affects session restore of previously opened paths). Record the decision.
- **SEC-48** Signing keys live in CI secrets or an HSM/cloud signing service; never in the repo; access is limited and audited.
- **SEC-49** Windows: the installer ensures a **current WebView2 runtime** (it receives security updates independently — record the minimum acceptable version). macOS: the system WKWebView is patched via OS updates, so set a sensible minimum OS.
- **SEC-50** If auto-update is added (Q31): use Tauri's updater with **signature verification**, keep the private key offline, serve over HTTPS only, and never accept unsigned or downgraded packages.
- **SEC-51** Publish SHA-256 checksums with each release.

---

## 11. Secure development practices

- **Code review:** any change to capabilities, CSP, `tauri.conf.json`, path validation, process spawning, or Rust `unsafe` needs a second reviewer who has read this file.
- **`unsafe` Rust:** avoided; if required it is isolated, commented, and tested.
- **Input validation tests** (Rust, `cargo test`): path validator, rename-name validator, session-schema parser, executable-extension list, size limits.
- **Fuzz/property tests** for the decoder (`encoding` module) and the Extended-mode escape parser.
- **Frontend tests:** a test that opens a file whose content and name contain `<img onerror=…>`, `</script>`, bidi controls, and very long lines, and asserts nothing executes or renders as HTML.
- **Error handling:** errors shown to users are plain-language and don't dump stack traces; technical detail is expandable and redacted of content.

---

## 12. Pre-release security checklist

- [ ] Capabilities reviewed; no `fs:*`, no shell permission, no remote windows (SEC-1–5)
- [ ] CSP set and enforced in a release build (inspect with devtools in a debug build); no inline scripts (SEC-6–9)
- [ ] Devtools disabled in release; `withGlobalTauri` false; prototype frozen (§4.2)
- [ ] Lint bans active; no HTML-injection APIs (SEC-10, 45)
- [ ] Hostile-content test file passes (§11)
- [ ] Path/rename/session validators covered by tests (SEC-16–18, 24)
- [ ] Atomic write verified, including failure injection and symlink case (SEC-19–20)
- [ ] ReDoS test: `(a+)+$` against a long string does not freeze the UI (§7)
- [ ] 100 MB and binary-file behavior verified (§7)
- [ ] Print Now reviewed for command injection; no shell strings (SEC-28–29)
- [ ] Drafts cleanup and size cap verified; logs contain no content (SEC-33–34)
- [ ] `cargo audit` + `npm audit` clean or triaged (SEC-40)
- [ ] Installers signed; macOS notarized; checksums published (SEC-46, 51)
- [ ] WebView2 minimum version and macOS minimum version documented (SEC-49)

---

## 13. Vulnerability reporting & response

- Publish a security contact (placeholder: `security@<your-domain>`) and a short `SECURITY.md` in the repo root pointing to it. **[owner to supply]**
- Acknowledge reports within a few business days; fix severity-high issues in the next patch release; credit reporters if they wish.
- Keep a patch process that can ship an out-of-band release (CI-driven, §9–10).

---

## 14. Open security decisions

1. **App Sandbox on macOS?** Safer by default but changes how restored file paths work (SEC-47).
2. **Executable-file handling in "Open in Default Viewer"**: confirm vs refuse (SEC-30).
3. **File size limits** (soft/hard) and the binary-file policy (§7).
4. **Draft caching default** — on (hot-exit convenience) or off (privacy)? Encrypt drafts? (SEC-33; spec Q23.)
5. **Auto-update in v1?** (SEC-50; spec Q31.)
6. **Who owns the security contact and release-signing keys?** (§10, §13.)
7. **Delete confirmation location** — frontend modal vs Rust-invoked native dialog (SEC-25).
