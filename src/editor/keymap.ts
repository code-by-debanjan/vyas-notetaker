import { commands, shortcuts } from "../commands/registry";
import { isMac } from "../platform/ipc";
import { reportError } from "../state/ui";

function matches(event: KeyboardEvent, shortcut: string) {
  const parts = shortcut.split("+");
  const key = parts.pop()!;
  return event.ctrlKey === parts.includes("Ctrl") && event.metaKey === parts.includes("Cmd") &&
    event.altKey === parts.includes("Alt") && event.shiftKey === parts.includes("Shift") &&
    (event.key.toLowerCase() === key.toLowerCase() || (key === "]" && event.code === "BracketRight") || (key === "[" && event.code === "BracketLeft"));
}
export function installLocalShortcuts() {
  const listener = (event: KeyboardEvent) => {
    if (event.isComposing || event.defaultPrevented) return;
    if (document.querySelector("dialog[open]")) return;
    for (const [id, definition] of Object.entries(shortcuts)) {
      if (!("frontendLocal" in definition) || !definition.frontendLocal) continue;
      const keys = [isMac ? definition.mac : definition.win, ...definition.secondary];
      if (keys.some(key => key && matches(event, key))) {
        event.preventDefault(); void commands.run(id).catch(reportError); return;
      }
    }
  };
  document.addEventListener("keydown", listener);
  return () => document.removeEventListener("keydown", listener);
}