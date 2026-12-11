<div align="center">

<img src="src-tauri/icons/128x128@2x.png" alt="Vyas logo" width="160">

# Vyas Notetaker

### Less clutter. More clarity.

A local, offline plain-text editor for notes, checklists, drafts, and everyday text.

**Tabbed editing · Find & replace · File comparison · Light & dark themes**

[Download](https://github.com/code-by-debanjan/vyas-notetaker/releases) ·
[Get started](#your-first-note-in-a-minute) ·
[Features](#a-closer-look) ·
[Tech stack](#technology-stack) ·
[Developer setup](#for-developers) ·
[Report an issue](https://github.com/code-by-debanjan/vyas-notetaker/issues)

</div>

![Vyas Notetaker in Light mode with line numbers, Markdown bold preview, lists, three tabs, empty tab-bar space and a right-aligned absolute file path](docs/screenshots/editor-light.png)

*Browser-preview screenshot with sample text. Native menus and OS dialogs are not shown.*

---

## Meet Vyas

Vyas Notetaker is a desktop **plain-text editor**, initially developed as a free
alternative to Notepad and Notepad++ for Mac. Built with Tauri and Rust, it helps
you capture ideas, edit local text files, keep several documents open in tabs,
and compare two versions of a draft.

It is a **desktop application**, not a hosted website. Your files and settings
stay on your device, and everyday use needs no account or backend server.
It is not a rich-text word processor: headings and checkboxes in the screenshots
are ordinary text, not rendered formatting or interactive task widgets.

| Explore | What you can do |
| --- | --- |
| **Tabbed documents** | Keep several notes open in rounded, subtly raised tabs, reorder them, and switch without leaving the workspace. Double-click empty space in the tab bar to open a new blank tab. |
| **File paths** | See the selected file's right-aligned absolute path in the status bar. Long paths end in an ellipsis; double-click to view and copy the full path. Unsaved notes show **Not saved yet**. |
| **Everyday editing** | Cut, copy, paste, undo, redo, select text, use column selection, and insert the date and time. |
| **Line numbers** | A theme-aware gutter on the left numbers every document line, including blank lines. Numbers update as you edit and stay visible while scrolling horizontally; wrapped continuations share their original line number. Numbers are not part of the text or saved files. |
| **Bold** | Select plain, single-line text in any editable note, including an unsaved note, and use Bold in the toolbar or Format menu, or Ctrl+B / Cmd+B. Text appears bold without visible `**` markers. Markdown saves preserve the formatting; other formats require confirmation before saving literal markers. |
| **Bulleted and numbered lists** | Use the separate Bulleted List and Numbered List buttons or Format-menu commands on the current line or selected lines. Right-click either button to choose dash/circle/check bullets or numeric/alphabetic/Roman numbering. Markers stay literal text in every file type. Enter continues an item; Enter on an empty item exits the list. |
| **English autocorrect** | Default-on, offline correction using 1,000 bundled English typo mappings in text, Markdown and untitled notes. Disable it in Preferences at any time; Undo restores the original typed word while retaining its boundary. |
| **File-type syntax highlighting** | Default-on, theme-aware coloring for 84 programming, scripting, web, structured-data and configuration groups in the file-dialog catalog. Includes explicit PowerShell/Bash/CMD filters, a persistent Preferences toggle, language status and large-document safeguards. |
| **Find & replace** | Search normally, with extended patterns, or with regular expressions; replace one or all matches. |
| **Compare** | Review two snapshots side by side, highlight differences, and jump between changes. |
| **Encoding-aware files** | Work with UTF-8, UTF-16 BOM variants, Windows code pages, and other supported encodings. |
| **File tools** | Save a copy, save all documents, reload from disk, rename, reveal the containing folder, or print. |
| **Sessions & drafts** | Save and load sessions, and optionally cache unsaved text for recovery. |
| **Comfort** | Light by default, with saved Light, Dark and System choices preserved; font-size controls; word wrap; searchable keyboard shortcuts. |

> **Development status:** the v1 roadmap is implemented through packaging, but
> signing and clean-machine/platform acceptance remain incomplete. Builds are
> **unsigned**. Save important work explicitly and keep backups.

## Download and install

> **No release is published yet.** The
> **[Releases page](https://github.com/code-by-debanjan/vyas-notetaker/releases)**
> will list packages once a release build succeeds. Until then,
> [build from source](#for-developers).

Open a release, expand **Assets**, and choose the package that fits your needs.

### Windows x64

| Download | Best for | What to do |
| --- | --- | --- |
| **`Vyas Notetaker_<version>_x64-setup.exe`** | Most users | Run the installer and follow its prompts. |
| **`Vyas Notetaker_<version>_x64_en-US.msi`** | Users who need an MSI installer | Run it instead of the EXE; you do not need both. |
| **`vyas-notetaker_<version>_windows_x64.zip`** | Running without an installer | Extract the entire ZIP, then launch the application. |

> **Before you start**
>
> - Packages are **unsigned**. Windows may show an unknown-publisher or
>   SmartScreen warning. Download only from this repository's Releases page and
>   verify checksums before deciding whether to run a file.
> - Vyas uses **Microsoft Edge WebView2**. Portable builds need the runtime
>   already installed.

### Linux x64

| Download | What to do |
| --- | --- |
| **`.deb`** (Debian / Ubuntu) | Install with your package manager. |
| **`.rpm`** (RPM-based distributions) | Install with your package manager. |
| **`.AppImage`** | Allow execution in its file properties, then launch it. |
| **Portable `.tar.gz`** | Extract and run on a system with compatible GTK/WebKitGTK 4.1 libraries. |

Linux packages are CI build outputs; distribution-level QA is not claimed.
macOS packaging is available locally from source, but there is no hosted macOS
release and signing/notarization is not complete.

**Other release files:** source `.zip` / `.tar.gz` archives are for developers;
the `.wixpdb` file contains MSI debugging symbols, not an app to launch.
`SHA256SUMS.txt` lets you verify your downloads.

<details>
<summary><strong>Verify a download</strong></summary>

A prerelease label does not imply signing, notarization, or platform
certification. Compare the `SHA256SUMS.txt` entry for your download with a
locally calculated SHA-256 checksum.

On Windows:

```powershell
Get-FileHash ".\downloaded-file.zip" -Algorithm SHA256
```

On Linux:

```sh
sha256sum downloaded-file.AppImage
```

</details>

## Your first note in a minute

1. **Open Vyas** and choose **New** for a blank note, or **Open** for an
   existing text file.
2. **Start typing.** Use it for a meeting summary, a checklist, a draft, or any
   other plain text.
3. **Save your work.** Choose **Save**, pick a location, and name the file, for
   example `Meeting notes.txt`.
4. **Keep another note nearby.** Choose **New Tab**, double-click empty space
   in the tab bar, or open another file. Click a tab to switch documents.
5. **Find something quickly.** Open **Find**, type a phrase, and move through
   the matches.
6. **Make it comfortable.** Choose a theme in **Preferences**, adjust the font
   size, or enable **Word Wrap** from the Format menu. Hold **Ctrl** and scroll
   over an editor or comparison pane to change the font size; it is saved for
   future sessions.

The status bar shows your cursor's line and column, text encoding, line-ending
style, language, zoom level and the selected file's right-aligned absolute path.
Long paths end in an ellipsis. Double-click the path to view it in full and use **Copy path**
to copy it to the clipboard; keyboard users can focus the path and press Enter
or Space. Untitled notes show **Not saved yet** until saved.

**Next:** open a second file and try **Compare Files**, or see the
[keyboard shortcuts](#keyboard-essentials).

> **Use the desktop app for real file work.** Browser preview demonstrates the
> editor, but native file and clipboard operations require Tauri.

## A closer look

Native menus follow the operating system: Windows uses native title/menu bars,
and macOS uses the native title bar and global menu.

### Tabs and full file paths

Double-click the empty area beside your tabs to open and select a new blank
note. The **+** button and **Ctrl+T** / **Cmd+T** remain available. Existing
tabs keep their text and undo history when you switch.

The right side of the status bar identifies the selected file:

- Saved files show their **absolute path**, aligned to the right.
- Long paths are shortened visually with a trailing ellipsis, not changed.
- Double-click the path to open **Full file path**, then choose **Copy path**
  to copy the complete path, including any text hidden by the ellipsis.
- For keyboard access, focus the path and press **Enter** or **Space**.
  **Escape** or **Close** dismisses the dialog.
- Untitled notes show **Not saved yet** until saved. The displayed path follows
  tab switches, renames and **Save As**.

![Full file path dialog in Dark mode showing an untruncated sample path, Copy path and Close buttons, and successful clipboard-copy feedback](docs/screenshots/file-path-dark.png)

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

![Vyas Notetaker in Dark mode with line numbers, three highlighted search matches and the Find and Replace panel positioned beside the text](docs/screenshots/search-dark.png)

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

## Your work stays local

The editor is designed for offline, local file editing. File contents stay
local, and clipboard text is not logged or persisted by the app. See the
[Security policy](Security.md) for details.

**Draft caching is not encryption.** When enabled, unsaved plaintext drafts are
cached in per-user application data after a debounce. That can help restore work,
but cannot guarantee recovery before the debounce completes or after a storage
failure.

While draft caching is on, closing the window or quitting does not ask to save.
Your open tabs and their unsaved text, including untitled tabs, are reopened the
next time you start the app. With caching off, the app asks about each unsaved
tab before it closes.

Open **Preferences** and turn off **Cache unsaved drafts (plaintext)** if you
do not want that caching. Explicit saves and separate backups remain important.

![Preferences dialog showing System, Light and Dark themes, syntax highlighting, plaintext draft caching and English autocorrect](docs/screenshots/preferences.png)

*Screenshots are captured from the actual browser preview with sample documents
and an in-memory native-backend stand-in. Sample paths and clipboard responses
are simulated; real file and clipboard operations require the desktop app.
Native desktop menus and OS dialogs are not shown.*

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
| Toggle Bold | `Ctrl+B` | `Cmd+B` |
| New tab | `Ctrl+T` | `Cmd+T` |
| Close document | `Ctrl+W` | `Cmd+W` |
| Print | `Ctrl+P` | `Cmd+P` |
| Reset font size | `Ctrl+0` | `Cmd+0` |
| Insert tab / indent selected lines | `Tab` | `Tab` |
| Outdent current / selected lines | `Shift+Tab` | `Shift+Tab` |
| Toggle editor Tab-focus navigation | `Ctrl+M` | `Alt+Shift+M` |

Tabs are literal characters displayed at four-column stops. A selection ending
at the next line's start excludes that line; Shift+Tab removes one leading tab
or up to four leading spaces. Each operation is one undo step.
For temporary focus navigation, press `Escape`, then `Tab` within two seconds.
Multi-cursor and column selections are left unchanged with an explicit notice;
switch to a single cursor or normal selection before using Tab to edit.

Bold works in unsaved notes and already-saved text files. It requires one
nonempty, single-line selection with non-whitespace endpoints; invoking it again
on the bold text removes the formatting. Supported `**` delimiters are hidden
in the editor, but remain in the underlying text for saving, copying, recovery
and searching. Other existing Markdown formatting, code, ambiguous marker
boundaries, and multi/column selections are not rewritten.

Saving as `.md` or `.markdown` preserves Markdown formatting without a warning.
For other extensions, Save, Save As, Save Copy, Save All and save-on-close show
**Formatting cannot be saved** before writing formatted text. **Cancel** leaves
the file and note unchanged; **Save anyway** writes literal Markdown markers
such as `**text**`, not rich-text formatting. Plain, unformatted text needs no
warning. Files with 1,000,000 or more characters or a line longer than 20,000
characters show a notice and disable Bold editing/preview to preserve large-file
responsiveness; their text is retained.

Bulleted List and Numbered List work in any editable note. By default they add
`- ` or sequential `1. `, `2. ` markers after existing indentation, leaving blank selected
lines unchanged and excluding a selection's final line if it ends at that line's
start. Repeating the same style removes existing markers. Mixed list/plain
lines, mixed bullet/numbered lists and unsupported markers disable the command
rather than duplicating markers. On an empty current line, the button inserts an
initial marker. Each action is one undo step.

Right-click **Bulleted List** to choose **Dash** (`-`), **Circle** (`○`) or
**Check** (`✓`, a checkmark, not an interactive checkbox). Right-click
**Numbered List** to choose **Numbers** (`1.`, `2.`), **Alphabets** (`a.`, `b.`)
or **Roman numerals** (`i.`, `ii.`). Choosing a style immediately applies it to
the current/selected lines or replaces existing markers within the same list
type; numbering restarts at the first item. Choosing the already selected style
applies it rather than removing the list. Each button remembers its choice for
later clicks and Format-menu commands during the current app session.
Use **Shift+F10** or the context-menu key on a focused button to open its menu,
arrow keys/Home/End to navigate, Enter/Space to choose, and Escape to cancel.

Enter at the end of a nonempty item repeats its indentation and bullet marker
or increments its numeric, alphabetic (`z.` becomes `aa.`) or Roman marker,
without renumbering later items. Choose Alphabets or Roman numerals before
continuing ambiguous letter markers such as `i.` in plain text. Enter on an empty
item removes the marker and retains indentation. Continuation does not intercept
mid-line Enter, selections, multiple cursors, column mode or IME composition.
Fenced code is protected from both list commands and continuation. List-only
notes save as ordinary text without the Bold-formatting warning.

Bold, Bulleted List and Numbered List stay visible together between Redo and
Find, with availability shared by the toolbar and Format menu. Windows uses
icon-only toolbar buttons below 1,100 CSS pixels to keep every command visible;
macOS always uses icons. Each icon has an accessible name and tooltip.

### English autocorrect

**English autocorrect** is on by default, including when upgrading older settings.
Its checkbox in **Preferences > Theme** explains that it changes typed text;
turning it off persists across restarts. It applies only to untitled notes and
`.txt`, `.md` and `.markdown` files (case-insensitive). Save As, rename, restored
tabs and preference changes update eligibility without changing existing text.

Type a known typo such as `teh` and a space to get `the `. Lowercase, Title Case
and UPPERCASE are preserved; mixed case and unknown words stay unchanged.
Spaces, Tab, Enter (including list continuation) and unambiguous punctuation
commit a correction. Periods and quotes wait for a following clear boundary,
so domains, email addresses and contractions are not prematurely rewritten.
One **Undo** restores the typed typo while keeping the space/punctuation/newline;
it is not immediately corrected again.

Opening files, pasting, search/replace, programmatic edits, IME composition,
multiple cursors and column selection do not autocorrect. Adding a boundary
after a pre-existing or pasted typo does not change it. Markdown code,
destinations and raw HTML are protected, including unfinished delimiters as
you type. Code-oriented and unrecognized file types remain untouched.

The exact [bundled typo mapping](shared/english-autocorrect.json) contains 1,000
user-supplied correction pairs, including the original Vyas entries, and retains
the project's [MIT license](LICENSE) metadata. The loader accepts at most 4,096
entries and validates every pair before enabling corrections.
Correction waits for saved preferences to load, so a saved off choice is
respected even during startup. The mapping loads locally without blocking typing; no note text or correction query
leaves the device. A loading notice explains when correction is not ready.
Missing or invalid data produces an actionable error and leaves typing unchanged;
disable the preference or reinstall Vyas to restore the bundled data. This is
not comprehensive spell-checking: underlines, suggestions, custom dictionaries
and grammar correction are not included.

See **Preferences > Keyboard Shortcuts** for the full list and platform-specific
details. Shortcuts can behave differently when a dialog or text field has focus.

### File-type syntax highlighting

**Syntax highlighting** is on by default and can be disabled in
**Preferences > Theme**. It colors text without rewriting it, changing line
endings, marking files dirty or adding undo steps. Both explicit themes and
the System theme have contrast-tested colors, including over search and
selection backgrounds. Bold preview and Markdown-aware list/autocorrect
protections work independently of this switch.

![PowerShell syntax highlighting in Dark mode, with line numbers, colored keywords, variables and strings, and the resolved language in the status bar](docs/screenshots/syntax-dark.png)

All 84 programming, scripting, SQL, build/installer, web, structured-data and configuration groups in
[file-types.json](shared/file-types.json) are included. The
[language registry](src/editor/syntax.ts) maps their extensions directly from
that catalog, including less-common languages such as Ada, BaanC, Csound,
ESCRIPT, Gui4Cli, Hollywood, KiXtart, MMIXAL, OScript and REBOL.
Markdown, HTML, CSS, JSON/JSON5, XML/SVG, YAML, INI/properties/registry,
ASN.1, cron, Spice, resource files, TeX/LaTeX, txt2tags, diff and CSV/TSV
are also colored. Plain text, unknown types, S-Record, Intel/Tektronix HEX
and ASCII-art formats remain uncolored.

The file dialogs explicitly list **PowerShell script** (`.ps1`, `.psm1`),
**Shell / Bash / Zsh script** (`.sh`, `.bash`, `.zsh` and startup files such
as `.bashrc`, `.bash_profile`, `.profile` and `.zshrc`) and
**Batch / CMD script** (`.bat`, `.cmd`).

Detection uses the filename/extension, case-insensitively, never file contents.
`.m` means **MATLAB**; `.mm` means Objective-C/Objective-C++.
`.tsx` supports TypeScript with JSX, `.vbs` uses VBScript, and `.pyw` uses
Python. `Makefile`, `GNUmakefile` and `CMakeLists.txt` are recognized by name;
the latter is also excluded from English autocorrect despite its `.txt` suffix.
Untitled and unsupported files show **Plain text** until saved with a
recognized name. Open, Save As, rename, recovery and tab switching update
each document independently. Status also identifies coloring-off, loading,
unavailable and paused states rather than claiming coloring is active.

CodeMirror's maintained JavaScript/TypeScript/PHP grammars and legacy language
modes are bundled locally. MATLAB uses the MATLAB-compatible Octave mode,
and Assembly uses the GNU assembler mode. The less-common languages without
a bundled upstream mode have project-owned lexical coloring of common
keywords, strings, numbers, comments and operators, not a validating grammar.
JSON5 uses JSON-compatible lexical coloring; cron uses shell tokenization.

Native prototype hardening stays enabled. `npm ci` applies the checked-in
[legacy-mode compatibility patch](patches/@codemirror+legacy-modes+6.5.5.patch)
to four keyword dictionaries that otherwise fail on the inherited read-only
`constructor` property. The dependency is pinned while this patch is needed;
dependency upgrades must regenerate/remove it and rerun the browser matrix,
which also freezes `Object.prototype` to match Tauri.
JSP and ASP color embedded script blocks, leaving their surrounding markup
uncolored. Highlighting is not semantic analysis, compilation or a promise to
recognize every dialect or language feature.

Languages load locally when first needed, without blocking editing. A failed
load shows an actionable error and leaves the file editable without coloring;
disable the preference or reinstall to restore the bundled modules. No network
service is used. At **1,000,000 characters or more**, or with a line longer than
**20,000 characters**, coloring pauses with an explicit notice and resumes
after the document shrinks below both limits. Existing long-line wrap protection
remains in effect. Read-only comparison panes retain their existing diff-only
presentation.

## Know the current limits

- Vyas stores **plain text**, with a Markdown-backed bold display; it does not
  write rich-text formats such as RTF or DOCX.
- Drafts are cached as **unencrypted plaintext** when caching is enabled, and
  recovery is best-effort.
- Sessions are capped at 50 tabs. UTF-32 and additional OEM code pages are
  backlog items, and the macOS ANSI policy is provisional.
- Very long lines may disable word wrapping; the app shows a warning.
- Find in Files and other v2 items are tracked in the
  [roadmap](docs/notepad-app-tauri-implementation-roadmap.md), not shipped.
- Signing, notarization, clean-machine installation checks, and native
  assistive-technology testing are pending. See the [roadmap](docs/notepad-app-tauri-implementation-roadmap.md).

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

## Help and documentation

| Looking for… | Start here |
| --- | --- |
| A bug report or feature request | [GitHub issues](https://github.com/code-by-debanjan/vyas-notetaker/issues) |
| Product and interface direction | [Design](docs/Design.md) |
| Architecture and behaviour | [Technical specification](docs/notepad-app-tauri-technical-spec.md) |
| Milestones and acceptance criteria | [Implementation roadmap](docs/notepad-app-tauri-implementation-roadmap.md) |
| Release status and process | [Release preparation](docs/release-preparation.md) |
| Security guidance and reporting | [Security policy](Security.md) |
| Project licence | [MIT licence](LICENSE) |

Dependencies retain their own licences; packaging generates third-party notices
for distribution.

---

## For developers

### Technology stack

| Layer | Technology |
| --- | --- |
| Desktop application | **Tauri 2**, using the operating system's WebView; **WebView2** on Windows. |
| User interface | **React 19** and **TypeScript 6**. |
| Native layer | **Rust (2024 edition)** for local files, encodings, sessions, recovery and OS integration. |
| Text editor | **CodeMirror 6** for editing, line-number gutters, selections, history and search decorations. |
| Syntax highlighting | **Lezer** parsers, CodeMirror language packages and bundled legacy/custom lexical modes. |
| State management | **Zustand 5**. |
| Styling and icons | **CSS variables** for Light/Dark/System themes; **Lucide React** icons. |
| Local storage | Local text files and JSON settings/session metadata, with optional plaintext draft caching; **no cloud backend or database server**. |
| Build tooling | **Vite 8**, **npm** and **Cargo**. |
| Tests | **Vitest 4**, **Playwright** and Rust's built-in test runner. |
| CI and packaging | **GitHub Actions** and the **Tauri CLI** for platform packages. |

Dependency declarations are in [package.json](package.json) and
[Cargo.toml](src-tauri/Cargo.toml). The desktop frontend talks to Rust through
Tauri commands; everyday editing does not require a separate backend service.

<details>
<summary><strong>Set up, run, and test locally</strong></summary>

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
| `npm run test:e2e` | Run the Playwright UI regression suite against a fake native backend (first run: `npx playwright install chromium`). |
| `npm run test:regression` | Run unit tests, then the UI regression suite. |
| `pwsh powershell-scripts/run-regression.ps1` | Type-check, then run unit, UI regression, and Rust tests (`-SkipRust`, `-Grep <pattern>`). |
| `cargo test --locked --manifest-path src-tauri/Cargo.toml` | Run native Rust tests. |
| `npm run notices` | Generate third-party notices. |
| `npm run package:windows` | Validate and build local Windows packages. |
| `npm run package:linux` | Validate and build local Linux packages. |
| `npm run package:macos` | Validate and build local macOS packages on macOS. |

Local packaging builds the frontend, runs native tests and dependency audits,
generates notices, builds host installers,
and writes SHA-256 checksums under `src-tauri/target/release/bundle`.
Install the required audit tools, including `cargo-audit`, before packaging.
Unsigned local builds are development artifacts, not production certification.

On Windows and macOS, the [PowerShell helpers](powershell-scripts/) check
prerequisites, start the app, and build local packages. On macOS, run them with
PowerShell 7 (`pwsh`); the prerequisite checker installs it with Homebrew
(`brew install --cask powershell`) when it is missing.

```powershell
.\powershell-scripts\prerequisites.ps1
.\powershell-scripts\run-app.ps1
.\powershell-scripts\build-app.ps1
```

Run `npm ci` first. The build helper also requires `cargo-audit`, prompts for a
version (or accepts `-Version 1.2.3`), and synchronizes the project version
files. On Windows it writes unsigned installers, a portable ZIP, and checksums
under `artifacts\vyas-notetaker_<version>`; on macOS it writes an unsigned DMG
and checksums to the same folder. It refuses to overwrite an existing output
folder. On Windows, the prerequisite checker does not install software.
macOS builds are not signed or notarized, and they have not been verified on a
clean Mac.

The manually run **CI (Windows)** workflow builds and audits the frontend and
native dependencies, runs Rust tests, and uploads unsigned Windows packages and
checksums as a workflow artifact. Enter a `major.minor.patch` version without a
`v` prefix. Version changes are confined to the workflow checkout; CI does not
publish a release.

Most JavaScript tests are local and excluded from version control. The theme
defaults, Tab-editing, Bold, list-editing, autocorrect, syntax-highlighting and
file-type unit tests and the UI regression suite are tracked. Windows CI runs
these regression checks, including line-number UI coverage, on a clean checkout.

</details>

<details>
<summary><strong>Publish a GitHub release</strong></summary>

1. Open **Actions > Build and Release > Run workflow** on the default branch.
2. Enter a required `major.minor.patch` version **without** a `v` prefix.
3. Choose whether to publish a prerelease; this is enabled by default.
4. Wait for the Windows and Linux jobs to succeed.

The workflow synchronizes npm, Cargo, Tauri, and lockfile versions. When they
change, it commits the bump to a `release/v<version>` branch (the default
branch only accepts pull requests) and builds that exact commit. It then tags
and publishes only after both builds pass. Existing tags are rejected.
MSI version limits apply: major/minor at most 255 and patch at most 65535.

Assets include Windows installers, real WiX symbols and portable ZIP; Linux
packages and portable TAR.GZ; source ZIP/TAR.GZ; and `SHA256SUMS.txt`.
Ordinary pushes, pull requests, and tag pushes do **not** trigger builds.
After publishing, merge the `release/v<version>` branch into the default branch
through a pull request; the run summary links to it.

No signing keys or personal access tokens are required for the default workflow.
Artifacts remain unsigned; signing, notarization, licence review, and
clean-machine/platform QA are separate release gates.

</details>

## Licence

Vyas Notetaker is released under the **[MIT licence](LICENSE)**.

Built with **Tauri 2 · Rust · React · TypeScript · CodeMirror 6**.

---

<div align="center">

**A little space to think clearly.**

[Get Vyas Notetaker](https://github.com/code-by-debanjan/vyas-notetaker/releases) ·
[Share feedback](https://github.com/code-by-debanjan/vyas-notetaker/issues)

</div>
