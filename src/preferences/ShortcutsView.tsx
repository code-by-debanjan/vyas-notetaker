import { useState } from "react";
import { isMac } from "../platform/ipc";
import { displayShortcut, shortcutRows } from "./shortcuts";
export function ShortcutsView() {
  const [filter, setFilter] = useState("");
  const rows = shortcutRows(isMac, filter);
  return <div className="shortcut-view">
    <input aria-label="Filter keyboard shortcuts" placeholder="Filter shortcuts" autoFocus value={filter} onChange={event => setFilter(event.target.value)} />
    <div className="shortcut-table"><table><thead><tr><th scope="col">Menu</th><th scope="col">Command</th><th scope="col">Shortcut</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}><td>{row.group}</td><th scope="row">{row.label}</th><td>{row.bindings.length ? row.bindings.map(key => <kbd key={key}>{displayShortcut(key, isMac)}</kbd>) : "None"}</td></tr>)}</tbody>
    </table>{!rows.length && <p role="status">No matching shortcuts</p>}</div>
  </div>;
}