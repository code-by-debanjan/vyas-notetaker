<div align="center">

# Vyas Notetaker

### Less clutter. More clarity.

A local, offline plain-text editor for notes, checklists, drafts, and everyday text.

**Tabbed editing · Find & replace · File comparison · Light & dark themes**

[Download](https://github.com/code-by-debanjan/vyas-notetaker/releases) ·
[Get started](#your-first-note) ·
[Features](#a-small-editor-with-useful-tools) ·
[Developer setup](#run-from-source) ·
[Report a problem](https://github.com/code-by-debanjan/vyas-notetaker/issues)

![Vyas Notetaker in light mode, with a weekly notes document, two rounded and raised tabs, a compact editing toolbar and a document status bar](docs/screenshots/editor-light.png)

*Your text, a few useful tools, and room to think.*

</div>

> **Development status:** the v1 implementation roadmap is covered through
> packaging, but signing and clean-machine/platform acceptance remain incomplete.
> Published artifacts are unsigned. Save important work explicitly and keep backups.

## What is Vyas?

Vyas Notetaker is a desktop **plain-text editor** built with Tauri, React,
TypeScript, and CodeMirror. Use it to capture ideas, edit local text files,
organise several documents in tabs, or compare two versions of a draft.

It is not a rich-text word processor. Headings and checkboxes in the screenshots
are ordinary text, not rendered formatting or interactive task widgets.

## Download and install

Visit **[Releases](https://github.com/code-by-debanjan/vyas-notetaker/releases)**,
choose a version, and expand **Assets**.

| Platform / purpose | Download | What to do |
| --- | --- | --- |
| **Windows installation** | NSIS setup `.exe` or `.msi` | Run either installer; you do not need both. |
| **Windows portable** | Portable `.zip` | Extract the entire archive and launch the application. WebView2 is required. |
| **Debian / Ubuntu** | `.deb` | Install with your package manager. |
| **RPM-based Linux** | `.rpm` | Install with your package manager. |
| **Linux AppImage** | `.AppImage` | Allow execution in its file properties, then launch it. |
| **Linux portable** | Portable `.tar.gz` | Extract and run on a system with compatible GTK/WebKitGTK 4.1 libraries. |
| **Source code** | Source `.zip` / `.tar.gz` | Follow [Run from source](#run-from-source). |

**Not sure which Windows file to choose?** Start with the setup `.exe`.
The `.wixpdb` file contains MSI installer debugging symbols; ordinary users do
not need it.

Windows and Linux are the current GitHub release targets. macOS packaging is
available locally from source, but is not part of the hosted release matrix.
Artifact availability depends on a successful release build.

<details>
<summary><strong>Unsigned builds and download verification</strong></summary>

Your operating system may warn about an unknown publisher. Download only from
this repository's Releases page. A prerelease label does not imply signing,
notarization, or platform certification.

Each release includes `SHA256SUMS.txt`. Compare the entry for your download
with a locally calculated SHA-256 checksum.

On Windows:

```powershell
Get-FileHash ".\downloaded-file.zip" -Algorithm SHA256
```

On Linux:

```sh
sha256sum downloaded-file.AppImage
```

</details>

## Your first note

1. **Create or open a document.** Choose **New** for a blank note or **Open** for
   an existing text file.
2. **Start typing.** Use it for a meeting summary, a checklist, a draft, or any
   other plain text.
3. **Save your work.** Choose **Save**, pick a location, and give the file a name
   such as `Meeting notes.txt`.
4. **Keep another note nearby.** Choose **New Tab**, or open another file.
   Click a tab to switch documents.
5. **Find something quickly.** Open **Find**, type a phrase, and move through
   the matches.
6. **Make it comfortable.** Choose a theme in **Preferences**, adjust the font
   size, or enable **Word Wrap** from the Format menu.

The bottom status bar shows your cursor's line and column, text encoding,
line-ending style, and zoom level.

> **Use the desktop app for real file work.** Browser preview demonstrates the
> editor, but native file and clipboard operations require Tauri.

## A small editor with useful tools

| Feature | What it helps you do |
| --- | --- |
| **Tabbed documents** | Keep several notes open in rounded, subtly raised tabs, reorder them, and switch without leaving the workspace. |
| **Everyday editing** | Cut, copy, paste, undo, redo, select text, and insert date/time. |
| **Find & replace** | Search normally, use extended patterns or regular expressions, and replace one or all matches. |
| **Snapshot comparison** | Review two versions side by side, highlight differences, and jump between changes. |
| **Encoding-aware files** | Work with UTF-8, UTF-16 BOM variants, Windows code pages, and other supported text encodings. |
| **File tools** | Save a copy, save all documents, reload from disk, rename, reveal the containing folder, or print. |
| **Sessions & drafts** | Save/load sessions and optionally cache unsaved text for recovery. |
| **Comfort & navigation** | System, Light, and Dark themes; font-size controls; word wrap; keyboard shortcuts; column selection. |

Native menus follow the operating system. Windows uses native title/menu bars;
macOS uses the native title bar and global menu. Browser screenshots do not show
those desktop menu bars.

### Find and replace without losing your place

Open **Find** or **Replace**, enter the text you want to locate, and choose the
options that fit the task:

- **Match case** for exact capitalization.
- **Match whole word only** to avoid partial-word matches.
- **Wrap around** to continue searching from the beginning or end.
- **Backward direction** to navigate in reverse.
- **Normal**, **Extended**, or **Regular expression** search mode.

Preview matches before using **Replace All**, especially with regular expressions.
Use Undo if a replacement is not what you intended.

![Vyas Notetaker in dark mode with rounded tabs, the Find and Replace panel, match options, search modes and three search matches](docs/screenshots/search-dark.png)

### Compare drafts

Choose **Compare Files**, select the comparison inputs, and review the
side-by-side snapshots. Use **Next Change** and **Previous Change** to navigate.
The comparison is **read-only**: close it to return to normal editing.

### Work with text encodings carefully

Most new notes work well as **UTF-8**. If an existing file looks garbled, inspect
its encoding rather than repeatedly saving it.

- **Set as** reopens an existing file using the selected interpretation.
- **Convert to** chooses the output encoding for the current text.

If the app reports undecodable bytes, use **Save As** to a different file so the
original remains available. Keep a backup before changing encodings or reloading
important work from disk.

## Your notes stay local

The editor is designed for offline, local file editing. File contents stay
local, and clipboard text is not logged or persisted by the app.

**Draft caching is not encryption.** When enabled, unsaved plaintext drafts are
cached in per-user application data after a debounce. That can help restore work,
but cannot guarantee recovery before the debounce completes or after a storage
failure.

Open **Preferences** and turn off **Cache unsaved drafts (plaintext)** if you
do not want that caching. Explicit saves and separate backups remain important.

![Preferences dialog showing System, Light and Dark themes and the plaintext draft-caching option](docs/screenshots/preferences.png)

*Screenshots are captured from the actual browser preview with sample text.
Native file operations, desktop menus, and OS dialogs are not shown.*

## Keyboard essentials

| Action | Windows / Linux | macOS |
| --- | --- | --- |
| New document | `Ctrl+N` | `Cmd+N` |
| Open | `Ctrl+O` | `Cmd+O` |
| Save | `Ctrl+S` | `Cmd+S` |
| Save As | `Ctrl+Alt+S` | `Cmd+Alt+S` |
| Save All | `Ctrl+Shift+S` | `Cmd+Shift+S` |
| Find | `Ctrl+F` | `Cmd+F` |
| Replace | `Ctrl+H` | `Cmd+Alt+F` |
| Undo | `Ctrl+Z` | `Cmd+Z` |
| Redo | `Ctrl+Y` | `Cmd+Shift+Z` |
| New tab | `Ctrl+T` | `Cmd+T` |
| Close document | `Ctrl+W` | `Cmd+W` |
| Print | `Ctrl+P` | `Cmd+P` |
| Reset font size | `Ctrl+0` | `Cmd+0` |

See **Preferences > Keyboard Shortcuts** for the full list and platform-specific
details. Shortcuts can behave differently when a dialog or text field has focus.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| **Open, Save, or clipboard does not work in browser preview** | Launch the desktop app; these operations require native integration. |
| **A Windows portable build does not start** | Confirm WebView2 is installed and that the entire archive was extracted. |
| **A Linux portable build does not start** | Check compatible GTK/WebKitGTK 4.1 libraries and execution permissions. |
| **A reopened file is missing** | It may have moved or been deleted. Use the **Locate** action in the missing-file banner. |
| **Text displays incorrectly** | Check the file encoding. Preserve the original before converting or saving. |
| **A very long line will not wrap** | The editor may disable wrapping for very long lines; read the displayed warning. |
| **Changes were not recovered** | Draft caching may be disabled, the debounce may not have completed, or storage may have failed. Check your explicitly saved file. |

Still stuck? [Open an issue](https://github.com/code-by-debanjan/vyas-notetaker/issues)
with your app version, operating system, steps to reproduce, and the error
message. Remove private text, paths, and other sensitive information from sample
files and screenshots.

## Run from source

<details>
<summary><strong>Developer setup, validation, packaging, and releases</strong></summary>

### Prerequisites

- A current **Node.js LTS** and npm; the release workflow uses Node 24.
- **Rust stable**, using MSVC on Windows.
- The [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your
  operating system.

### Start the desktop app

```sh
git clone https://github.com/code-by-debanjan/vyas-notetaker.git
cd vyas-notetaker
npm ci
npm run tauri dev
```

For browser preview:

```sh
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:1420`.
Browser preview is not a replacement for native file/clipboard validation.

### Validate and build

| Command | Purpose |
| --- | --- |
| `npm run build` | Type-check and bundle the frontend. |
| `npm test` | Run the frontend test suite. |
| `npm run test:security` | Run the repository's security regression checks. |
| `npm run test:packaging` | Run packaging tests. |
| `npm run test:release` | Run release-tooling tests. |
| `cargo test --locked --manifest-path src-tauri/Cargo.toml` | Run native Rust tests. |
| `npm run notices` | Generate third-party notices. |
| `npm run package:windows` | Validate and build local Windows packages. |
| `npm run package:linux` | Validate and build local Linux packages. |
| `npm run package:macos` | Validate and build local macOS packages on macOS. |

Local packaging runs tests/audits, generates notices, builds host installers,
and writes SHA-256 checksums under `src-tauri/target/release/bundle`.
Install the required audit tools, including `cargo-audit`, before packaging.
Unsigned local builds are development artifacts, not production certification.

### Publish a GitHub release

1. Open **Actions > Build and Release > Run workflow** on the default branch.
2. Enter a required `major.minor.patch` version **without** a `v` prefix.
3. Choose whether to publish a prerelease; this is enabled by default.
4. Wait for the Windows and Linux jobs to succeed.

The workflow synchronizes npm, Cargo, Tauri, and lockfile versions, commits
version changes when needed, and builds that exact commit. It then tags and
publishes only after both builds pass. Existing tags are rejected.
MSI version limits apply: major/minor at most 255 and patch at most 65535.

Assets include Windows installers, real WiX symbols and portable ZIP; Linux
packages and portable TAR.GZ; source ZIP/TAR.GZ; and `SHA256SUMS.txt`.
Ordinary pushes, pull requests, and tag pushes do **not** trigger builds.
Branch rules must allow the workflow's version commit.

No signing keys or personal access tokens are required for the default workflow.
Artifacts remain unsigned; signing, notarization, licence review, and
clean-machine/platform QA are separate release gates.

</details>

## Project resources

- [Design](docs/Design.md) — product and interface direction.
- [Technical specification](docs/notepad-app-tauri-technical-spec.md) — architecture and behaviour.
- [Implementation roadmap](docs/notepad-app-tauri-implementation-roadmap.md) — milestones and acceptance criteria.
- [Security policy](Security.md) — security guidance and reporting.
- [Issues](https://github.com/code-by-debanjan/vyas-notetaker/issues) — bugs and feature requests.

## Licence

Vyas Notetaker is released under the **[MIT licence](LICENSE)**.
Dependencies retain their own licences; packaging generates third-party notices
for distribution.

Built with **Tauri 2 · Rust · React · TypeScript · CodeMirror 6**.

---

<div align="center">

**A little space to think clearly.**

[Get Vyas Notetaker](https://github.com/code-by-debanjan/vyas-notetaker/releases) ·
[Share feedback](https://github.com/code-by-debanjan/vyas-notetaker/issues)

</div>
