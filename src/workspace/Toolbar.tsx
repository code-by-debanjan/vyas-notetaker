import { Bold, List, ListOrdered, FilePlus2, FolderOpen, Save, Scissors, Copy, ClipboardPaste, Undo2, Redo2, Search, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { commands, shortcuts, type CommandId } from "../commands/registry";
import { isMac } from "../platform/ipc";
import { useDocuments } from "../state/documents";
import { useClipboard } from "../state/clipboard";
import { useUI, reportError } from "../state/ui";
import { useCompare } from "../state/compare";
import { useSearch } from "../state/search";
import { useListStyles } from "../state/listStyles";
import { listStyles } from "../editor/lists";

function ToolbarButton({ id, icon: Icon }: { id: CommandId; icon: LucideIcon }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const target = useRef<HTMLSpanElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const styles = useListStyles();
  const kind = id === "format.bulletedList" ? "bullet" : id === "format.numberedList" ? "numbered" : null;
  const enabled = commands.enabled(id);
  const definition = shortcuts[id];
  const shortcut = isMac ? definition.mac : definition.win;
  const tooltip = `${definition.label}${shortcut ? ` (${shortcut})` : ""}${kind ? " \u2014 right-click for styles" : ""}`;
  function closeMenu(restoreFocus: boolean) {
    setMenuOpen(false);
    if (restoreFocus && returnFocus.current?.isConnected) returnFocus.current.focus();
  }
  function openMenu() {
    if (!kind || !enabled || menuOpen) return;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setMenuOpen(true);
  }
  useEffect(() => {
    if (!menuOpen) return;
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !target.current?.contains(event.target)) {
        setMenuOpen(false);
        if (returnFocus.current?.isConnected) returnFocus.current.focus();
      }
    }
    function blur() { setMenuOpen(false); }
    document.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("blur", blur);
    return () => { document.removeEventListener("pointerdown", dismiss, true); window.removeEventListener("blur", blur); };
  }, [menuOpen]);
  useEffect(() => { if (!enabled) setMenuOpen(false); }, [enabled]);
  return <span className="tool-target" ref={target}
    onContextMenu={kind ? event => { event.preventDefault(); openMenu(); } : undefined}>
    <button type="button" aria-label={definition.label} aria-disabled={!enabled}
      aria-haspopup={kind ? "menu" : undefined} aria-expanded={kind ? menuOpen : undefined}
      disabled={!enabled} onMouseDown={event => event.preventDefault()}
      onKeyDown={kind ? event => {
        if (event.key === "ContextMenu" || event.key === "F10" && event.shiftKey) {
          event.preventDefault(); openMenu();
        }
      } : undefined}
      onClick={() => { if (menuOpen) closeMenu(true); void commands.run(id).catch(reportError); }}>
      <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
      <span className="tool-label">{definition.label.replace("...", "")}</span>
    </button>
    {!menuOpen && <span className="tooltip" role="tooltip">{tooltip}</span>}
    {menuOpen && kind && <span ref={menu} className="list-style-menu" role="menu" aria-label={`${definition.label} styles`}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault(); event.stopPropagation(); closeMenu(true);
        } else if (event.key === "Tab") {
          event.stopPropagation(); closeMenu(false);
          target.current?.querySelector<HTMLButtonElement>("button")?.focus();
        } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
          event.preventDefault(); event.stopPropagation();
          const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
          const current = items.findIndex(item => item === document.activeElement);
          const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
            : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
          items[next]?.focus();
        }
      }}>
      {listStyles[kind].map(option => <button key={option.style} type="button" role="menuitemradio"
        aria-checked={styles[kind] === option.style} tabIndex={-1}
        onMouseDown={event => event.preventDefault()}
        onClick={() => {
          closeMenu(true);
          void commands.run(id, option.style).catch(reportError);
        }}>{option.label}</button>)}
    </span>}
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
    [["edit.undo", Undo2], ["edit.redo", Redo2]],
    [["format.bold", Bold], ["format.bulletedList", List], ["format.numberedList", ListOrdered]],
    [["search.find", Search]],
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