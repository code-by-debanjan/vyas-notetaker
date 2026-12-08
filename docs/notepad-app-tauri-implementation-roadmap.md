# Vyas Notetaker — Implementation Roadmap (Tauri / Rust)

**Companion to:** `notepad-app-tauri-technical-spec.md`
**Purpose:** Ordered build scenarios so development proceeds incrementally; each phase ends in a testable, demoable milestone.

**Implementation tracking:** Scenarios 0-27 have sequential implementation commits;
Scenario 28 records independently gated backlog work, not unapproved v2 features.
See [implementation-progress.md](implementation-progress.md) for local evidence,
provisional spike outcomes and uncompleted cross-platform/release QA gates.
CI is intentionally not enabled.

---

## How to use this doc

Each scenario lists what to build, what it depends on, and a "done when" checklist. Complete them in order.

**Two structural differences from the Flutter roadmap**

1. **Native menus come first and grow incrementally.** Because Tauri renders one native menu on both OSes, there is no late "wire every menu into Windows chrome / macOS chrome" step (old Scenarios 22/23). Each scenario registers its own menu items, shortcuts, and enabled-state rules as it is built.
2. **Spikes come first.** The §7 spikes in the spec (accelerator behavior, printing, dark menu, 3-button dialog) are scheduled up front, because their outcomes can change later scenarios.

Convention used throughout: every user action is a **command id** in the frontend registry; menu items, toolbar buttons, and keymaps only dispatch ids. Never add a handler directly to a button or menu item.

---

## Phase 0 — Spikes

### Scenario 0 — Feasibility spikes (time-boxed, ~2–3 days)

**Goal:** Retire the risks that could reshape the plan.

- **S1** — Native menu accelerators vs CodeMirror keys for `Ctrl/Cmd+C/V/X/Z/Y/A` on Windows and macOS: fire once, never swallowed or doubled.
- **S2** — `window.print()` with a print-only stylesheet on both OSes.
- **S3** — Windows menu bar appearance under Dark theme (Win 10 and 11).
- **S4** — Native 3-button Save / Don't Save / Cancel via `plugin-dialog`.
- **S5** — Silent print path (`Print Now`) on both OSes.
- **S6** — 5 MB single-line file in CodeMirror (wrap on/off).

**Depends on:** nothing.
**Done when:** each spike has a one-paragraph result and its fallback decision recorded in the spec's §7 table; Open Questions 7, 28, 29 have a recommended answer.

---

## Phase A — Core editing foundation

### Scenario 1 — Project scaffold & window

**Goal:** A themed blank window boots on Windows and macOS.

- `create-tauri-app` (React + TypeScript + Vite); set app identifier, name "Vyas Notetaker", icons.
- Window config: size, min-size, **native title bar** on both OSes.
- Add plugins: dialog, opener, clipboard-manager, window-state, single-instance, os. Minimal `capabilities/default.json`; strict CSP; **no `fs` permissions**.
- CSS design tokens from the mockups; Light default, `data-theme` + `prefers-color-scheme` support for explicit System mode.
- Record baselines: installer size, idle memory, cold start to first paint.

**Depends on:** Scenario 0 (for any config changes it dictates).
**Done when:** `npm run tauri dev` launches a blank themed window on both OSes; window size/position is remembered across launches; Light is the default and explicit System mode follows the OS.

---

### Scenario 2 — Native menu infrastructure

**Goal:** The whole native-menu pipeline works end to end with a small stub menu, so every later scenario just adds entries.

- `shared/shortcuts.json` (command id → `{ win, mac, secondary[] }`) and a loader used by both Rust and TS.
- Rust: `menu/spec.rs` (tree defined once), `menu/build.rs`, **id→item registry** in managed state, `on_menu_event` → `emit("menu://command", id)`.
- Rust command `set_menu_state(patch)` to set enabled/checked by id.
- Frontend: `commands/registry.ts`, event listener, `menuSync.ts` that derives menu state from stores.
- Platform branches in the spec: macOS app menu (About, Preferences `Cmd+,`, Hide, Quit) + Window menu; Windows File/Edit/... only.
- Stub content: File → New / Save (with a dirty-dependent enabled state), Format → Word Wrap (check item).
- Set per-OS labels at build time (e.g. "Move to Recycle Bin" vs "Move to Trash").

**Depends on:** Scenario 1.
**Done when:** The stub menu is a real Win32 menu bar on Windows and the global bar on macOS (no in-window duplicate on macOS); clicking an item or pressing its accelerator runs the same command exactly once; toggling state from the frontend enables/disables items and flips the Word Wrap checkmark.

---

### Scenario 3 — Single-document editor

**Goal:** One editor where a user can type, with working Undo/Redo.

- `EditorHost` with CodeMirror 6, monospace font, theme tokens, accent selection color.
- `Document` model in the store: `{ id, path, text snapshot handle, isDirty, encoding, eol, cursor, scroll }`; one `EditorState` per document (with `history()`).
- Commands `edit.undo` / `edit.redo`; Edit menu items enabled from `undoDepth` / `redoDepth`.
- Editor-scoped Tab inserts literal tabs or indents normal selections; Shift+Tab removes one tab or up to four spaces. Each is one undo step. Multi-cursor/column selections remain unchanged with a notice; Escape then Tab enables temporary focus navigation, with persistent Tab-focus mode documented in Preferences.

**Depends on:** Scenario 1, 2.
**Done when:** User can type, undo, and redo in an untitled document via menu and shortcut; menu enabled-states track the history stacks.

---

### Scenario 4 — Core file operations (New / Open / Save / Save As)

**Goal:** Persist and load real files, encoding-aware from the start.

- Rust `commands/files.rs`: `read_file` (BOM sniff → `chardetng` fallback → UTF-8; returns text, encoding, BOM flag, EOL, `hadErrors`), `write_file` (encode, restore EOL, **atomic** temp+rename).
- `plugin-dialog` open/save; commands `file.new/open/save/saveAs`; menu + shortcuts registered.
- `Document.isDirty` set on edit, cleared on save.
- `AppError` type from Rust → `FileError` dialog (permissions, missing file, invalid encoding).
- Guard: if decoding had errors, warn and block a silent overwrite.

**Depends on:** Scenario 3.
**Done when:** Create, open, edit, save, save-as, and reopen all round-trip correctly, including a UTF-16 and a CRLF file.

---

### Scenario 5 — Clipboard toolbar (Cut / Copy / Paste)

**Goal:** Toolbar with working clipboard actions and correct enabled states.

- `Toolbar` + `ToolbarButton` (one component; labeled on Windows, icon-only on macOS via `platform` prop).
- Commands `edit.cut/copy/paste` implemented via CodeMirror + `clipboard-manager`.
- Cut/Copy enabled from selection state; Paste enabled from clipboard text, re-checked on window focus and after in-app copy/cut.
- Menu items and toolbar share the same ids and enabled-state source.

**Depends on:** Scenario 3.
**Done when:** Clipboard actions behave identically via toolbar, menu, and keyboard, with correct disabled states (implementing the S1 outcome for shortcut binding).

---

### Scenario 6 — Multiple tabs

**Goal:** Several documents open at once.

- Documents store as an ordered list + active id; `TabBar` / `TabItem` with `+`, click-to-switch, horizontal scroll, drag-reorder.
- Switching tabs swaps the stored `EditorState` into the single `EditorView` (history, selection, scroll preserved per tab).
- Commands: `tab.new` (`Cmd/Ctrl+T`), `file.close` (`Cmd/Ctrl+W`), cycle tabs (`Ctrl+Tab`, `Cmd/Ctrl+Shift+]`/`[`).
- Menu items that depend on the active document re-sync on every tab switch.

**Depends on:** Scenarios 4, 5.
**Done when:** 3+ files can be open and edited independently; undo history and cursor are per-tab; the native menu's enabled states follow the active tab.

---

### Scenario 7 — Unsaved-changes handling

**Goal:** No silent data loss.

- Dot indicator replaces `x` on dirty tabs.
- Unsaved-changes prompt (Save / Don't Save / Cancel) using the S4 result — native dialog if viable, else styled modal; button order follows OS convention.
- Intercept the window **close-requested** event in Rust: prevent default, ask the frontend to check dirty docs, then close (also covers `Cmd+Q` and the Windows close button).

**Depends on:** Scenario 6.
**Done when:** Closing a tab, closing the window, or quitting with unsaved changes always prompts; Cancel aborts the quit.

---

## Phase B — Full File menu and editing menus

### Scenario 8 — Extended file operations

**Goal:** Rest of the File menu.

- Rust: `rename_file`, `trash_file` (`trash` crate); `opener.revealItemInDir` / `openPath`.
- Frontend: Save a Copy As, Save All, Reload from Disk (confirm if dirty), Close All, Close Multiple ▸ (Others / Right / Left / Unmodified) with **one batched prompt**.
- Confirmation dialog for Move to Recycle Bin/Trash (label per OS).
- Path-dependent items **disabled, not hidden**, for untitled docs (via `set_menu_state`).

**Depends on:** Scenarios 4, 7.
**Done when:** Every File-menu item in spec §3.1 works (except sessions, print, and about), with correct disabled states on untitled docs.

---

### Scenario 9 — Open/Save any file type

**Goal:** Type filters per Appendix A.

- Build the dialog filter list from the Appendix A table (single TS module); **All types** first and default.
- Apply to Open, Save As, and Save a Copy As.
- Confirm extension mappings (Q17) and whether to add a CSV entry.

**Depends on:** Scenarios 4, 8.
**Done when:** Open/Save dialogs show the full type dropdown; any file type round-trips as plain text; type selection never changes content handling.

---

### Scenario 10 — Print

**Goal:** Print... and Print Now.

- `print.css` + a print-only render of the active document; `file.print` calls `window.print()` (S2 outcome).
- Rust `print_now` per the S5 result (or fallback decided in Q7).

**Depends on:** Scenarios 4, 0.
**Done when:** Print... opens the system print dialog with correct monospace/wrapped output on both OSes; Print Now behaves as decided in Q7.

---

### Scenario 11 — Encoding menu

**Goal:** Set-as vs Convert-to, cleanly separated.

- Rust `commands/encoding.rs`: `decode(bytes, enc)`, `encode(text, enc)`, `check_encodable(text, enc)`, charset list from `encoding_rs`.
- **Set as:** re-read original bytes from disk with the chosen encoding (confirm first if dirty); on untitled docs just set the save encoding.
- **Convert to:** keep text, change target encoding, mark dirty; warn if `check_encodable` finds unrepresentable characters.
- Checkmark (single) on the current encoding via `set_menu_state`; status-bar label reads the same field.
- "Character sets" submenu populated from the charset list, grouped by family (final list per Q10).

**Depends on:** Scenario 8.
**Done when:** Opening a known-encoding file shows the right checkmark; Set-as and Convert-to never cross-contaminate; converting to a lossy encoding warns before applying; nothing touches disk until Save.

---

### Scenario 12 — Extended Edit menu

**Goal:** Remainder of Edit.

- Commands: Delete, Select All, **Begin/End Select** (`Ctrl+Shift+B`; CodeMirror state field storing the anchor).
- Secondary shortcuts (`Shift+Del`, `Ctrl+Ins`, `Shift+Ins`, `Alt+Backspace`, `Ctrl+Shift+Z`) via the frontend keymap generated from `shortcuts.json`, routed to the same command ids.
- Insert ▸ (Date/Time short/long) and Copy to Clipboard ▸ (Full Path / File Name / Directory) as proposed in spec §3.2 — or disabled placeholders if Q8 is still open.

**Depends on:** Scenario 5.
**Done when:** Delete, Select All, and Begin/End Select work from the keyboard; every secondary shortcut behaves identically to its primary.

---

### Scenario 13 — Format menu

**Goal:** Word Wrap and live font size.

- Word Wrap check item ↔ CodeMirror `lineWrapping` compartment.
- Increase/Decrease/Reset adjust one font-size value (CSS variable); the status bar will read the same value.
- Settings store, app-wide by default; persisted per Q22.

**Depends on:** Scenario 3.
**Done when:** Wrap toggles visibly with a synced checkmark; font steps and reset work live.

**⚠ Q20/21/22:** confirm shortcuts, scope, and persistence before finalizing.

---

## Phase C — Search

### Scenario 14 — Search engine & incremental search

**Goal:** Shared search state and the inline bar.

- `search/searchEngine.ts`: pure functions for Normal / Extended / Regex matching, whole-word, case, backward, wrap-around, ". matches newline"; heavy unit tests.
- `state/search.ts`: term, options, matches, active index, history, `volatile` flag support.
- `FindBar.tsx` inline overlay with live match highlighting (CodeMirror decorations); `Esc` dismisses.
- Commands + shortcuts: Incremental Search (`Ctrl+Alt+I`), Find Next/Previous (`F3` / `Shift+F3`).
- Chunked scanning for large documents so typing never stalls.

**Depends on:** Scenario 6.
**Done when:** Incremental search highlights live, F3/Shift+F3 navigate, and the bar dismisses cleanly; engine tests cover all modes.

**⚠ Q11:** confirm whether `Ctrl+F` opens this bar or the dialog.

---

### Scenario 15 — Find and Replace dialog

**Goal:** Full dialog, Replace, and variants.

- `FindReplaceDialog.tsx` with Find/Replace modes, all four checkboxes, Normal/Extended/Regex radios, ". matches newline" enabled only under Regex.
- Replace / Replace All (single undo step for Replace All).
- Commands: `Ctrl+F` / `Ctrl+H` (Mac mapping per Q27), Select and Find Next/Previous (`Ctrl+F3` / `Ctrl+Shift+F3`), Find (Volatile) Next/Previous (`Ctrl+Alt+F3` / `Ctrl+Alt+Shift+F3`) — volatile variants never touch the stored term or history.

**Depends on:** Scenario 14.
**Done when:** Find/replace works across all modes (incl. regex with capture groups), and volatile/select variants leave the main search term untouched.

---

## Phase D — Compare

### Scenario 16 — Compare Files

**Goal:** Side-by-side diff per spec §3.6.

- Rust `commands/compare.rs`: `diff_texts` and `diff_files` using `similar`, run on a blocking thread; return hunk list + counts.
- `ComparePicker` (two tabs / tab + disk file / two disk files via `plugin-dialog`).
- `CompareView`: two read-only CodeMirror views, hunk-driven line tints (green/red/amber), scroll sync, next/previous change, change-count summary, close → back to tabs.
- Tools menu with "Compare Files..." registered in the native menu.

**Depends on:** Scenarios 6, 8.
**Done when:** All three comparison modes show correct highlighting and navigation; sources are never modified; a 5 MB diff doesn't freeze the UI.

**⚠ Q18/Q19** still need decisions.

---

## Phase E — Sessions, restore, Preferences, About

### Scenario 17 — Sessions

- Rust `commands/session.rs` (save/load JSON `{ version, tabs[] }`); menu actions Load/Save Session via native file dialog.
- Load adds/replaces tabs through the shared `documents.openMany`.

**Depends on:** Scenarios 6, 8.
**Done when:** A saved session reloads the exact tab set after closing everything. **⚠ Q6.**

---

### Scenario 18 — Automatic tab restore & drafts

- `persistence.rs`: write `session.json` (debounced + on close) with paths, encodings, active tab, cursor, scroll.
- `drafts/` folder: debounced (~1 s) draft write for untitled and dirty docs; draft removed on save/close-discard.
- Launch: restore before first interaction; hydrate only the active tab first, others lazily; missing files show a "file missing" state.
- Single-instance forwarding: opening a file from the OS adds a tab to the running window.

**Depends on:** Scenarios 6, 17.
**Done when:** Kill the app mid-edit (including an untitled doc) and relaunch — all tabs return with unsaved text intact; restore and named sessions don't interfere. **⚠ Q23.**

---

### Scenario 19 — Preferences: Theme

- Theme radio view (System / Light / Dark); persisted in `settings.json`; applies `data-theme` and the window `setTheme` call; live OS follow in System mode.
- New and legacy settings without a theme default to Light; explicit saved Light, Dark and System choices are preserved.
- Apply S3 outcome for the Windows menu bar.

**Depends on:** Scenario 1.
**Done when:** Switching theme updates web UI and native chrome immediately and persists across restarts.

---

### Scenario 20 — Preferences: Keyboard Shortcuts view

- Read-only, searchable table generated from `shared/shortcuts.json`, grouped by menu, rendered for the current OS (`Ctrl` vs `Cmd`).
- Test that every command id used by a menu item has an entry (fails CI if a shortcut is added without a definition).

**Depends on:** Scenarios 4, 5, 8, 11, 12, 15 (do last among menu work).
**Done when:** The list matches the real bindings on each OS and updates automatically when `shortcuts.json` changes.

---

### Scenario 21 — About

- Windows: web modal (icon, name, version via `getVersion()`, copyright) under File → About Vyas.
- macOS: predefined native About item with `AboutMetadata` in the app menu.

**Depends on:** Scenario 2.
**Done when:** Version shown always equals the shipped build version without manual edits. **⚠ Q15.**

---

## Phase F — Platform polish

_(Replaces Flutter Scenarios 22/23. Menus are already native and wired; this phase is styling and platform conventions.)_

### Scenario 22 — Windows polish

- Toolbar with labeled icon+text buttons and dividers per mockup; tab bar styling; status bar.
- Verify native title bar + menu bar layout, DPI scaling (100/125/150%), and Snap Layouts working (a benefit of staying non-frameless).
- Document any deviation from the custom-title-bar mockup (Q28).

**Depends on:** Scenarios 1–21.
**Done when:** Windows build matches the mockup everywhere except the explicitly accepted title-bar difference.

### Scenario 23 — macOS polish

- Icon-only compact toolbar with search affordance, pill tabs flush with background.
- Confirm app-menu placement (About, Preferences `Cmd+,`), standard Window menu, `Cmd+Q` quit path through the unsaved prompt, and reopen-from-Dock behavior.
- Verify the macOS shortcut remaps from Q27.

**Depends on:** Scenarios 1–21.
**Done when:** macOS build matches the macOS mockup and follows Apple menu conventions.

---

## Phase G — Polish, performance, packaging

### Scenario 24 — Status bar & accessibility

- `StatusBar`: `Ln/Col`, encoding, EOL, document type, zoom % (shared font-size state).
- Dark-mode review across toolbar, tabs, dialogs, compare, preferences.
- Accessibility: accessible names on all icon-only buttons, focus order, full keyboard operability audit (every menu item reachable without a mouse), screen-reader pass on both OSes.

**Depends on:** Scenarios 22, 23.
**Done when:** Status bar updates live; no contrast problems; keyboard-only walkthrough passes.

### Scenario 25 — Performance & large files

- Load-test with 1 MB and 5 MB files and S6's long-line case; profile typing latency.
- Measure **cold start including tab restore** on both OSes against the 1 s target; tune lazy hydration.
- Compare on two 5 MB files stays responsive (already off-thread in Rust).
- Compare installer size / memory with the Scenario 1 baseline.

**Depends on:** Scenario 24.
**Done when:** No visible input lag at 5 MB, cold start target met (or gap documented), compare never blocks the UI.

### Scenario 26 — Column-mode selection _(recommended; effort small–medium)_

**Status:** Re-opened. It was descoped in the Flutter plan because `TextField` could not model it; CodeMirror can.

- Mouse: enable `rectangularSelection()` + `crosshairCursor()` (Alt+drag).
- Keyboard: `Alt+Shift+B` toggles a mode where the cursor movement from an anchor produces one selection range per line at the same column span; typing/deleting edits all ranges as one undo step.
- Handle ragged short lines (virtual columns) and tab characters consistently.

**Depends on:** Scenario 12 (shares Begin/End Select infrastructure). **⚠ Q9.**
**Done when:** A rectangular region across multiple lines can be selected by mouse and keyboard and edited simultaneously; or the item is formally returned to the backlog.

### Scenario 27 — Packaging & distribution _(new)_

**Current status:** Local packaging preparation and unsigned Windows NSIS/MSI
builds are implemented. Signed/notarized production distribution is **blocked**
by credentials, macOS validation, license review and the deliberately disabled
CI-only release process. See [release-preparation.md](release-preparation.md).

- Windows installer (NSIS/MSI), WebView2 bootstrapper handling, code signing.
- macOS `.dmg`, signing and **notarization**.
- Version flows from one place (`tauri.conf.json`) into About, installers, and release notes.
- CI: deferred by explicit user instruction; local test/audit/package runners are available. A future authorized build matrix is required for the production release policy. (E2E driver is not available on macOS; keep a manual QA checklist for macOS.)
- Optional: auto-update (Q31).

**Depends on:** Scenario 25.
**Done when:** Signed installers install and launch on clean Windows 10/11 and macOS machines.

---

## Phase H — Backlog (v2, not required for v1 sign-off)

### Scenario 28 — Backlog

**Status:** tracked below. These are deliberately not represented as implemented
v1 features. Each item requires its own authorized scenario, tests and push.

| Item                            | Decision/Dependency                                                   | Independent Acceptance Gate                                                                                      |
| ------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Folder workspace/tree           | Q5; Rust-only bounded traversal, symlink policy                       | Open a chosen folder, navigate files without granting frontend fs access; huge/cyclic trees stay bounded         |
| Find in Files                   | Q12; folder workspace and worker search                               | Search only authorized roots with cancellation, limits and stable file results; no silent cross-file writes      |
| External-change watcher         | v1.1; decide notify/event policy                                      | Changes prompt non-destructively; never reload dirty text automatically; retain existing pre-save conflict guard |
| Insert/path-copy final approval | Q8; proposed date/time and path commands already built in Scenario 12 | Owner accepts current contents or specifies replacements; do not add speculative menu entries                    |
| UTF-32/additional OEM codecs    | Q10; reviewed decoder/encoder                                         | Lossless fixtures and malformed-input tests; unsupported codecs never silently reinterpret/save                  |
| View/Help contents              | Q26                                                                   | Owner defines useful actions; register IDs, shortcuts and accessibility tests before adding menus                |
| Compare merge/accept            | Read-only snapshot Compare is implemented                             | Explicit source-write/undo/conflict design and tests; no implicit mutation of compared files                     |
| Linux                           | Q4; GTK/WebKit and audit-warning review                               | Native build/install, menus/shortcuts/clipboard/print/recovery and accessibility pass on supported distros       |
| Auto-update                     | Q31; signing/hosting/key custody and release authorization            | Signed HTTPS updates reject tampering/downgrades; no updater until policy approval                               |

**Tracking done when:** every deferred item has a decision/dependency and a
testable acceptance gate. **Feature done when:** that item's own authorized work
ships and passes its gates. Backlog tracking is not a claim that v2 has shipped.

## Verification Status

- File-type syntax highlighting (recommendation 8): expanded to 84 programming/scripting/SQL/build/installer, web, structured-data and configuration groups in the 90-entry shared catalog. Plain text, unknown types and hex/ASCII dumps remain uncolored. Explicit PowerShell, Bash/Zsh and Batch/CMD filters include shell startup filenames. Shared case-insensitive detection resolves `.m` as MATLAB, `.mm` as Objective-C, dialect extensions and named Makefile/CMake scripts. Default-on frontend/Rust preference, local lazy loading with explicit failure reporting, per-document lifecycle reconfiguration, language/status display and automatic large-document pauses are implemented. Tracked unit tests cover every catalog entry and eligible extension, actual token classes, independent Markdown editing/history, document lifecycle, safety thresholds, five-MiB state-only responsiveness and contrast over search/selection in Light/Dark/System. The browser color matrix checks every catalog entry and extension in Light/Dark using actual DOM/computed colors; related cases cover the real run-app.ps1, preferences, Save As/rename/tab switch/recovery, module failures/loading and long-line pause/resume. All run with frozen Object.prototype to match Tauri. A reproducible fail-fast install patch fixes four upstream keyword dictionaries without weakening native prototype hardening. Comparison remains diff-only; less-common languages provide lexical rather than semantic/validating grammar support.
  - Native Windows WebView verification confirmed visible CSS coloring in Light and PowerShell coloring in Dark after fixing the frozen-prototype module-load failure. Existing user notes were not edited or saved.

- English autocorrect (recommendation 4): default-on persistent frontend/Rust preference and an explanatory Preferences checkbox. A local mapping containing 1,000 user-supplied correction pairs and retaining MIT license metadata corrects only newly typed eligible prose; case, isolated Undo, addresses, paste/composition/multiple-selection guards and complete/unfinished Markdown exclusions are covered by tracked unit/browser tests. The loader validates entries and enforces a 4,096-entry limit. Active/inactive/restored states follow preference, rename and Save As changes. Missing/invalid data is reported without modifying typing or using a network fallback. Five-MiB prose correction and existing editing performance are measured; native settings migration/serialization tests cover default-on and explicit off. Native IME/cross-platform WebView manual acceptance remains pending.

- Lists (recommendation 2): separate toolbar buttons and native Format-menu commands apply/remove literal markers with selection, indentation and undo preserved. Enter continues/exits single-cursor items without renumbering later lines. Tracked frontend/browser regressions cover mixed markers, fenced code, empty/blank lines, IME/column/multiple-selection guards, save/reopen, comparison and responsive visibility. Native menu code is compiled by Rust tests; native IME and cross-platform UI acceptance remain pending.
- List-style menus: right-click/Shift+F10 exposes dash/circle/checkmark bullets and numeric/lowercase alphabetic/Roman numbering. A choice applies immediately, converts same-family markers and is remembered for later button/native Format actions in the app session. Tracked unit/browser cases cover all six choices, continuation/exit, alphabetic/Roman boundaries, selection/undo, literal text saves, keyboard navigation, cancellation, repeated opening and narrow-window placement.

- Bold (recommendation 1): toolbar, native Format command and Ctrl+B/Cmd+B share parser-aware toggling in untitled and saved notes. Supported single-line `**` spans display bold without markers; Markdown remains the storage/recovery representation. Non-Markdown saves warn before writing literal markers, including Save Copy and dependent Save All/close flows. Tracked regressions cover selection safety, editing, undo/redo, cancellation, disk contents, document lifecycle and the explicit very-long-line performance safeguard. Full file-type syntax coloring remains separate work.

- Theme-default migration and scoped Tab editing have tracked frontend/UI regressions and Rust settings tests. Native Windows/macOS/Linux WebView, IME, and theme/chrome acceptance still require desktop verification; browser tests are not native certification.

- Local implementation/test milestones exist for Scenarios 0-26 and packaging preparation.
- Native macOS, physical printing/clipboard/Alt-drag, screen readers, DPI/Snap and crash/relaunch QA remain open in [platform-qa.md](platform-qa.md).
- Native cold-start/full-memory performance targets remain unverified; state-only timings are documented, not substituted for them.
- Signing/notarization, clean-machine install, license/security review and CI-only production artifacts block release sign-off.
- CI remains disabled; sequential commits use `[skip ci]`.

---

## Summary table

| #   | Scenario                            | Depends on          |
| --- | ----------------------------------- | ------------------- |
| 0   | Feasibility spikes                  | —                   |
| 1   | Scaffold & window                   | 0                   |
| 2   | Native menu infrastructure          | 1                   |
| 3   | Single-document editor              | 1, 2                |
| 4   | Core file operations                | 3                   |
| 5   | Clipboard toolbar                   | 3                   |
| 6   | Multiple tabs                       | 4, 5                |
| 7   | Unsaved-changes handling            | 6                   |
| 8   | Extended file operations            | 4, 7                |
| 9   | Open/Save any file type             | 4, 8                |
| 10  | Print                               | 0, 4                |
| 11  | Encoding menu                       | 8                   |
| 12  | Extended Edit menu                  | 5                   |
| 13  | Format menu                         | 3                   |
| 14  | Search engine & incremental search  | 6                   |
| 15  | Find and Replace dialog             | 14                  |
| 16  | Compare Files                       | 6, 8                |
| 17  | Sessions                            | 6, 8                |
| 18  | Auto tab restore & drafts           | 6, 17               |
| 19  | Preferences: Theme                  | 1                   |
| 20  | Preferences: Keyboard Shortcuts     | 4, 5, 8, 11, 12, 15 |
| 21  | About                               | 2                   |
| 22  | Windows polish                      | 1–21                |
| 23  | macOS polish                        | 1–21                |
| 24  | Status bar & accessibility          | 22, 23              |
| 25  | Performance & large files           | 24                  |
| 26  | Column-mode selection (recommended) | 12                  |
| 27  | Packaging & distribution            | 25                  |
| 28  | Backlog (v2)                        | 25–27               |

**Old → new numbering:** Flutter 1→1, 2→2, 3→3, 4→4, 5→5, 6→6, 7→7, 8→8, 9→9, 10→10, 11→11, 12→12, 13→13, 14→14 (now includes the search engine), 15→15, 16→16, 17→17, 18→18, 19→19, 20→20, 21→21, **22/23 (chrome) → 22/23 (polish only, menus no longer deferred)**, 24→24, 25→25, 26→26 (re-opened), 27 (backlog)→28. **New:** 0 (spikes) and 27 (packaging).
