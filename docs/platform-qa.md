# Platform QA

These are manual acceptance gates, not claimed automated passes. No CI is enabled.
Mockup images are unavailable, so pixel-for-pixel comparison remains blocked.

## Windows

- [ ] Launch with `npm run tauri dev`; verify native title/menu bars, window controls and app icon.
- [ ] Verify Windows 11 Snap Layouts from the native maximize button; Win10 snapping separately.
- [ ] At 100/125/150% OS scaling, resize to 640x400 and check toolbar, tabs, panels, dialogs and status.
- [ ] Test native accelerators once per press with editor, dialog and toolbar focus.
- [ ] Test real clipboard, file pickers, UTF-16/CRLF round-trips and read-only/error dialogs.
- [ ] Confirm dark native-menu limitation if present; do not replace with a web menu.
- [ ] Test native close, Exit and Alt+F4 with dirty documents and cancelled/failed Save As.
- [ ] Force-terminate after the draft debounce, relaunch and check active/inactive/untitled recovery.
- [ ] Open files via CLI and a second process, including relative paths and more than 50 inputs.

## macOS

- [ ] Compile/run on macOS; verify standard title bar, traffic lights and no in-window menu duplicate.
- [ ] Verify About/Preferences/Hide/Quit in app menu, Services and Window menu behavior.
- [ ] Verify Cmd+Q uses unsaved approval; test Dock reopen after window close.
- [ ] Verify icon toolbar, pill tabs, Option drag/keyboard conventions and Cmd+Opt+F Replace.
- [ ] Verify System theme follows live OS changes and explicit theme updates native chrome.
- [ ] Repeat print, clipboard, encoding, sessions/recovery and filesystem tests on APFS.
- [ ] Test VoiceOver, Retina layout and reduced motion.

## Release Gates

- [ ] Physical Print/Print Now dialog/output/pagination on both OSes; owner accepts Q7 fallback.
- [ ] Narrator/NVDA/VoiceOver walkthrough and measured contrast/DPI review.
- [ ] Release cold start including restore, full process-tree idle memory and installer size.
- [ ] Clean-machine Windows installation and signed/notarized macOS installation.
- [ ] Owner provides signing identity, security contact, minimum OS/WebView policies and approvals.

## Local Browser Evidence

Scenario 22 production preview: DOM layout at 1200x800, 800x600 and 640x400 had
no document overflow; toolbar stayed 40px and labels collapsed at 640px. The
worker-backed search returned two matches. These are not native DPI/Snap tests.