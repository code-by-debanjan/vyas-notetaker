import { useEffect, useRef } from "react";
import { commands } from "../commands/registry";
import { reportError, useUI } from "../state/ui";
import { useSettings } from "../state/settings";
import { ShortcutsView } from "./ShortcutsView";
export function PreferencesDialog() {
  const open = useUI(state => state.preferences);
  const busy = useUI(state => state.busy);
  const settings = useSettings();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal(); return () => { dialog.current?.close(); if (previous?.isConnected) previous.focus(); };
  }, [!!open]);
  if (!open) return null;
  return <dialog ref={dialog} className={open === "shortcuts" ? "preferences-wide" : ""} aria-labelledby="preferences-title" onCancel={event => { event.preventDefault(); void commands.run("preferences.close"); }}
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); void commands.run("preferences.close"); } }}>
    <h2 id="preferences-title">Preferences</h2>
    <div className="preferences-tabs" role="tablist" aria-label="Preferences sections">
      <button role="tab" aria-selected={open === "theme"} onClick={() => { void commands.run("app.preferences"); }}>Theme</button>
      <button role="tab" aria-selected={open === "shortcuts"} onClick={() => { void commands.run("preferences.shortcuts"); }}>Keyboard Shortcuts</button>
    </div>
    {open === "shortcuts" ? <ShortcutsView /> : <><fieldset><legend>Theme</legend>
      {(["system", "light", "dark"] as const).map(theme => <label className="option-row" key={theme}>
        <input type="radio" name="theme" checked={settings.theme === theme} onChange={() => { void commands.run("preferences.theme", theme); }} />
        {theme === "system" ? "System" : theme === "light" ? "Light" : "Dark"}
      </label>)}
    </fieldset>
    <label className="option-row"><input type="checkbox" checked={settings.syntaxHighlighting} disabled={busy} aria-describedby="syntax-highlighting-help"
      onChange={event => { void commands.run("preferences.syntaxHighlighting", event.target.checked).catch(reportError); }} />Syntax highlighting</label>
    <p id="syntax-highlighting-help">Color programming and script files (including PowerShell, Bash and CMD), web files, Markdown and structured data/configuration formats by their names or extensions. This never changes the text; Bold and Markdown-aware editing remain available when coloring is off.</p>
    <label className="option-row"><input type="checkbox" checked={settings.draftCaching} disabled={busy} onChange={event => { void commands.run("preferences.drafts", event.target.checked).catch(reportError); }} />Cache unsaved drafts (plaintext)</label>
    <label className="option-row"><input type="checkbox" checked={settings.englishAutocorrect} disabled={busy} aria-describedby="english-autocorrect-help"
      onChange={event => { void commands.run("preferences.englishAutocorrect", event.target.checked).catch(reportError); }} />English autocorrect</label>
    <p id="english-autocorrect-help">Automatically changes known English typos as you type in text and Markdown notes, using a small offline list. Undo restores the original word without removing its boundary. This is not a full spell-checker.</p></>}
    <footer><button onClick={() => { void commands.run("preferences.close"); }}>Close</button></footer>
  </dialog>;
}