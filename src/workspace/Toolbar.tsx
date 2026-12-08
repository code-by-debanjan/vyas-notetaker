import { Bold, FilePlus2, FolderOpen, Save, Scissors, Copy, ClipboardPaste, Undo2, Redo2, Search, type LucideIcon } from "lucide-react";
import { commands, shortcuts, type CommandId } from "../commands/registry";
import { isMac } from "../platform/ipc";
import { useDocuments } from "../state/documents";
import { useClipboard } from "../state/clipboard";
import { useUI, reportError } from "../state/ui";
import { useCompare } from "../state/compare";
import { useSearch } from "../state/search";

function ToolbarButton({ id, icon: Icon }: { id: CommandId; icon: LucideIcon }) {
  const definition = shortcuts[id];
  const shortcut = isMac ? definition.mac : definition.win;
  const tooltip = `${definition.label}${shortcut ? ` (${shortcut})` : ""}`;
  return <span className="tool-target">
    <button type="button" aria-label={definition.label} aria-disabled={!commands.enabled(id)}
      disabled={!commands.enabled(id)} onMouseDown={event => event.preventDefault()}
      onClick={() => { void commands.run(id).catch(reportError); }}>
      <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
      <span className="tool-label">{definition.label.replace("...", "")}</span>
    </button>
    <span className="tooltip" role="tooltip">{tooltip}</span>
  </span>;
}
export function Toolbar() {
  useDocuments(state => state.document);
  useClipboard(state => state.hasText);
  useUI(state => state.busy);
  useUI(state => state.restoring);
  useCompare(state => state.active);
  const term = useSearch(state => state.term);
  const groups: [CommandId, LucideIcon][][] = [
    [["file.new", FilePlus2], ["file.open", FolderOpen], ["file.save", Save]],
    [["edit.cut", Scissors], ["edit.copy", Copy], ["edit.paste", ClipboardPaste]],
    [["edit.undo", Undo2], ["edit.redo", Redo2]], [["format.bold", Bold]], [["search.find", Search]],
  ];
  return <div className={`toolbar ${isMac ? "mac" : "windows"}`} role="toolbar" aria-label="Document commands">
    {groups.map((group, index) => <div className="tool-group" key={index}>
      {group.map(([id, icon]) => <ToolbarButton key={id} id={id} icon={icon} />)}
    </div>)}
    {isMac && <input className="mac-search" type="search" aria-label="Search document" placeholder="Search" value={term}
      title={`Find (${shortcuts["search.find"].mac})`} disabled={!commands.enabled("search.find")}
      onChange={event => { void commands.run("search.query", event.target.value); }}
      onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void commands.run("search.find"); } }} />}
  </div>;
}