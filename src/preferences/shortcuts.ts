import { shortcuts } from "../commands/registry";
export function shortcutRows(mac: boolean, filter = "") {
  const query = filter.toLocaleLowerCase();
  return Object.entries(shortcuts).map(([id, definition]) => {
    const prefix = id.split(".")[0];
    const group = id === "app.preferences" ? "Preferences" : id === "app.quit" && !mac ? "File" :
      ({ file: "File", edit: "Edit", search: "Search", format: "Format", encoding: "Encoding", preferences: "Preferences", tools: "Tools", tab: "Tabs", compare: "Compare", app: "Application" } as Record<string, string>)[prefix] ?? prefix;
    const label = mac && id === "file.trash" ? "Move to Trash" : definition.label;
    const primary = mac ? definition.mac : definition.win;
    return { id, group, label, bindings: [...new Set([primary, ...definition.secondary].filter((key): key is string => !!key))] };
  }).filter(row => `${row.group} ${row.label} ${row.bindings.join(" ")}`.toLocaleLowerCase().includes(query))
    .sort((first, second) => first.group.localeCompare(second.group) || first.label.localeCompare(second.label));
}
export function displayShortcut(shortcut: string, mac: boolean) {
  return mac ? shortcut.replace(/Cmd\+/g, "\u2318").replace(/Alt\+/g, "\u2325").replace(/Shift\+/g, "\u21e7").replace(/Ctrl\+/g, "\u2303") : shortcut;
}