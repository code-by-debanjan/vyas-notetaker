# Vyas Notetaker — Design Guide

**Companion to:** `notepad-app-tauri-technical-spec.md`, `Security.md`
**Applies to:** Tauri 2 build (Windows & macOS)
**Status:** Draft v1

> **Read this first.** This guide was written from the spec and roadmap only. The reference mockups (`notepad_app_ui_design`, `notepad_app_ui_design_macos`) were not available when it was drafted, so **all color values, sizes, and spacing below are proposed defaults**. Where a mockup disagrees, the mockup wins. Reconcile the token tables in §4 against the mockups before Scenario 1 completes.

---

## 1. Design principles

1. **Native where the OS owns it, web only where we must.** Menus, title bar, window controls, file/print dialogs, and (on macOS) the About panel are OS-native. We style only the toolbar, tabs, editor, status bar, and in-app dialogs.
2. **Editor first.** Chrome stays quiet; the text area gets the space and the contrast.
3. **Match the platform's habits, not one look.** Windows gets labeled toolbar buttons; macOS gets icon-only buttons and pill tabs. Same components, different presentation.
4. **One source of truth.** Every action is a command id. Toolbar, menu, and shortcut states all derive from the same state — a button can never look enabled while its menu item is disabled.
5. **Never lose work, never hide it.** Dirty state is always visible; destructive actions always confirm.

---

## 2. What is native vs. web-rendered

| Element                                        | Rendered by                                   | Notes                                                     |
| ---------------------------------------------- | --------------------------------------------- | --------------------------------------------------------- |
| Title bar & window controls                    | **OS**                                        | Native on both platforms (see spec §3.11)                 |
| Menu bar (File … Help)                         | **OS**                                        | One Tauri menu; Win32 bar on Windows, global bar on macOS |
| Open / Save / Print dialogs                    | **OS**                                        | `plugin-dialog`, system print dialog                      |
| Unsaved-changes prompt                         | **OS if feasible** (Spike S4), else web modal | Button order follows OS convention                        |
| About                                          | OS panel on macOS; web modal on Windows       |                                                           |
| Toolbar                                        | Web                                           | Variant per platform (§6.1)                               |
| Tab bar                                        | Web                                           | Variant per platform (§6.2)                               |
| Editor                                         | Web (CodeMirror 6)                            | §6.3                                                      |
| Find bar, Find & Replace, Compare, Preferences | Web                                           | §6.5–6.8                                                  |
| Status bar                                     | Web                                           | §6.4                                                      |

Implication: **we never draw our own menu, title bar, or window buttons.** If a design request needs that, it conflicts with the "OS-native" requirement and needs a stakeholder decision.

---

## 3. Layout anatomy

```
┌──────────────────────────────────────────────────────────┐
│ Native title bar  (Win: icon + name + min/max/close)      │  OS
├──────────────────────────────────────────────────────────┤
│ Native menu bar   (Windows only — macOS uses top of screen)│  OS
├──────────────────────────────────────────────────────────┤
│ Toolbar                                                   │  40px
├──────────────────────────────────────────────────────────┤
│ Tab bar  [ meeting-log.txt ● ][ notes.md ✕ ] [+]          │  36px
├──────────────────────────────────────────────────────────┤
│ (Find bar — inline overlay, when open)                    │  40px
│                                                          │
│ Editor  (fills remaining space, scrolls internally)       │  flex
│                                                          │
├──────────────────────────────────────────────────────────┤
│ Status bar:  Ln 12, Col 8 │ UTF-8 │ CRLF │ Plain text │ 100% │ 24px
└──────────────────────────────────────────────────────────┘
```

- **Minimum window size:** 640 × 400 px. Below ~720 px width the Windows toolbar collapses its labels to icon-only (same as macOS).
- **Compare view** replaces the tab bar + editor region (toolbar and status bar remain); closing returns to the tab workspace.
- Dialogs are centered over the window with a dimmed backdrop; they never extend beyond the window.

---

## 4. Design tokens

All tokens are CSS custom properties on `:root`; the dark set is applied by `[data-theme="dark"]` (explicit choice) or by `prefers-color-scheme: dark` when theme is _System_. Components use **tokens only — no raw hex values in component CSS.**

### 4.1 Color

| Token               | Light                  | Dark                    | Use                                                                     |
| ------------------- | ---------------------- | ----------------------- | ----------------------------------------------------------------------- |
| `--bg`              | `#FFFFFF`              | `#1E1E1E`               | Editor background                                                       |
| `--surface`         | `#F3F4F6`              | `#252526`               | Toolbar, tab strip, status bar                                          |
| `--surface-raised`  | `#FFFFFF`              | `#2D2D30`               | Dialogs, find bar, active tab                                           |
| `--surface-hover`   | `#E5E7EB`              | `#37373D`               | Button/tab hover                                                        |
| `--surface-pressed` | `#D5D9DF`              | `#414149`               | Pressed controls                                                        |
| `--border`          | `#858D99`              | `#80808A`               | Dividers, input borders                                                 |
| `--text`            | `#111827`              | `#E5E7EB`               | Primary text                                                            |
| `--text-muted`      | `#4B5563`              | `#B4B4BD`               | Secondary text, status bar, disabled-but-readable                       |
| `--text-disabled`   | `#9CA3AF`              | `#6B7280`               | Disabled controls (exempt from contrast rules, but must remain legible) |
| `--accent`          | `#2563EB`              | `#60A5FA`               | Focus ring, primary button, active-tab indicator                        |
| `--accent-contrast` | `#FFFFFF`              | `#0B1220`               | Text on accent fills                                                    |
| `--selection`       | `rgba(37,99,235,.25)`  | `rgba(96,165,250,.30)`  | Editor selection                                                        |
| `--match`           | `rgba(250,204,21,.45)` | `rgba(250,204,21,.30)`  | Search matches                                                          |
| `--match-active`    | `rgba(249,115,22,.55)` | `rgba(249,115,22,.50)`  | Active search match                                                     |
| `--danger`          | `#B91C1C`              | `#F87171`               | Destructive buttons, errors                                             |
| `--success`         | `#15803D`              | `#4ADE80`               | Success states                                                          |
| `--warning`         | `#B45309`              | `#FBBF24`               | Warnings                                                                |
| `--dirty-dot`       | `#B45309`              | `#FBBF24`               | Unsaved indicator on tabs                                               |
| `--diff-added`      | `rgba(21,128,61,.15)`  | `rgba(74,222,128,.15)`  | Compare: added lines                                                    |
| `--diff-removed`    | `rgba(185,28,28,.15)`  | `rgba(248,113,113,.15)` | Compare: removed lines                                                  |
| `--diff-modified`   | `rgba(180,83,9,.15)`   | `rgba(251,191,36,.15)`  | Compare: modified lines                                                 |

**Contrast targets:** body and UI text ≥ 4.5:1 against its background; large text and meaningful UI boundaries ≥ 3:1. Verify every token pair with a contrast checker in Scenario 24 — the values above are proposals. **Color is never the only signal:** diff tints are paired with a gutter marker (`+`, `−`, `~`), and the dirty state uses a shape (dot), not just color.

Scenario 24 updated borders, pressed fills and dark muted text after measured
WCAG 2.1 tests. The local test parses actual CSS tokens and checks primary/muted
text, focus/boundary colors, accent/error text and composited selection/search/diff
tints in both explicit themes. Screen-reader and native DPI reviews remain manual.

### 4.2 Typography

| Role                        | Font stack                                                              | Size             | Weight            |
| --------------------------- | ----------------------------------------------------------------------- | ---------------- | ----------------- |
| UI text                     | `system-ui, "Segoe UI Variable", "Segoe UI", -apple-system, sans-serif` | 13px             | 400               |
| UI emphasis (dialog titles) | same                                                                    | 15px             | 600               |
| Tab label                   | same                                                                    | 13px             | 400 (active: 500) |
| Status bar                  | same                                                                    | 12px             | 400               |
| Editor                      | `"Cascadia Mono", "SF Mono", Menlo, Consolas, monospace`                | **14px default** | 400               |

- Editor font steps (Format → Increase/Decrease): 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72. Reset returns to 14. **Status-bar zoom % = size ÷ 14**, from the same stored value.
- Editor line height 1.5; literal tabs advance to four-column tab stops.
- Bundling a monospace font is optional; if bundled, check its license and add it under `assets/fonts` — otherwise rely on the system stack.
- Respect OS text scaling where the webview exposes it; layout must survive 125–150% scaling without clipping.

### 4.3 Spacing, shape, elevation

| Token             | Value                                                       |
| ----------------- | ----------------------------------------------------------- |
| Spacing scale     | 4 · 8 · 12 · 16 · 24 · 32 px                                |
| `--radius-sm`     | 4px (inputs, buttons on Windows)                            |
| `--radius-md`     | 8px (dialogs, find bar)                                     |
| `--radius-pill`   | 999px (macOS tabs)                                          |
| `--shadow-dialog` | `0 8px 24px rgba(0,0,0,.20)` light / `rgba(0,0,0,.50)` dark |
| Control height    | 28px (toolbar buttons), 32px (dialog buttons/inputs)        |
| Hit target        | ≥ 28 × 28 px; icon-only buttons have a 32px target          |

### 4.4 Motion

- Hover/press transitions: 100ms ease-out. Dialog open: 120ms fade + 4px rise. Tab reorder: 150ms.
- **No animation of the editor surface** (typing, scrolling, cursor) beyond the native caret blink.
- Honor `prefers-reduced-motion: reduce` — drop all non-essential transitions.

---

## 5. Iconography

- One icon set, 16px, 1.5px stroke, `currentColor` (recommendation: Lucide, tree-shaken). Icons never carry hard-coded colors.
- Required icons: New, Save, Cut, Copy, Paste, Undo, Redo, Search, Close (✕), Add (+), Unsaved dot, Warning, Error, Chevron.
- Every icon-only button has an `aria-label` and a tooltip (500ms delay) showing the command name **and its OS-specific shortcut**, read from `shortcuts.json`.

---

## 6. Components

### 6.1 Toolbar

|          | Windows                                                                                             | macOS                                                               |
| -------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Buttons  | Icon + text label                                                                                   | Icon only                                                           |
| Grouping | Divider (1px `--border`) between groups: [New, Save] · [Cut, Copy, Paste] · [Undo, Redo] · [Search] | Same groups, 8px gap, no dividers                                   |
| Shape    | `--radius-sm`, hover fill                                                                           | `--radius-sm`, hover fill                                           |
| Search   | Button opens Find and Replace (per Q11)                                                             | Icon button, plus the search-field affordance from the macOS mockup |

States: default · hover (`--surface-hover`) · pressed (darker hover) · **disabled** (`--text-disabled`, no hover, `aria-disabled`) · focus-visible (2px `--accent` ring, 2px offset). Disabled state comes from the same store that drives the native menu.

### 6.2 Tab bar

- Tab = file name (ellipsis in the middle for long names, full name in tooltip with full path) + trailing slot.
- Trailing slot shows **✕** normally, and the **dirty dot** when unsaved; the ✕ replaces the dot on hover/focus so the tab can still be closed.
- Active tab: `--surface-raised` background, 2px `--accent` top border (Windows) / filled pill (macOS). Inactive: `--surface`.
- **Windows:** rectangular tabs, 36px tall, `--radius-sm` top corners.
- **macOS:** pill tabs (`--radius-pill`), flush with the strip background, 6px gap, no borders.
- Overflow: strip scrolls horizontally with mouse wheel/trackpad; the active tab scrolls into view; `+` stays pinned at the end.
- Drag-reorder: dragged tab lifts (shadow), others slide; drop indicator is a 2px accent bar.
- Untitled tabs read "Untitled-1", "Untitled-2", … (matches draft recovery in the spec).
- Accessibility: `role="tablist"` / `role="tab"`, `aria-selected`, roving tabindex with arrow keys, and an accessible name like "meeting-log.txt, unsaved changes".

### 6.3 Editor

- Fills the area between tab bar and status bar; 12px left/right content padding; optional line numbers are **out of scope** for v1 (not in the spec).
- Selection `--selection`; search matches `--match`, current match `--match-active`.
- Caret: 2px, `--text`, native blink rate; hidden when the window is inactive.
- Special/control characters are rendered visibly (CodeMirror special-char highlighting) — important for security as well; see `Security.md` §5.
- **Column-mode selection** (if built): rectangular selection uses the same `--selection` tint per line; Alt+drag shows a crosshair cursor.
- **Lists:** separate accessible Bulleted List and Numbered List buttons beside Bold and matching Format-menu commands transform the current/selected lines using literal `- ` or sequential numbered prefixes after existing indentation. Blank selected lines and an excluded final line-start remain unchanged; an empty current line receives an initial marker. A uniform requested list toggles off; mixed plain/list or bullet/numbered markers, unsupported markers, fenced code, column/multiple selection and noneditable/busy/restoring states disable the controls. Selection/focus are retained and each transformation is one undo step. Enter at a single cursor's nonempty item end repeats indentation and the bullet or next ordinal; an empty item exits without adding a newline. Other positions, selections, fenced code and IME retain normal editor behavior. Existing following items are never renumbered. Windows toolbar labels collapse below 1,100 CSS pixels; icon names/tooltips remain accessible.
- **List styles:** right-click (or Shift+F10/context-menu key) opens a keyboard-navigable radio menu on either list button. Bullet choices are dash, circle (`○`) and checkmark (`✓`); numbering choices are decimal, lowercase alphabetic and lowercase Roman. Choosing applies/replaces same-family markers immediately and remembers each button's style in a session-only Zustand store shared with Format commands and native-menu availability. A normal click toggles the chosen style; different styles within the same family convert, while mixed plain/list or bullet/numbered lines remain guarded. Enter continues the literal style; ambiguous alphabetic/Roman tokens use the current numbered preference. Alphabetic counters roll over to `aa.` and decimal/alphabetic arithmetic uses BigInt. The menus retain the document selection, restore focus, dismiss on Escape/outside click and share the existing theme tokens.
- **Bold:** a dedicated accessible Bold toolbar button, Format menu command and Ctrl+B/Cmd+B toggle one eligible single-line selection in any editable document, including untitled and non-Markdown files. The toolbar retains the selection and editor focus. Supported `**` spans render bold in both themes with delimiters hidden and atomic for cursor navigation; the underlying Markdown text remains the source of truth for history, clipboard, search, recovery and disk writes. Selecting the entire span, including hidden delimiters, can also toggle it off. Formatting/code/ambiguous selections remain guarded. Save, Save As and Save Copy require a cancellable **Formatting cannot be saved** warning before writing bold text outside `.md`/`.markdown`; **Save anyway** retains literal markers. Save All and save-on-close honor cancellation. Documents with at least 1,000,000 characters or a line longer than 20,000 characters disable Bold editing/preview with a visible notice to protect responsiveness. Bold adds no paste rewriting or general syntax coloring; scoped list behavior is specified separately above.
- **English autocorrect:** default-on for untitled, `.txt`, `.md` and `.markdown` notes, with a persistent Preferences checkbox. A locally bundled mapping, expanded with user-provided entries and retaining MIT license metadata, corrects only fully newly typed whole words at qualifying boundaries; straightforward case is preserved. Loading validates every pair and enforces a 4,096-entry limit. A state field records typing provenance, excluding paste, composition, programmatic edits, undo/redo, selections and column mode. A separate `input.autocorrect` transaction isolates history so Undo restores the original word but retains its boundary. Periods and quotes defer until a clear boundary to protect addresses/contractions. Markdown syntax and unfinished-delimiter guards exclude code, destinations and raw HTML. Each document's compartment is reconfigured on path/preference/hydration changes without modifying its content, dirty state or history. View scheduling preserves pending-word identity through effect-only store synchronization rather than relying on a stale state/view instance. Loading/failure notices are explicit; invalid or missing local data reports through the existing error dialog and never invokes an external or OS correction provider.
- Word wrap on: wrapped lines have no visual indent; off: horizontal scrollbar with overlay styling per OS.
- **File-type syntax highlighting:** a default-on persistent preference controls non-destructive coloring for 84 programming/scripting/SQL/build/installer, web, structured-data and configuration groups in `shared/file-types.json`. Plain text, unknown types, S-Record, Intel/Tektronix HEX and ASCII-art formats remain uncolored. Explicit PowerShell, Bash/Zsh and Batch/CMD filters include shell startup suffixes such as `.bashrc`, `.bash_profile` and `.profile`. The catalog supplies extensions to an explicit shared registry; detection is case-insensitive, `.m` resolves to MATLAB, `.mm` to Objective-C, `.tsx` and `.vbs` select their dialects, and Makefile/GNUmakefile/CMakeLists.txt have filename rules. Autocorrect shares detection so named build scripts are never treated as prose, while Markdown remains eligible for prose autocorrect. A lazy, local language bundle combines maintained JavaScript/TypeScript/PHP grammars, CodeMirror legacy modes and project-owned basic lexical modes for less-common languages. JSON5 uses JSON-compatible lexical coloring; cron uses shell tokenization. JSP/ASP color embedded script only. A per-state compartment/facet records the resolved language, preference, readiness and safety pause. Central document normalization handles active/inactive, opened, renamed, saved and restored states; settings changes and load completion reconfigure without edits or history events. Code parsers take precedence over the existing Markdown parser, while Bold/list guards use an independent Markdown tree cached by immutable document text when needed. Thus coloring-off never disables Markdown-aware editing. CSS-token-based styles cover Light/Dark/System and preserve search/selection contrast. The existing 1,000,000-character/20,000-character-line safety limits pause parsing/coloring and resume it after shrinking; wrapping remains separately guarded. Loading and failure notices are explicit, with editable plain-text fallback on failure. Comparison remains diff-only.
  - Tauri's `freezePrototype` remains enabled. A checked-in `patch-package` patch for pinned `@codemirror/legacy-modes` 6.5.5 defines own keyword-map properties in C-like, ML-like, Pascal and SQL ESM modes, avoiding assignment through the inherited frozen `constructor`. Install fails explicitly if the patch cannot apply. The browser harness freezes `Object.prototype` before application loading, so the complete file-type/theme color matrix also validates native loader compatibility.
- Scrollbars: use the OS default; do not restyle beyond color-scheme matching (`color-scheme: light dark`).

### 6.4 Status bar

24px tall, `--surface`, `--text-muted`, 12px. Segments separated by 12px gaps and subtle dividers, left to right: `Ln X, Col Y` · encoding (with "BOM" suffix where relevant) · line ending (`CRLF`/`LF`/`CR`) · resolved programming language or `Plain text` · zoom `%`. Language status identifies coloring-off/loading/paused/unavailable states and appends `(Column)` in column mode. Right-aligned on macOS-style layouts is acceptable if the mockup shows it. All segments are read-only text in v1 (not clickable). Cursor position updates are throttled to animation frames.

### 6.5 Find bar (Incremental Search)

Inline overlay anchored top-right of the editor, `--surface-raised`, `--radius-md`, 1px border. Contents: text field · match count ("3 of 12") · previous / next · match-case toggle · close. `Esc` closes and returns focus to the editor. Field turns `--danger` border + "No results" text when there are zero matches. Does not shift editor content.

### 6.6 Find and Replace dialog

Non-modal floating panel (editor remains usable). Tabs: **Find** / **Replace**. Layout: fields at top; option checkboxes in a two-column group (Backward direction, Match whole word only, Match case, Wrap around); **Search Mode** radio group (Normal, Extended, Regular expression); ". matches newline" checkbox indented under Regular expression and disabled otherwise. Buttons: Find Next, Replace, Replace All, Close. Remembers its position per session. Invalid regex shows an inline error under the field, not a modal.

### 6.7 Compare view

- Toolbar strip above the panes: left/right file names · summary ("12 additions, 4 deletions, 3 modifications") · Previous change / Next change · Close.
- Two equal read-only panes, scroll-synced; 1px divider; each line has a 16px gutter marker (`+`, `−`, `~`) in addition to the tint.
- Current change is outlined with a 2px `--accent` border on its hunk. Unchanged text has no tint.
- Compare picker dialog: three radio options (two tabs · tab + disk file · two disk files) revealing the relevant dropdowns/"Browse…" buttons.

### 6.8 Dialogs (web modals)

Standard anatomy: title (15px/600) · body · button row. Width 400px (small) / 560px (large). Primary action right-aligned; Windows order **Save · Don't Save · Cancel**, macOS order **Don't Save (far left) · Cancel · Save (rightmost, default)** — follow each OS. Destructive actions (Move to Recycle Bin/Trash, Reload from Disk with edits) use `--danger` for the confirm button and **default focus on Cancel**. `Esc` = Cancel; `Enter` = default action. Focus is trapped while open and returned to the previously focused element on close.

Specific dialogs: Unsaved changes · File error (shows plain-language cause + file name, expandable technical detail) · Encoding conversion warning (lists characters that can't be represented) · Preferences · About.

### 6.9 Preferences

Two panes: **Theme** (System / Light / Dark radio list, applies instantly) and **Keyboard Shortcuts** (read-only table grouped by menu, with a filter field; shows `Ctrl` or `Cmd` based on OS; no edit affordances). On macOS this opens from the app menu (`Cmd+,`).
The Theme pane also contains the existing draft-caching control and a default-on
**English autocorrect** checkbox with explanatory text stating that it changes
typed text. The choice is saved with the other preferences and updates all open
and restored editor states. Keyboard Shortcuts explains how Undo reverses a
correction without removing its boundary.

### 6.10 About (Windows web modal)

Centered app icon (64px), "Vyas Notetaker" (15px/600), version (muted), copyright line, optional links, single **Close** button; `Esc` closes. macOS uses the system About panel with the same name, version, and copyright text.

---

## 7. States & feedback

| Situation                         | Treatment                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Unsaved changes                   | Dot on tab; (macOS) window "edited" indicator if available                                                                |
| Save in progress / failure        | Brief inline status-bar message ("Saved" for 1.5s); failures use the File error dialog, never a silent toast              |
| File missing on restore           | Tab shows a muted banner above the editor: "File not found — it may have been moved or deleted." with Close tab / Locate… |
| File changed on disk (if enabled) | Banner: "Changed on disk. Reload?" — never auto-reload over edits                                                         |
| Empty workspace (all tabs closed) | Centered muted prompt: New file · Open file · recent hint; **no** blank, unlabeled void                                   |
| Large file warning                | Banner when a file exceeds the configured threshold or has extremely long lines                                           |
| Decode errors                     | Banner + blocked silent save until the user chooses an encoding or acknowledges                                           |
| Loading restored tabs             | Active tab appears first; others show a subtle skeleton line until hydrated                                               |

---

## 8. Theming implementation

1. `tokens.css` defines the light set on `:root`; `[data-theme="dark"]` overrides; a `prefers-color-scheme` block applies dark only when `data-theme` is absent (System).
   New profiles and settings without a theme use Light, including the initial HTML. Explicit Light, Dark and System choices remain unchanged.
2. On theme change, set `data-theme` **and** call the window `setTheme()` so the title bar and macOS menu match; set `color-scheme` so scrollbars and form controls follow.
3. CodeMirror gets its theme from the same tokens (no separate palette).
4. Print uses `print.css`: white background, black text, monospace, no chrome, honors word wrap.
5. Known limit: the native Windows menu bar might not darken (Spike S3). If so, document it here rather than faking it with a web menu.

---

## 9. Accessibility

- **Keyboard:** every command reachable without a mouse; logical Tab order: toolbar → tab bar (arrow keys within) → editor → status bar; `F6` optionally cycles regions.
- **Editor Tab:** a single cursor inserts a literal tab; normal selections indent by one tab per affected line. Shift+Tab removes one leading tab or up to four spaces. A selection ending at the next line start excludes it. Multi-cursor/column selections remain unchanged with a notice, including virtual columns. IME composition is not intercepted. Escape then Tab within two seconds temporarily enables focus navigation; Ctrl+M (Alt+Shift+M on macOS) toggles Tab-focus mode. Other controls and comparison views retain normal Tab navigation.
- **Focus:** always visible (2px accent ring); never removed for mouse users in a way that breaks keyboard users (`:focus-visible`).
- **Screen readers:** `aria-label` on all icon-only buttons; live region (`aria-live="polite"`) announces "Saved", "3 of 12 matches", compare "Change 2 of 19"; tabs expose dirty state in their name.
- **Contrast:** targets in §4.1; test both themes.
- **Motion:** respect `prefers-reduced-motion`.
- **Zoom/DPI:** layouts verified at 100/125/150% on Windows and Retina on macOS.
- **Native parts** (menus, dialogs, title bar) inherit OS accessibility for free — another reason to keep them native.
- Test with Narrator + NVDA on Windows and VoiceOver on macOS in Scenario 24.

---

## 10. Platform checklist

| Area                    | Windows                    | macOS                                           |
| ----------------------- | -------------------------- | ----------------------------------------------- |
| Shortcut modifier shown | `Ctrl`                     | `⌘`, `⌥`, `⇧` glyphs                            |
| Recycle label           | "Move to Recycle Bin"      | "Move to Trash"                                 |
| Preferences location    | Top-level menu             | App menu, `⌘,`                                  |
| About location          | File menu                  | App menu                                        |
| Dialog button order     | Save · Don't Save · Cancel | Don't Save · Cancel · Save (default, rightmost) |
| Toolbar                 | Labeled                    | Icon-only                                       |
| Tabs                    | Rectangular                | Pill                                            |
| Window controls         | Native top-right           | Native traffic lights top-left                  |

---

## 11. Open design questions

1. Do the mockups' actual colors/sizes match §4? Replace proposed values with the mockup values.
2. Accept the native Windows title bar (cannot match a custom-drawn title bar exactly)? — spec Q28.
3. Does the macOS mockup want a unified title-bar/toolbar (overlay title bar) or a standard title bar with the toolbar below? Default here: standard title bar, toolbar below.
4. Line numbers, current-line highlight, and whitespace visibility — none are specified; add only if requested.
5. Empty-state design (§7) and file-banner designs are proposals not covered by the mockups.
6. Bundled monospace font vs system stack.
