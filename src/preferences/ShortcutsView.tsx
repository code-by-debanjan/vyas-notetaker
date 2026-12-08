import { useState } from "react";
import { isMac } from "../platform/ipc";
import { displayShortcut, shortcutRows } from "./shortcuts";
export function ShortcutsView() {
  const [filter, setFilter] = useState("");
  const rows = shortcutRows(isMac, filter);
  return <div className="shortcut-view">
    <p>In the document editor, Tab inserts a literal tab at a cursor or indents selected lines; Shift+Tab outdents.
      To move focus out, press Escape then Tab within two seconds, or toggle Tab-focus mode with <kbd>{isMac ? "Alt+Shift+M" : "Ctrl+M"}</kbd>.
      Tab indentation is unavailable with multiple cursors or column selection.</p>
    <p>English autocorrect can change known typos as you type. Use <kbd>{isMac ? "Cmd+Z" : "Ctrl+Z"}</kbd> once
      to restore the original word while keeping its boundary, or turn off English autocorrect in Preferences.</p>
    <input aria-label="Filter keyboard shortcuts" placeholder="Filter shortcuts" autoFocus value={filter} onChange={event => setFilter(event.target.value)} />
    <div className="shortcut-table"><table><thead><tr><th scope="col">Menu</th><th scope="col">Command</th><th scope="col">Shortcut</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}><td>{row.group}</td><th scope="row">{row.label}</th><td>{row.bindings.length ? row.bindings.map(key => <kbd key={key}>{displayShortcut(key, isMac)}</kbd>) : "None"}</td></tr>)}</tbody>
    </table>{!rows.length && <p role="status">No matching shortcuts</p>}</div>
  </div>;
}