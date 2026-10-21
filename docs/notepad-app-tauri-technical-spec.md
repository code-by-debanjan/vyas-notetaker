# Vyas Notetaker — Technical Specification (Tauri / Rust)

**Platform:** Tauri 2 (Rust core + system WebView), Windows & macOS desktop targets
**Doc version:** 2.0 (rewrite of Flutter spec v1.1)
**Status:** Implemented development milestones through v1 packaging preparation;
cross-platform/release acceptance and owner decisions remain open (see §8).

---

## 0. What changed from the Flutter spec

The **feature set is unchanged** (File / Edit / Search / Format / Encoding / Tools / Preferences, tabs, compare, sessions, tab restore). What changes is who owns what, and a few things get easier or harder.

| Area                              | Flutter spec                                                                                   | Tauri spec                                                                                                                                                                                            |
| --------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Menu bar                          | `MenuBar` (Windows, drawn by app) vs `PlatformMenuBar` (macOS) — two widgets, one shared model | **One native menu** built in Rust (`tauri::menu`, powered by `muda`). Windows gets a real Win32 menu bar under the title bar; macOS gets the global top-of-screen bar. No split, no duplication risk. |
| Editor                            | `TextField` + possible custom rope editor                                                      | **CodeMirror 6** in the WebView — virtualized rendering, per-state undo history, word wrap, and rectangular selection are built in                                                                    |
| Column-mode select                | Descoped (needs custom editor)                                                                 | **Re-opened** — CodeMirror supports multi-range/rectangular selection, so this drops from "multi-scenario effort" to small–medium (see Scenario 26, §8 Q9)                                            |
| File I/O, encoding, trash, diff   | Dart services + packages                                                                       | **Rust commands** (`encoding_rs`, `trash`, `similar`, etc.) — runs off the UI thread by default                                                                                                       |
| Window chrome                     | Custom Windows title bar (`bitsdojo_window`)                                                   | **Native title bar on both OSes** (recommended — see §3.11 for why)                                                                                                                                   |
| Radio-dot marker in Encoding menu | Radio-style dot                                                                                | Native menus here only support **check items** → checkmark instead of dot (§3.8)                                                                                                                      |
| State                             | Riverpod                                                                                       | Zustand (or equivalent) in the frontend; Rust is stateless except menu registry + persistence                                                                                                         |
| Persistence                       | `shared_preferences`                                                                           | JSON files in the OS app-data dir, written atomically by Rust                                                                                                                                         |
| Window size/position memory       | v2 stretch                                                                                     | **v1** — one plugin (`tauri-plugin-window-state`)                                                                                                                                                     |
| Untitled-tab recovery (Q23)       | Open question                                                                                  | Recommended **yes** — cheap with a Rust-owned drafts folder (§3.12)                                                                                                                                   |

---

## 1. Overview

A lightweight, native-feeling notepad named **Vyas Notetaker**: multiple files in tabs, a toolbar with clipboard/undo/search actions, and **OS-native menus** (File, Edit, Search, View, Format, Encoding, Tools, Preferences, Help). Two UI mockups remain the visual reference:

- `notepad_app_ui_design` — Windows layout (title bar, menu row, labeled toolbar buttons)
- `notepad_app_ui_design_macos` — macOS layout (traffic lights, icon-only toolbar, pill-style tabs)

~95% of logic is shared; platform differences are limited to menu _content placement_, toolbar styling, shortcut modifiers, and a handful of OS integrations behind `#[cfg]` in Rust.

---

## 2. Architecture

### 2.1 Process model

```
┌───────────────────────── Rust core (src-tauri) ─────────────────────────┐
│  Native menu (muda)   Commands: file I/O, encoding, trash, reveal,      │
│  + id→item registry   rename, diff, print-now, sessions, persistence    │
│  Window events (close-requested), single-instance, file-open events     │
└──────────────▲───────────────────────────────────────┬──────────────────┘
   menu://command │ (events)              invoke() (typed IPC) │
┌──────────────┴───────────────────────────────────────▼──────────────────┐
│  WebView frontend (React + TypeScript + CodeMirror 6)                    │
│  Command registry · document store · editor · tabs · toolbar · dialogs   │
└──────────────────────────────────────────────────────────────────────────┘
```

**Ownership rules**

- **Document text lives in the frontend** (CodeMirror state is the source of truth while editing). Rust never holds editable content.
- **Rust owns anything that touches the OS**: disk, encodings, trash, reveal-in-folder, printing-now, app-data persistence, native menu.
- **Every user action is a named command** (`file.save`, `edit.copy`, `search.findNext`…). The native menu, toolbar buttons, and keyboard shortcuts all dispatch the same command id to one frontend registry — this is the "single source of truth, no duplicated handlers" requirement from the Flutter spec, enforced structurally.

### 2.2 Native menu flow

1. `menu/spec.rs` defines the menu tree once (ids, labels, accelerators, checkable?, submenus).
2. `menu/build.rs` turns it into a `tauri::menu::Menu` and attaches it app-wide; Tauri renders it natively per OS. Platform differences (macOS app menu, Windows About placement) are `#[cfg(target_os)]` branches _inside the spec_, not separate widgets.
3. A menu click → Rust `on_menu_event` → `emit("menu://command", id)` → frontend `commands.run(id)`.
4. Enabled/checked state flows the other way: whenever relevant frontend state changes (active doc dirty? has path? selection? undo depth? word wrap? encoding?), the frontend calls `set_menu_state(patch)`; Rust updates items via an **id→item registry it keeps itself** (don't depend on tree lookups for nested items).

```rust
// menu/spec.rs (sketch)
let file = SubmenuBuilder::new(app, "File")
    .item(&MenuItemBuilder::with_id("file.new", "New").accelerator("CmdOrCtrl+N").build(app)?)
    .item(&MenuItemBuilder::with_id("file.open", "Open...").accelerator("CmdOrCtrl+O").build(app)?)
    .separator()
    .item(&MenuItemBuilder::with_id("file.save", "Save").accelerator("CmdOrCtrl+S").build(app)?)
    .build()?;
let wrap = CheckMenuItemBuilder::with_id("format.wordWrap", "Word Wrap").checked(false).build(app)?;
```

### 2.3 Single source for shortcuts

`shared/shortcuts.json` defines, per command id: `{ win, mac, secondary: [...] }`. Three consumers read it:

- Rust menu builder → the **primary** accelerator shown/bound on the native menu item
- Frontend keymap → **secondary** shortcuts (e.g. `Shift+Del`, `Ctrl+Ins`, `Alt+Backspace`), since a menu item holds only one accelerator
- Preferences → Keyboard Shortcuts view → renders the table for the current OS

A shortcut is bound in exactly one place. Editing keys that are inherently editor-local (typing, arrows, Home/End) stay in CodeMirror's keymap. **Risk:** shortcuts like `Ctrl/Cmd+C/V/X/Z/A` are both menu accelerators and editor keys — see Spike S1 in §7.

### 2.4 IPC & security

- All disk access goes through **our own Rust commands**. The webview is granted **no `fs:*` permissions** and no broad shell access; capabilities allow only our commands plus `dialog`, `opener`, `window-state`, `clipboard-manager`, `os`.
- Strict CSP; all frontend assets bundled (no remote content).
- Large payloads (5 MB documents): return file contents via `tauri::ipc::Response` (raw bytes) rather than JSON-serialising huge strings; accept saves via a raw-body request.
- Generate TypeScript bindings from Rust command signatures (`tauri-specta`, recommended) so the IPC layer is typed end to end.

---

## 3. Feature Specification

### 3.1 File & tab management

**Tab behavior** — unchanged from the Flutter spec: multiple tabs (horizontal scroll on overflow), `+` button / `Cmd/Ctrl+T` for new, `x` / `Cmd/Ctrl+W` to close with Save / Don't Save / Cancel prompt, dot indicator replaces `x` when dirty, drag-to-reorder, `Cmd/Ctrl+Shift+]`/`[` or `Ctrl+Tab` to cycle. Tabs are web-rendered (CSS), drag-reorder via `@dnd-kit` (or HTML5 DnD).

**File menu** (native)

| Item                                 | Shortcut (Win / Mac)           | Behavior & implementation                                                                 |
| ------------------------------------ | ------------------------------ | ----------------------------------------------------------------------------------------- |
| New                                  | `Ctrl+N` / `Cmd+N`             | Blank "Untitled" tab                                                                      |
| Open...                              | `Ctrl+O` / `Cmd+O`             | `plugin-dialog` open, **All types** default, any extension (see §3.1.1); Rust `read_file` |
| Open Containing Folder               | —                              | `opener.revealItemInDir(path)`; disabled if untitled                                      |
| Open in Default Viewer               | —                              | `opener.openPath(path)`; disabled if untitled                                             |
| Open Folder as Workspace...          | —                              | **v2** (needs file-tree panel)                                                            |
| Reload from Disk                     | `Ctrl+R` / `Cmd+R`             | Rust `read_file` again; confirm if dirty                                                  |
| Save                                 | `Ctrl+S` / `Cmd+S`             | Rust `write_file` (atomic: temp file + rename); untitled → Save As                        |
| Save As...                           | `Ctrl+Alt+S` / `Cmd+Opt+S`     | `plugin-dialog` save with type filters; rebinds tab to new path                           |
| Save a Copy As...                    | —                              | Same dialog; writes copy, tab stays bound to original                                     |
| Save All                             | `Ctrl+Shift+S` / `Cmd+Shift+S` | Saves every dirty tab; untitled ones prompt in sequence                                   |
| Rename...                            | —                              | Rust `rename_file` (same directory, validated name); disabled if untitled                 |
| Close / Close All / Close Multiple ▸ | `Ctrl+W` / `Ctrl+Shift+W`      | Close Others, to Right/Left, Unmodified; **one batched prompt** for dirty tabs            |
| Move to Recycle Bin / Trash          | —                              | `trash` crate; confirmation dialog; **label adapts per OS** (set at menu build time)      |
| Load Session... / Save Session...    | —                              | See §3.12                                                                                 |
| Print... / Print Now                 | `Ctrl+P` / `Cmd+P`             | See §3.14                                                                                 |
| About Vyas                           | —                              | Windows: under File (per reference). macOS: native app menu (§3.10)                       |

Items needing a real path (Open Containing Folder, Open in Default Viewer, Rename, Move to Recycle Bin) are **disabled, not hidden**, for untitled docs — driven by `set_menu_state`.

#### 3.1.1 Open/Save any file type

Behavior is identical to the Flutter spec: any file is read/written as plain text; the type filter is browsing convenience only; **All types** is default and always listed first; no per-type behavior in v1; encoding is independent of file type. Filters are built from Appendix A as `{ name, extensions[] }` entries for `plugin-dialog`; the "All types" entry uses `*`.

**About box** — Windows: a small modal (web) with icon, "Vyas Notetaker", version from `getVersion()` (`@tauri-apps/api/app`, sourced from `tauri.conf.json` — never hardcoded), copyright line (text TBC, Q15), `Esc`/OK to close. macOS: the **native About panel** via the predefined About menu item with `AboutMetadata` (name, version, copyright, icon).

### 3.2 Toolbar & Edit menu

**Toolbar** (web-rendered, one component; `platform` prop switches labeled vs icon-only):

| Icon        | Command                   | Shortcut                                           | Notes                                                                                                                                                       |
| ----------- | ------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New         | `file.new`                | `Ctrl/Cmd+N`                                       |                                                                                                                                                             |
| Save        | `file.save`               | `Ctrl/Cmd+S`                                       |                                                                                                                                                             |
| Cut / Copy  | `edit.cut` / `edit.copy`  | `Ctrl/Cmd+X` / `C`                                 | Disabled when selection is empty                                                                                                                            |
| Paste       | `edit.paste`              | `Ctrl/Cmd+V`                                       | Disabled when clipboard has no text. The web has no clipboard-change event: re-check on window focus and after in-app copy/cut (`clipboard-manager` plugin) |
| Undo / Redo | `edit.undo` / `edit.redo` | `Ctrl+Z` / `Ctrl+Y` (Mac: `Cmd+Z` / `Cmd+Shift+Z`) | Per-document history — see below                                                                                                                            |
| Search      | `search.find`             | `Ctrl/Cmd+F`                                       | See §3.5                                                                                                                                                    |

**Edit menu** (native; same commands as toolbar)

| Item                            | Shortcut                                                        | Notes                                                                                                             |
| ------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Undo / Redo                     | `Ctrl+Z` or `Alt+Backspace` / `Ctrl+Y` or `Ctrl+Shift+Z`        | Greyed when stack empty (`undoDepth`/`redoDepth` from CodeMirror history)                                         |
| Cut / Copy / Paste              | `Ctrl+X`/`Shift+Del`, `Ctrl+C`/`Ctrl+Ins`, `Ctrl+V`/`Shift+Ins` | Secondary shortcuts via frontend keymap                                                                           |
| Delete                          | `Del`                                                           | Deletes selection, clipboard untouched                                                                            |
| Select All                      | `Ctrl+A`                                                        |                                                                                                                   |
| Begin/End Select                | `Ctrl+Shift+B`                                                  | Custom CodeMirror command + state field holding the anchor; moving the cursor extends selection until toggled off |
| Begin/End Select in Column Mode | `Alt+Shift+B`                                                   | **Now feasible** — see §3.3 and Q9                                                                                |
| Insert ▸                        | —                                                               | **Proposed** (unconfirmed, Q8): Date/Time (short), Date/Time (long)                                               |
| Copy to Clipboard ▸             | —                                                               | **Proposed** (unconfirmed, Q8): Full Path, File Name, Directory Path; disabled if untitled                        |

**Undo/redo:** one CodeMirror `EditorState` per tab, each with its own `history()`. Switching tabs swaps the state into the view, so history is automatically per-document. There is no separate undo service.

### 3.3 Editor

- **CodeMirror 6**, monospace font, no language modes in v1 (plain text only).
- Word wrap = `EditorView.lineWrapping` in a `Compartment` (toggle without rebuilding state).
- Font size = a CSS variable on the editor root; Increase/Decrease/Reset step it, and the status bar zoom % reads the same value.
- Selection color uses the accent token; standard OS gestures (double-click word, triple-click line, drag) come from CodeMirror.
- Rectangular selection: CodeMirror's `rectangularSelection()` + `crosshairCursor()` give Alt+drag block selection and multi-line simultaneous editing. The keyboard-driven `Alt+Shift+B` mode needs a small custom command that derives per-line ranges from (anchor, cursor).
- **Large files:** CodeMirror renders only the visible viewport, so multi-MB files are fine. The known weak spot is **extremely long single lines** (e.g. minified JSON) with wrapping off or on — test explicitly in Scenario 25.
- **Line endings:** detect CRLF/LF/CR on open, edit as `\n` internally (`EditorState.lineSeparator`), and **preserve the original on save**. (Not in the Flutter spec; cheap here and prevents silent whole-file diffs. Status bar shows it. See Q24.)

### 3.4 Format menu

| Item                                  | Shortcut | Details                                                              |
| ------------------------------------- | -------- | -------------------------------------------------------------------- |
| Word Wrap                             | —        | `CheckMenuItem`; default TBC (Q20)                                   |
| Increase Font / Decrease Font / Reset | —        | Proposed `Ctrl/Cmd+=`, `Ctrl/Cmd+-`, `Ctrl/Cmd+0` (unconfirmed, Q20) |

App-wide vs per-document scope and font persistence remain open (Q21, Q22). Default assumption: app-wide, held in the settings store.

### 3.5 Search

**Search menu** — same items and shortcuts as the Flutter spec (Find…, Find in Files… _(v2)_, Find Next/Previous, Select and Find Next/Previous, Find (Volatile) Next/Previous, Replace…, Incremental Search).

**Find and Replace dialog** — same options and defaults as the Flutter spec (Backward direction, Match whole word, Match case, Wrap around; Normal / Extended / Regular expression modes; ". matches newline" enabled only in Regex mode).

**Implementation changes**

- The search engine is our own pure TypeScript module (`search/searchEngine.ts`), not CodeMirror's `SearchQuery`, so Extended mode, volatile search, and ". matches newline" are fully under our control and unit-testable. CodeMirror is used only for **highlighting** (decorations) and moving the selection.
- Extended mode: translate `\n \r \t \0 \xHH` to literals, then run as a literal search.
- Regex mode uses **JavaScript `RegExp`** (flags `g`, `m`, plus `s` for ". matches newline", `i` when Match case is off). Note this differs from the Rust `regex` crate: JS supports lookaround and backreferences; syntax is otherwise close.
- State (term, options, matches, active index, history) lives in one `search` store shared by the inline bar, the dialog, and all Find Next/Previous variants. Volatile variants pass `{ volatile: true }` and skip writing the term/history.
- Very large documents: scan in chunks and yield between them so highlighting never blocks typing.
- `Ctrl+F` mapping still needs confirmation (Q11).

### 3.6 Compare (Tools menu)

Same picker (two tabs / tab + disk file / two disk files) and same view requirements (side-by-side, scroll-synced, add/remove/modify tints, next/previous change, change-count summary, read-only, closes without modifying sources).

**Implementation changes**

- Diff is computed in **Rust** with the `similar` crate (Myers, line-based) inside an async command (`spawn_blocking`), so even 5 MB inputs never block the UI. Returns a compact hunk list `{ tag, oldStart, oldLen, newStart, newLen }` plus counts. Adjacent delete+insert hunks are labelled **modified**.
- Open-tab inputs are sent as text from the frontend; disk inputs are sent as paths (Rust reads and decodes them).
- The view is two read-only CodeMirror instances with line decorations built from the hunk list and scroll sync. `@codemirror/merge` can be evaluated for rendering/alignment, but its built-in JS diff must **not** be used for large files.
- Compare state is its own store, separate from the documents store (compared files needn't be open tabs). Q19 (closing a compared tab) stays open.

### 3.7 Status bar

`Ln X, Col Y` · encoding (+ BOM marker) · line ending (CRLF/LF/CR) · document type (`Plain text`) · zoom %. Web-rendered; all values derive from the active document and the shared font-size state.

### 3.8 Encoding menu

Same two groups as the Flutter spec, with the semantics made precise for a system where text is always Unicode in memory:

| Group                                                                               | Meaning in this design                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Set as** (ANSI, UTF-8, UTF-8-BOM, UTF-16 BE BOM, UTF-16 LE BOM, Character sets ▸) | _Reinterpret_: re-read the **original bytes from disk** with the chosen encoding and replace the tab's text. Prompts first if the tab is dirty (edits would be discarded). On an untitled doc it simply sets the encoding used at save time.                                          |
| **Convert to …**                                                                    | _Re-encode_: the text stays as-is; the document's target encoding changes and the tab is marked dirty. Before applying, Rust `check_encodable(text, encoding)` reports characters that can't be represented (e.g. emoji → ANSI) so the user can cancel. Disk is untouched until Save. |

Implementation notes:

- `encoding_rs` implements the WHATWG encoding set (UTF-8/16, Windows-125x, Shift_JIS, EUC-JP, GBK, Big5, KOI8-R, ISO-8859-x, …). It does **not** cover UTF-32 or IBM/OEM code pages (CP437/850) — add `codepage`/`oem_cp` only if those are required (Q10). Detection on open: BOM sniff first, then `chardetng`, defaulting to UTF-8.
- **Lossy decode guard:** if bytes aren't valid in the chosen encoding, `encoding_rs` substitutes U+FFFD, and saving would permanently corrupt the file. Rust returns a `hadErrors` flag; the UI warns and blocks a silent save.
- **"ANSI"** = the Windows system ANSI code page on Windows (`GetACP`); macOS has no equivalent, so use `windows-1252` (Q25).
- **Check, not dot:** native menus here have check items only — the current encoding gets a **checkmark** (one at a time, enforced in code) instead of the reference image's radio dot.
- The status-bar encoding label and the menu checkmark read the same `document.encoding` field.

### 3.9 Preferences

- **Theme (System / Light / Dark):** frontend CSS variables switch on a `data-theme` attribute; additionally call the window API `setTheme(null | 'light' | 'dark')` so the native title bar and macOS menu follow. Persisted. In _System_ mode, listen for OS changes live. **Caveat:** the native Windows menu bar may not darken with the theme — see Spike S3.
- **Keyboard Shortcuts:** read-only, searchable list generated from `shared/shortcuts.json` for the current OS; grouped by menu. No remapping in v1.
- Presented as an in-app modal view (web) opened by the Preferences menu item.

### 3.10 Menu bar (native)

Top-level menus: File, Edit, Search, View, Format, Encoding, Tools, Preferences, Help. (Note: **View** and **Help** appear in the original top-level list but their contents were never specified — Q26.)

|                | Windows                                 | macOS                                                                                  |
| -------------- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| Rendered by    | OS (Win32 menu bar under the title bar) | OS (global menu bar)                                                                   |
| Extra app menu | —                                       | `Vyas Notetaker`: About, **Preferences… (`Cmd+,`)**, Services, Hide, Hide Others, Quit |
| Preferences    | Top-level menu                          | Moves into the app menu (resolves Q14 in favor of the platform convention)             |
| About Vyas     | File menu                               | App menu — native panel (resolves Q16 the same way)                                    |
| Window menu    | Optional                                | Standard Window menu (Minimize, Zoom) — add via Tauri's window submenu helper          |

Because there is one Tauri `Menu`, there is **no in-window row to accidentally duplicate** on macOS. macOS-only constraint: the global menu can contain only submenus at top level.

macOS shortcut mapping rule: `Ctrl` → `Cmd` by default (`CmdOrCtrl`); `Alt` → `Option`. Known conflicts to resolve in `shortcuts.json`: `Cmd+H` is system _Hide_ (so Replace needs another binding, proposed `Cmd+Opt+F`), `Cmd+R` and others to review (Q27).

### 3.11 Window chrome

|                             | Windows                                    | macOS                                                         |
| --------------------------- | ------------------------------------------ | ------------------------------------------------------------- |
| Title bar                   | **Native** (recommended)                   | **Native** — traffic lights top-left; toolbar sits just below |
| Menu                        | Native menu bar directly beneath title bar | Global menu bar                                               |
| Toolbar / tabs / status bar | Web-rendered                               | Web-rendered (icon-only toolbar, pill tabs)                   |

**Why native on Windows:** the Flutter spec's custom-drawn title bar (icon + name) conflicts with "menus are OS-native." A frameless Tauri window (`decorations: false`) means drawing your own minimize/maximize/close, and Windows 11 **Snap Layouts** on the maximize button are a known gap for frameless Tauri windows (workarounds exist as third-party plugins). It also adds risk to how the native menu attaches. Native title bar = least code, fully OS-correct. Cost: the Windows mockup's custom title bar can't be matched pixel-for-pixel (Q28). Note the Flutter spec contradicted itself here (§1 said native title bar, §2.11 said custom).

### 3.12 Persistence & settings

All stored under the OS app-data dir, written **atomically** (temp file + rename) by Rust.

| File                 | Contents                                                          | Scope                                           |
| -------------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| `settings.json`      | theme, word wrap, font size (if persisted — Q22)                  | v1                                              |
| `session.json`       | open tabs: path, encoding, active tab, cursor, scroll             | v1 (auto-restore on launch)                     |
| `drafts/<docId>.txt` | unsaved/untitled content, written debounced (~1 s after edit)     | v1 (recommended — resolves Q23; gives hot-exit) |
| window state         | size, position, maximized — `tauri-plugin-window-state`           | **v1** (was v2)                                 |
| `sessions/*.json`    | user-named sessions: `{ version: 1, tabs: [{ path, encoding }] }` | v1 (Load/Save Session; format confirms Q6)      |

- Restore runs before the window is shown to the user's input; **load only the active tab's content first** and hydrate others lazily to protect cold-start time.
- Restored tabs whose files have disappeared show a non-blocking "file missing" state rather than failing the launch.
- Auto-restore and named sessions never fight: Load Session _adds to / replaces_ the current tab set via the same `documents.openMany` action, and auto-restore simply snapshots whatever the tab set currently is.
- A dirty saved file with a draft restores the **draft** and marks the tab dirty.

### 3.13 Non-functional requirements

- Cold start under 1 s **including** tab restore (measure on both OSes; WebView startup is the main variable).
- No typing jank in files up to 5 MB.
- Full keyboard operability; screen-reader labels on all icon-only buttons; focus order.
- Installer size and memory are a reason to choose Tauri — record a baseline in Scenario 1 and track it.

### 3.14 Printing

- **Print...:** render the active document into a print-only stylesheet (`@media print`, monospace, wrapped) and call `window.print()`. Recent Tauri 2 versions route this correctly on macOS as well; **verify in Spike S2**.
- **Print Now (silent, default printer):** the WebView has **no silent-print API**. Needs an OS-specific Rust command (write a temp file and hand it to the system print mechanism — e.g. `lp`/`lpr` on macOS, the shell `print` verb on Windows). This is the riskiest File-menu item; behavior and fallback (Q7) must be decided early.

### 3.15 Tauri-specific additions (small, recommended)

| Addition                                   | Why                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `tauri-plugin-single-instance`             | Opening a file while the app runs adds a tab to the existing window instead of launching a second copy |
| Drag-and-drop files onto the window        | Opens them as tabs (`onDragDropEvent`)                                                                 |
| File association / "Open with"             | Handle launch args (Windows) and the macOS opened-file event                                           |
| External-change detection (`notify` crate) | Prompt "File changed on disk — reload?" — optional, v1.1                                               |

---

## 4. Folder Structure

```
vyas-notetaker/
├── package.json · vite.config.ts · tsconfig.json · index.html
├── shared/
│   └── shortcuts.json              # single source: commandId → { win, mac, secondary[] }
├── src/                            # frontend (React + TS)
│   ├── main.tsx · App.tsx
│   ├── commands/
│   │   ├── registry.ts             # commandId → handler; menu/toolbar/keymap all call this
│   │   └── handlers/               # file.ts, edit.ts, search.ts, format.ts, encoding.ts, tools.ts …
│   ├── state/                      # Zustand stores
│   │   ├── documents.ts            # tabs, active tab, dirty, encoding, EOL
│   │   ├── search.ts · compare.ts · settings.ts · ui.ts
│   │   └── menuSync.ts             # derives menu state → invoke('set_menu_state')
│   ├── editor/
│   │   ├── EditorHost.tsx          # one EditorView; swaps per-tab EditorState
│   │   ├── extensions/             # wrap.ts, font.ts, beginEndSelect.ts, columnSelect.ts, highlight.ts
│   │   └── keymap.ts               # secondary shortcuts from shortcuts.json
│   ├── search/
│   │   ├── searchEngine.ts         # pure, unit-tested (normal/extended/regex, volatile)
│   │   ├── FindBar.tsx             # Incremental Search
│   │   └── FindReplaceDialog.tsx
│   ├── workspace/
│   │   ├── Workspace.tsx · Toolbar.tsx · ToolbarButton.tsx
│   │   ├── tabs/ (TabBar.tsx, TabItem.tsx, UnsavedDot.tsx)
│   │   └── StatusBar.tsx
│   ├── compare/ (ComparePicker.tsx, CompareView.tsx)
│   ├── preferences/ (PreferencesDialog.tsx, ThemeSettings.tsx, ShortcutsView.tsx)
│   ├── dialogs/ (UnsavedChanges.tsx, FileError.tsx, About.tsx)
│   ├── platform/ (platform.ts, ipc.ts  ← generated bindings, theme.ts)
│   └── styles/ (tokens.css, light.css, dark.css, print.css)
├── src-tauri/
│   ├── Cargo.toml · tauri.conf.json · build.rs
│   ├── capabilities/default.json   # minimal permission set
│   ├── icons/
│   └── src/
│       ├── main.rs · lib.rs
│       ├── menu/ (spec.rs, build.rs, registry.rs, state.rs)
│       ├── commands/
│       │   ├── files.rs            # read_file, write_file, rename_file, trash_file
│       │   ├── encoding.rs         # detect, decode, encode, check_encodable
│       │   ├── compare.rs          # diff_texts, diff_files
│       │   ├── session.rs          # save/load named sessions
│       │   ├── print.rs            # print_now
│       │   └── persistence.rs      # settings, session.json, drafts
│       ├── encoding/ (charsets.rs)
│       └── error.rs                # serialisable AppError → file_error_dialog
├── tests/ (frontend unit: vitest) · src-tauri/tests (cargo test)
└── README.md
```

---

## 5. Suggested Crates & Packages

| Purpose                             | Choice                                                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell                           | `tauri` 2.x                                                                                                                                       |
| Native menu                         | `tauri::menu` (built on `muda`) — no extra dependency                                                                                             |
| Dialogs (open/save/message)         | `tauri-plugin-dialog`                                                                                                                             |
| Reveal in folder / open default app | `tauri-plugin-opener`                                                                                                                             |
| Clipboard                           | `tauri-plugin-clipboard-manager`                                                                                                                  |
| Window size/position memory         | `tauri-plugin-window-state`                                                                                                                       |
| Single instance                     | `tauri-plugin-single-instance`                                                                                                                    |
| OS/platform detection               | `tauri-plugin-os`                                                                                                                                 |
| Encodings                           | `encoding_rs`, `chardetng` (+ `codepage`/`oem_cp` if OEM pages needed)                                                                            |
| Trash / recycle bin                 | `trash`                                                                                                                                           |
| Diff                                | `similar`                                                                                                                                         |
| File watching (optional)            | `notify`                                                                                                                                          |
| Typed IPC                           | `tauri-specta`                                                                                                                                    |
| Serialization / errors              | `serde`, `serde_json`, `thiserror`                                                                                                                |
| Frontend framework                  | React 18 + TypeScript + Vite                                                                                                                      |
| Editor                              | `codemirror` 6 (`@codemirror/state`, `view`, `commands`)                                                                                          |
| Frontend state                      | `zustand`                                                                                                                                         |
| Tab drag-reorder                    | `@dnd-kit/core` + `sortable`                                                                                                                      |
| Tests                               | `vitest` (frontend), `cargo test` (Rust). E2E via `tauri-driver` works on Windows/Linux only, not macOS — macOS relies on unit tests + manual QA. |

---

## 6. Packaging & distribution (new)

- Windows: NSIS or MSI installer; requires the **WebView2 runtime** (bundled with Windows 11, may need the bootstrapper on Windows 10). Authenticode signing recommended.
- macOS: `.app` / `.dmg`; **code signing and notarization** required for a smooth install.
- Optional: `tauri-plugin-updater` for auto-update (out of v1 scope unless requested).

---

## 7. Risks & Spikes (do before committing to the estimate)

Implementation evidence and provisional fallback decisions for S1-S6 are recorded
in [implementation-progress.md](implementation-progress.md#scenario-0---feasibility).
The harness builds on Windows; native interactive and macOS sign-off remain open.

| #   | Spike                       | Question                                                                                                                                         | Fallback                                                                                                                     |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| S1  | Accelerators vs editor keys | Do menu accelerators for `Ctrl/Cmd+C/V/X/Z/Y/A` fire exactly once with the webview focused on both OSes (no double-handling, no swallowed keys)? | Show shortcut as label text only (`Copy\tCtrl+C`) and let CodeMirror own the key; menu click still dispatches the command    |
| S2  | `window.print()`            | Does printing the print-only stylesheet work correctly on Windows and macOS?                                                                     | Call `webview.print()` on macOS                                                                                              |
| S3  | Windows dark menu           | Does the native menu bar follow Dark theme on Windows 10/11?                                                                                     | Accept a light menu bar, or reconsider a custom in-window menu (breaks the "OS-native" requirement — needs stakeholder call) |
| S4  | Unsaved-changes dialog      | Can `plugin-dialog` show a native **Save / Don't Save / Cancel** (3-button) message with custom labels?                                          | Web modal styled to match                                                                                                    |
| S5  | Print Now                   | Reliable silent print path on both OSes                                                                                                          | Make Print Now open the dialog (Q7)                                                                                          |
| S6  | Long-line performance       | 5 MB single-line file in CodeMirror                                                                                                              | Warn + disable wrapping above a threshold                                                                                    |

---

## 8. Open Questions

Status key — **R** resolved/changed by the Tauri design · **C** carried over unchanged · **N** new.

### Implementation Defaults (Not Owner Approvals)

The implementation uses React 19/TypeScript/Zustand, native decorated windows,
shared command/shortcut metadata, grouped encoding check items and raw binary IPC.
Named sessions use user-chosen JSON files; recovery/drafts are separate app-data
files with active-first lazy hydration. Draft caching defaults on with an explicit
plaintext opt-out. LF/CRLF/CR are preserved; format settings are app-wide/persisted.
Ctrl+F opens the non-modal full panel; volatile/select searches preserve the stored
term/history. macOS Replace is Cmd+Opt+F, Preferences is Cmd+, and About is native.
Compare uses read-only snapshots under Tools; both column-selection paths are
implemented. Date/time insertion and path-copy implement the proposed Q8 contents;
the filter catalog includes CSV/TSV. About copyright comes from the repository license.

Print Now currently opens the print dialog (provisional fallback, not silent
printing). macOS ANSI uses Windows-1252; Windows ANSI uses GetACP-supported codecs.
The macOS packaging floor is provisionally 14.0; OS/WebView security policy needs
owner review. Windows native-menu coloring is not replaced by a web menu.
These choices do not silently resolve stakeholder/security questions below.

The roadmap's v2 items remain gated backlog. Local unsigned Windows installers
were built, but signing/notarization, macOS/clean-machine QA, license review and
CI-only release artifacts are **not complete**. CI remains explicitly disabled.
See [implementation-progress.md](implementation-progress.md),
[platform-qa.md](platform-qa.md) and [release-preparation.md](release-preparation.md).

| #   | Status           | Question                                                                                                                              |
| --- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **N**            | Confirm frontend stack: React + TS + Zustand (recommended) vs Svelte/Vue/Solid. CodeMirror 6 is framework-agnostic.                   |
| 2   | **R**            | Session restore is v1 (spec 3.12).                                                                                                    |
| 3   | C                | Minimum OS versions (Tauri 2 minimum macOS and Windows/WebView2 availability) — confirm against current Tauri docs before committing. |
| 4   | C                | Linux: Tauri supports it, so scaffolding it later is cheap — confirm intent.                                                          |
| 5   | C                | "Open Folder as Workspace" v1 or v2 (file-tree panel).                                                                                |
| 6   | C                | Session file format — proposed JSON in §3.12; confirm default folder.                                                                 |
| 7   | C                | **Print Now** semantics — silent default printer is not natively supported (§3.14); decide acceptable fallback.                       |
| 8   | C                | Edit ▸ Insert / Copy to Clipboard contents — proposals in §3.2.                                                                       |
| 9   | **R→reopened**   | **Column mode** was descoped because Flutter's `TextField` can't do it; CodeMirror can. Recommend promoting to v1 or v1.1.            |
| 10  | C                | Character sets list — `encoding_rs` set is the proposed base; need UTF-32 / OEM pages?                                                |
| 11  | C                | `Ctrl+F`: full dialog or inline bar?                                                                                                  |
| 12  | C                | Find in Files v1/v2 (depends on #5).                                                                                                  |
| 13  | C                | Volatile search semantics.                                                                                                            |
| 14  | **R**            | Preferences placement on macOS → app menu, `Cmd+,` (proposed). Confirm.                                                               |
| 15  | C                | About copyright text and optional links.                                                                                              |
| 16  | **R**            | About placement on macOS → app menu native panel (proposed). Confirm.                                                                 |
| 17  | **R (proposed)** | Extension mappings drafted in Appendix A — confirm; CSV entry still needed.                                                           |
| 18  | C                | Compare under a new Tools menu?                                                                                                       |
| 19  | C                | Closing a tab that's being compared.                                                                                                  |
| 20  | C                | Format-menu shortcuts and Word Wrap default.                                                                                          |
| 21  | C                | Word wrap / font: app-wide vs per-document.                                                                                           |
| 22  | C                | Persist font size across restarts.                                                                                                    |
| 23  | **R (proposed)** | Cache untitled content via `drafts/` (§3.12). Confirm.                                                                                |
| 24  | **N**            | Preserve original line endings on save (proposed yes) and show EOL in status bar?                                                     |
| 25  | **N**            | "ANSI" on macOS: treat as `windows-1252`?                                                                                             |
| 26  | **N**            | Contents of the **View** and **Help** menus (listed in the original but never defined).                                               |
| 27  | **N**            | macOS shortcut conflicts (`Cmd+H`, `Cmd+R`, …) — accept proposed remaps?                                                              |
| 28  | **N**            | Accept native Windows title bar (can't match the custom title-bar mockup exactly)?                                                    |
| 29  | **N**            | Windows dark-theme menu bar acceptable if S3 shows it stays light?                                                                    |
| 30  | **N**            | Radio dot → checkmark for the Encoding menu acceptable?                                                                               |
| 31  | **N**            | Is auto-update / installer signing in scope for v1?                                                                                   |

---

## Appendix A — Open/Save file type list (proposed extensions)

"All types" (`*`) is default and first. Labels come from the approved reference screenshots; extension mappings below are **proposals** pending Q17. Content is always treated as plain text.

| Label                  | Extensions        | Label                            | Extensions        |
| ---------------------- | ----------------- | -------------------------------- | ----------------- |
| Normal text file       | txt, log          | Flash ActionScript file          | as                |
| Ada file               | ada, adb, ads     | Assembly language source         | asm, s            |
| ASN.1 file             | asn, asn1         | Active Server Pages script       | asp               |
| AutoIt                 | au3               | AviSynth scripts                 | avs, avsi         |
| BaanC file             | bc, cln           | Unix script file                 | sh, bash, zsh     |
| Batch file             | bat, cmd          | BlitzBasic file                  | bb                |
| C source file          | c, h              | CAML                             | ml, mli           |
| CMake file             | cmake             | COBOL                            | cbl, cob          |
| Csound file            | csd, orc, sco     | CoffeeScript                     | coffee            |
| C++ source file        | cpp, cc, cxx, hpp | C# source file                   | cs                |
| CSS file               | css               | D programming language           | d                 |
| Diff file              | diff, patch       | Erlang file                      | erl, hrl          |
| ESCRIPT file           | esc               | Forth file                       | forth, fth        |
| Fortran free form      | f90, f95, f03     | Fortran fixed form               | f, for            |
| FreeBasic file         | bas, bi           | Gui4Cli file                     | gui               |
| Haskell                | hs, lhs           | Hollywood script                 | hws               |
| HTML file              | html, htm         | MS ini file                      | ini               |
| Inno Setup script      | iss               | Intel HEX                        | hex               |
| Java source file       | java              | JavaScript file                  | js, mjs           |
| JSON file              | json              | JSON5 file                       | json5             |
| JavaServer Pages       | jsp               | KiXtart file                     | kix               |
| Lisp                   | lsp, lisp         | LaTeX file                       | tex (shared), ltx |
| Lua source file        | lua               | Makefile                         | mk, makefile      |
| MATLAB                 | m                 | Transact-SQL                     | tsql              |
| MMIXAL file            | mms               | Nim file                         | nim               |
| extended crontab       | crontab           | MSDOS style/ASCII art            | nfo               |
| NSIS script            | nsi, nsh          | OScript source                   | osx               |
| Objective-C source     | m, mm             | Pascal source                    | pas, pp           |
| Perl source file       | pl, pm            | PHP file                         | php               |
| PostScript file        | ps                | PowerShell                       | ps1, psm1         |
| Properties file        | properties        | PureBasic file                   | pb                |
| Python file            | py, pyw           | GDScript file                    | gd                |
| R programming language | r                 | REBOL file                       | r3, reb           |
| Registry file          | reg               | Windows Resource file            | rc                |
| Ruby file              | rb                | Rust file                        | rs                |
| Scheme file            | scm, ss           | Smalltalk file                   | st                |
| Spice file             | sp, cir           | SQL file                         | sql               |
| Motorola S-Record      | srec, s19         | Swift file                       | swift             |
| Tcl file               | tcl               | Tektronix extended HEX           | tek               |
| TeX file               | tex, sty          | Visual Basic file                | vb, vbs           |
| txt2tags file          | t2t               | TypeScript file                  | ts, tsx           |
| Verilog file           | v, sv             | VHDL file                        | vhd, vhdl         |
| Visual Prolog file     | pro               | XML file                         | xml, xsl, svg     |
| YAML file              | yaml, yml         | **CSV file (proposed addition)** | csv, tsv          |

Where extensions overlap (`.m`, `.tex`), the dialog lists the label under both and the user's choice sets the save extension — no content behavior depends on it.
