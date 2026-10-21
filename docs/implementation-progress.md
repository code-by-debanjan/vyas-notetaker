# Implementation progress

CI is intentionally not configured. Scenario commits use `[skip ci]`.
Windows is the development host; macOS execution is a remaining release gate.
The supplied visual mockups are unavailable; Design.md tokens are provisional.

## Scenario 0 - feasibility

The executable harness is in `spikes/feasibility`. Run `npm ci` and
`npm run tauri dev` there. Browser-only probes use `npm run dev`.
`npm run build` and `cargo check` passed on Windows.

| Spike | Evidence and decision                                                                                                                                                                                                               | Remaining verification                                                                         |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| S1    | Native test menu + event counter compiles. Choose label-only accelerators for editor-local editing commands; CodeMirror/browser owns editing keys, menu clicks dispatch command IDs. This avoids dual registration by construction. | Physical shortcuts with WebView focus on Windows and macOS; event counter must increment once. |
| S2    | Print probe uses `window.print()` with print CSS. API availability is not proof of correct spool output.                                                                                                                            | System print dialog/output on Windows and macOS; printing is Scenario 10, not Phase A.         |
| S3    | Keep a native decorated window and native menu. Recommend accepting an OS-colored/light Windows menu if it does not darken. No web-menu substitute.                                                                                 | Visual Win10/Win11 dark-menu check.                                                            |
| S4    | Reviewed current dialog plugin docs: boolean convenience APIs are insufficient to establish a portable custom three-result prompt. Use the documented web-modal fallback with distinct Save/Discard/Cancel results.                 | Native plugin custom-result experiment remains open; web prompt will be tested in Scenario 7.  |
| S5    | WebView has no portable silent-print API. Recommend Print Now opens the print dialog; do not invoke shell print verbs.                                                                                                              | Owner acceptance of Q7 and printer QA in Scenario 10.                                          |
| S6    | Browser CodeMirror 5 MiB single-line probe: wrap off 7.8 ms, wrap on 1066.2 ms to next animation frame (one local sample, not a benchmark). Disable wrapping when a line exceeds 20,000 characters.                                 | Repeat in WebView2 and WKWebView, including typing latency.                                    |

Recommended Q7: print dialog fallback. Q28: native Windows title bar.
Q29: accept OS menu colors. These recommendations are provisional, not
stakeholder approvals. Scenario 0 is locally build-verified, **not cross-platform
signed off**. Subsequent Phase A work uses these conservative fallbacks.

Dependencies: CodeMirror (MIT) supplies proven editor/history/virtualization;
Tauri and its official plugins (MIT/Apache-2.0) supply the native host.
Scaffolding uses the current React 19/TypeScript/Vite template rather than
downgrading to the spec's illustrative React 18 version.

## Scenario 1 - scaffold and window

Root app scaffold builds (`npm run build`, `cargo check`). Native decorated
1000x700 window, 640x400 minimum, OS theme follow, official window-state plugin,
single-instance focus, bundled Vyas icons, strict release CSP, frozen prototype,
external navigation/popup rejection and main-only capabilities. No fs/shell or
direct opener permissions. Local security test passes. Dialog/clipboard/OS
plugins are installed for Phase A; no speculative permissions for future features.

Baseline frontend: 220.10 kB JS / 68.87 kB gzip, 1.85 kB CSS (production build).
Native installer size, full process-tree idle memory and cold-start-to-paint
measurements remain pending; debug build timings are not release baselines.
Window position/size persistence and macOS launch require interactive QA.
Icons reuse the existing Vyas Flutter artwork, not the scaffold Tauri logo.

## Scenario 2 - native menu infrastructure

`shared/shortcuts.json` feeds native accelerators and the typed frontend
registry. Rust keeps a validated ID-to-item registry; frontend document/settings
subscriptions batch menu patches. File New/Save and Format Word Wrap exercise the
pipeline, with macOS app and Window menu branches and no web-rendered menu.
Preferences stays disabled until its scenario. Save is a stub in this milestone.
`cargo check`, `npm run build` and two dispatch/menu-state tests pass.
Zustand (MIT) provides the shared reactive state; Vitest 4.1.12 (MIT) is a
local dev dependency, with no workflow. `npm audit` reports zero vulnerabilities.
On this Windows host use canonical `C:` casing for npm paths; lower-case `c:`
produced a Vitest worker/module identity mismatch before test collection.
Native physical accelerator checks on both OSes remain a manual QA gate.

## Scenario 3 - single-document editor

One CodeMirror EditorView displays an immutable document EditorState with history,
selection, encoding/EOL metadata and a saved-text handle for exact dirty tracking.
Undo/Redo command and native menu availability use CodeMirror history depths.
Editing keys are generated from shared definitions; native items display labels
without registering competing editing accelerators. Bidi/zero-width control
characters are highlighted; wrapping is guarded for existing very long lines.
Four focused tests, frontend build and native compile check pass. Browser preview
renders the editor. Integrated-browser synthetic typing/fill did not reliably
exercise history, so physical keyboard/WebView testing remains required.

## Scenario 4 - core file operations

Native Open/Save dialogs grant paths in Rust; no arbitrary frontend paths are
accepted for writes. BOM-first decoding with UTF-8 validation/chardetng fallback,
UTF-16 LE/BE support, encoding-loss checks, normalized editor newlines and restored
LF/CRLF/CR on Save. Metadata plus UTF-8 content uses length-prefixed raw-byte IPC,
not huge JSON strings. File I/O/encoding run on blocking workers. Saves use a
same-directory private tempfile, flush/fsync, permission preservation and atomic
replacement; symlinks resolve to their targets. Timestamp/size conflicts and
decode-error overwrites fail with a structured error. Save As to a different
file remains possible. Snapshot identity prevents a save from clearing newer edits.
New/Open/Save/Save As menu IDs use the registry; file errors use a focus-trapped
native HTML dialog, and decode errors show a banner. Four native integrity tests,
six frontend tests, frontend build and security gate pass. Native picker flows
and macOS filesystem semantics remain interactive QA tasks. The 100 MiB hard
limit and refusal of NUL-heavy binaries are conservative initial policies.

Dependencies: encoding_rs/chardetng (Apache-2.0/MIT) for proven encoding codecs
and detection, tempfile (MIT/Apache-2.0) for safe atomic staging, dunce
(CC0-1.0) for usable canonical Windows paths. Lockfiles capture exact resolutions.
Vite currently warns about a ~501 kB JS chunk; optimize in Scenario 25.

## Scenario 5 - clipboard toolbar

One platform-aware toolbar dispatches command IDs, with labeled Windows buttons,
macOS icon-only buttons, responsive label collapse, delayed shortcut tooltips and
shared disabled states. Selection-derived Cut/Copy and clipboard-presence Paste
use the same IDs as the native menu and editor keymap. Clipboard content is never
polled, logged or retained in the store: only a presence boolean is retained;
refresh occurs on focus and after copy/cut. Failed clipboard writes do not delete
text; async cut/paste checks the original document/state before editing.
Lucide React (ISC) supplies tree-shaken, consistent icons. Search stays visibly
disabled until the search scenarios. Nine frontend tests, native compile check
and frontend build pass. Native Windows process was observed with title Vyas
Notetaker (~31 MB host working set, excludes WebView2 processes, not a full idle
baseline). Physical OS clipboard/menu/keyboard parity remains a manual QA gate.

## Scenario 6 - multiple tabs

Ordered documents + active ID share one EditorView. Each document retains its
EditorState/history/selection and scroll offsets. New/Open append instead of
replacing edits; opening the same canonical path activates its existing tab.
Tabs support roving keyboard focus, horizontal scrolling, pinned Add, HTML5
drag reorder and Ctrl+Tab/reverse cycles from shared shortcut definitions.
Native file/tab menu state follows the active document. Long names shorten in
the middle; bidi/control characters in names are escaped for safe display.
Closing the final tab yields New/Open actions instead of an unlabeled blank area.
Eleven frontend tests, frontend build, Rust compile and editor diagnostics pass.
Pointer drag, real scroll restoration and platform shortcut remaps remain manual
QA. Unsaved-close interception follows immediately in Scenario 7.

## Scenario 7 - unsaved-change handling

Dirty tabs show a dot that becomes Close on hover/focus. Save/Don't Save/Cancel
uses the S4 web-dialog fallback with OS button order, focus trapping/restoration
and explicit Escape/native cancel handling. Close-tab, Windows native close/Exit,
macOS Quit and exit requests all route through the same approval flow. Rust
prevents close/exit until frontend approval; successful approval closes the window
and exits the app. Cancellation, failed saves and save-picker cancellation leave
documents intact. Any new edit invalidates prior discard/save approval.
File/tab mutations are disabled during close/save so simultaneous close requests
cannot create competing prompts. Save As refuses a destination open in another tab.

Final local validation: **17 frontend tests**, **4 Rust tests**, production
frontend build, no editor diagnostics, security-config test and `npm audit`
(zero advisories). Browser checks confirmed Cancel preserves edits, explicit
Escape handling dismisses, typing drives dirty/Undo states, tab switching retains
text and registry-routed Undo acts on the selected document. DOM bounds at
1200x800, 640x400 and 390x844 showed no document overflow and a contained modal.
The integrated browser returned stale paints on resized screenshots and did not
reliably dispatch physical keyboard events; screenshots are not DPI sign-off.
Native picker/shortcut/close interactions, macOS compilation/runtime and release
size/startup/full-memory baselines remain open QA gates, not claimed passes.

GitHub API reported **zero workflows**. No CI files were created; each scenario
is committed and pushed in order with `[skip ci]`. The initial milestone stopped
after Scenario 7; subsequent milestones are recorded below. Draft/recovery support
is recorded in Scenario 18 below.

## Scenario 8 - extended file operations

Save Copy/All, reload, safe same-directory rename, system trash, reveal/default
viewer, Close All and Close Multiple are wired through shared command IDs.
Multi-close uses one batched approval; Cancel preserves the whole tab set.
Native trash confirmation runs in Rust; risky executable/script/shortcut viewer
launches are refused. Rename uses exclusive hard-link creation plus unlink to
avoid overwriting on either OS; unsupported filesystems fail without removing
the source. Trash (MIT) is the only added crate. Five Rust tests, three targeted
frontend tests and production build pass. Native interactive/macOS QA remains open.

## Scenario 9 - any file type

All 89 Appendix A filters live in one shared JSON table consumed by the native
dialog builder and a typed frontend module. All types is first for Open, Save As
and Save Copy; CSV/TSV is included. Filter selection never changes encoding or
plain-text content handling. The mapping remains the spec's proposed mapping,
not a new stakeholder approval. Filter ordering/completeness tests and native
compile check pass; native dropdown presentation remains manual QA.

## Scenario 10 - printing

Print builds a textContent-only print surface from the active snapshot; print CSS
hides chrome and honors wrapping. macOS uses the native WebView print fallback.
Print Now intentionally opens the same dialog per the provisional S5 decision;
no shell helpers or silent printing are exposed. Literal hostile-text/cleanup test,
frontend build and native compile pass. Printer output, pagination and macOS
dialog behavior remain manual QA; Q7 still needs owner acceptance.

## Scenario 11 - encoding menu

Set As rereads granted disk bytes after dirty-document approval; Convert To keeps
text and changes only target metadata. Untitled documents set their save encoding.
A shared 40-entry catalog drives grouped native check items and command metadata.
Rust resolves Windows ANSI with GetACP (one isolated no-pointer unsafe call);
macOS uses the proposed Windows-1252 fallback. Unrepresentable conversions are
refused before changing state. Encoding dirtiness survives text/selection history.
Six Rust tests, focused conversion tests, native compile and frontend build pass.
UTF-32 and additional OEM pages remain backlog; macOS ANSI policy is provisional.

## Scenario 12 - extended Edit

Delete, Select All and per-document Begin/End Select use CodeMirror transactions.
Primary/secondary editing keys derive from shared definitions without native
double-binding. Date/time insertion and path/name/directory copy implement the
spec's proposed Q8 contents; path copies disable on untitled documents. Focused
selection/clipboard tests, frontend build and native menu compile pass.

## Scenario 13 - Format

Word Wrap and font size are app-wide; wrapping defaults off and font size resets
to 14 with the documented clamped step list. Ctrl/Cmd + =/-/0 uses the proposed
bindings. Rust validates and atomically persists settings in app-config JSON;
initial hydration avoids overwriting edits made during loading. Browser tests do
not touch real app settings. End-of-Phase-B gate: 27 frontend tests, 7 Rust tests,
production build and security-config test pass. Scope/default/persistence choices
follow the spec's proposals; macOS/native shortcut QA remains open.

## Scenario 14 - search engine and incremental search

Pure Normal/Extended/Regex matching, Unicode word boundaries, captures, zero-width
matches and directional/wrapped navigation are worker-backed. Workers terminate
after one second; stale searches cancel and cannot replace newer results. Live
matches cap at 20,000 with an overflow indicator. Inline Find, match-case, F3/
Shift+F3, Escape/focus return and token-backed CodeMirror decorations are wired.
Engine/navigation/worker-timeout tests, frontend worker build and native menu
compile pass. Worker behavior in both native WebViews remains an interactive gate.

## Scenario 15 - full Find and Replace

The movable non-modal panel has Find/Replace tabs, all options and mode controls,
inline regex errors and resize containment. Regex/Extended replacement, captures,
single-step Replace All and stale-result refusal are tested. Replacement refuses
truncated result sets instead of silently replacing only the visible cap.
Volatile/select queries use transient workers without mutating stored query,
history or decorations. Ctrl+F opens the full panel; macOS Replace is Cmd+Opt+F
to avoid Hide. These are the proposed Q11/Q27 mappings. Phase C gate: 34 frontend
tests, worker/frontend build and native menu compile pass; physical WebView QA open.

## Scenario 16 - Compare Files

Similar (Apache-2.0) performs deadline-limited Myers line diff on a blocking Rust
thread with 10 MiB/input and hunk caps. The three picker modes create immutable
snapshots; disk picks use the existing Rust decoder before raw binary diff IPC.
Two read-only virtualized panes provide +/-/~ gutters, tints, scroll sync,
change navigation/counts and close/cancel. Source edit commands disable during
Compare. Late results are ignored after cancellation (the bounded Rust task may
continue until its deadline). Compared-tab changes do not mutate snapshots.
Rust count/5 MiB tests, frontend cancellation test and builds pass. Native UI/
macOS alignment and performance QA remain open.

## Scenario 17 - named sessions

Native dialogs load/save versioned JSON containing only paths/encoding/BOM.
Rust validates the complete schema, paths, codecs, 50-tab cap and 1 MiB limit
before exposing a session. Session saves are atomic. Frontend preloads every
entry before openMany replacement; failures preserve the current workspace.
Missing files become recoverable placeholders. Loading defaults to replace with
one unsaved batch prompt; internal openMany also supports adding sessions.
Schema/atomic-load/missing-placeholder tests and builds pass (10 Rust tests).
Named sessions exclude untitled text and reveal file paths if shared.

## Scenario 18 - automatic restore and drafts

Rust atomically writes path-only session metadata after bounded plaintext draft
files; save/discard cleanup follows the metadata commit. Drafts are app-owned,
20 MiB/document, 100 MiB total, with orphan-age cleanup and private Unix directory
permissions (Windows inherits per-user app-data ACLs). Snapshot paths must already
be authorized. Binary payloads avoid JSON-encoding document text.
The active tab hydrates before interaction; inactive tabs hydrate on activation,
Save or Close. Drafts, cursor, scroll, metadata dirtiness and missing-file state
restore independently of named sessions. Serialized frontend writes prevent stale
snapshots winning. Approved quit flushes explicit discard choices without retaining
discarded text/encoding. CLI/second-instance/macOS file-open events use a bounded
validated queue and only open tabs. Draft caching defaults on, with the preference
control added in Scenario 19; plaintext is not encryption.
Recovery packet/hydration/lifecycle tests, 12 Rust tests, build and security gate
pass. Real forced-termination/relaunch and native OS-event QA remain open.

## Scenario 19 - Theme preferences

System/Light/Dark apply CSS tokens, form/scrollbar color-scheme and native window
theme live; System removes the override and follows OS media/theme behavior.
Preferences persist atomically and approved quit flushes pending settings.
Plaintext draft caching can be disabled only after pending content hydrates;
recovery cleanup completes without discarding in-memory edits. The native menu
keeps OS coloring, including any accepted Windows light-menu limitation. Theme/
close/recovery tests, frontend build and native menu compile pass.

## Scenario 20 - shortcut reference

Preferences now includes a searchable read-only table grouped by command/menu
family. OS primary and secondary bindings come directly from shared definitions,
including generated encoding actions; macOS glyphs and Trash labels are adapted.
A local test checks literal native-menu IDs have definitions. Reference/coverage
tests, frontend build and native compile pass. No CI workflow is enabled.

## Scenario 21 - About

Windows File/About opens a focus-trapped icon/name/version/copyright dialog;
version comes from the native app API (config-derived in browser preview).
macOS uses native AboutMetadata in the app menu. Copyright is copied exactly
from the repository license rather than invented. Escape/Close return focus.
Phase E gate: 46 frontend tests, production build, native compile and security
test pass; macOS About panel remains unexecuted on this Windows host.

## Scenario 22 - Windows polish

Native decorations/Snap ownership stay intact. Tab controls now reflect busy
state, keyboard reorder works from tab focus and shortened names preserve long
extensions with escaped bidi/control characters. A fresh production preview
passed DOM bounds at 1200/800/640px, label collapse and a real worker search.
Platform tests and frontend build pass. The manual DPI/Snap/visual acceptance
gates are in platform-qa.md; unavailable mockups prevent pixel-match sign-off.

## Scenario 23 - macOS polish

Compact 32px icon controls and a wide-window search field complement pill tabs.
Native close is distinguished from Quit: after approval, macOS closes documents
and hides the window so Dock reopen shows a fresh workspace; Cmd+Q still exits
through unsaved approval. Reopen/second-instance paths show and focus the window.
Native title defaults, app-menu placement and conflict-remapped shortcuts remain
intact. Platform/close tests, frontend build and Windows native compile pass.
macOS compilation, Dock behavior, Retina and visual matching remain unexecuted
acceptance gates in platform-qa.md; this is implementation, not macOS sign-off.

## Scenario 24 - status and accessibility

The 24px read-only status bar derives Ln/UTF-16 Col, encoding/BOM, EOL, type and
zoom from document/settings state. Cursor updates are frame-throttled; Saved uses
a separate polite announcement. F6 cycles workspace regions and modal dialogs
block local workspace shortcuts. Token-based contrast checks parse actual CSS via
PostCSS and Color.js (MIT dev-only): primary/muted text, focus/boundaries, errors,
accent text and composited selection/search/diff tints pass in both themes.
Borders/dark muted text were corrected from the proposed palette. All 53 frontend
tests and production build pass. Screen-reader, real DPI and full keyboard audits
remain the manual gates in platform-qa.md, not claimed accessibility certification.

## Scenario 25 - performance and large files

Native menu sync now serializes changed-only patches; cursor-only updates no
longer resend the whole registry. Compare navigation updates decorations/scroll
without rebuilding both large editors. Optional views/dialogs load lazily. A long
paste disables wrapping safely when it introduces a >20,000-character line.
State-only local sample (not paint latency): 5 MiB multiline creation 86.06 ms,
edit+status average 0.04 ms; 5 MiB single-line creation 3.24 ms, average 0.03 ms.
The bounded native diff tests complete in ~0.4 s combined. Main JS fell from
~592 kB to ~562 kB after lazy UI extraction; the size warning remains visible.
56 frontend tests, production build and large-diff tests pass. Native typing/
paint latency, release cold-start including restore, full process-tree idle
memory and installer comparison are not yet certified; release/macOS measurement
gaps remain explicit in platform-qa.md. State timing is not a substitute for them.

## Scenario 26 - column selection

CodeMirror rectangularSelection/crosshairCursor and multi-range drawing provide
Alt-drag blocks. Alt+Shift+B enables per-document keyboard column mode; arrows/
Home/End extend visual-column rectangles, typing/paste pads short rows, and
Backspace/Delete edit the block in one transaction. Mouse geometry retains
virtual columns through mouse-up for the same padding behavior. Tab/grapheme
offsets use CodeMirror countColumn/findColumn; endpoints snap to its boundaries.
Keyboard rectangles cap at 10,000 rows/100,000 columns. Ordinary Begin/End Select
and column mode clear one another; status exposes active column mode.
Ragged-line, tab, virtual-delete, pointer-geometry and undo tests plus production
build pass. Physical Alt-drag/crosshair behavior on both OSes remains manual QA.

## Scenario 27 - packaging preparation

Host-specific local runners execute tests/audits/notices, build Windows NSIS/MSI
or macOS app/DMG and generate fresh-artifact SHA-256 manifests. Platform config
keeps WebView2 bootstrapper handling, rejects downgrades and enables macOS hardened
runtime with a provisional macOS 14 floor. No CI or updater was enabled.
Local Windows packaging completed all gates: unsigned NSIS 2,172,166 bytes and
MSI 3,158,016 bytes, both inspected NotSigned. 537 dependency notices were generated;
38 require license-text review. npm audit is clean; five Cargo Linux-stack warnings
remain visible. See release-preparation.md for hashes and audit triage.
**Not complete as a release:** signing credentials, notarization/macOS build,
CI-only artifact policy, license/security review and clean-machine installation
are external gates. No unsigned artifact is represented as a production release.

## Scenario 28 - backlog and final reconciliation

The roadmap now records a decision/dependency and independent acceptance gate
for each v2 item. Proposed Insert/path-copy content is already implemented;
remaining approval is not mislabeled as missing code. Folder workspaces, multi-file
search, watchers, extra codecs, undefined View/Help actions, merge tooling, Linux
and updater work remain deliberately gated, not silently shipped.
The main spec records implemented defaults without declaring policy approval.
CI remains disabled. Local Windows development installers exist, while signed
cross-platform release sign-off and the explicitly listed platform/performance/
license/security gates remain incomplete. Final checks and repository sync are
recorded by the completion response; see release-preparation.md for artifact evidence.

Final local package gate: 60 frontend tests, 12 Rust tests, security-config and
packaging Node tests, frontend build and Windows NSIS/MSI builds pass. npm audit
is clean; the five documented Cargo warnings remain. Final production-preview
DOM events verified worker search, Replace All + single Undo and a 24px status
bar with no document overflow at 640x400. The native Windows dev window launched
with the expected title and no reported startup error. These are smoke checks,
not the remaining clean-machine, physical-input, macOS or release certifications.
