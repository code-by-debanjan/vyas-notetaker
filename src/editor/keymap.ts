import { commands, shortcuts } from "../commands/registry";
import { isMac, isWindows } from "../platform/ipc";
import { reportError } from "../state/ui";

function matches(event: KeyboardEvent, shortcut: string) {
  const parts = shortcut.split("+");
  const key = parts.pop()!;
  return event.ctrlKey === parts.includes("Ctrl") && event.metaKey === parts.includes("Cmd") &&
    event.altKey === parts.includes("Alt") && event.shiftKey === parts.includes("Shift") &&
    (event.key.toLowerCase() === key.toLowerCase() || (key === "]" && event.code === "BracketRight") || (key === "[" && event.code === "BracketLeft"));
}
// WebView2 keeps keyboard focus and never hands keys to the native menu, so on Windows the
// menu shortcuts are handled here instead (the menu shows them without registering accelerators).
// Alt+F4 is left to the system, which already routes it through the close-request flow.
function handledHere(id: string, definition: (typeof shortcuts)[keyof typeof shortcuts]) {
  if ("frontendLocal" in definition && definition.frontendLocal) return true;
  if (("editorLocal" in definition && definition.editorLocal) || ("tabLocal" in definition && definition.tabLocal)) return false;
  return isWindows && id !== "app.quit";
}
export function installLocalShortcuts() {
  const listener = (event: KeyboardEvent) => {
    if (event.isComposing || event.defaultPrevented) return;
    if (document.querySelector("dialog[open]")) return;
    for (const [id, definition] of Object.entries(shortcuts)) {
      if (!handledHere(id, definition)) continue;
      const keys = [isMac ? definition.mac : definition.win, ...definition.secondary];
      if (keys.some(key => key && matches(event, key))) {
        // Always swallow the key so WebView2's own Ctrl+R/Ctrl+P/Ctrl+F handling never runs.
        event.preventDefault();
        void commands.run(id).catch(reportError);
        return;
      }
    }
  };
  document.addEventListener("keydown", listener);
  return () => document.removeEventListener("keydown", listener);
}