import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { commands } from "../../commands/registry";
import { useDocuments } from "../../state/documents";
import { reportError, useUI } from "../../state/ui";
import { isMac } from "../../platform/ipc";

export function safeName(name: string) {
  return name.replace(/[\u0000-\u001f\u007f\u061c\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,
    character => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
export function middleName(name: string) {
  const safe = safeName(name);
  if (safe.length <= 28) return safe;
  const split = safe.lastIndexOf(".");
  const extension = split > 0 ? safe.slice(split) : "";
  const ending = extension.length > 10 ? extension : safe.slice(-10);
  return `${safe.slice(0, Math.max(1, 25 - ending.length))}...${ending}`;
}
export function TabBar() {
  const documents = useDocuments(state => state.documents);
  const activeId = useDocuments(state => state.activeId);
  useUI(state => state.busy);
  const strip = useRef<HTMLDivElement>(null);
  const startedOnEmptySpace = useRef(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropBefore, setDropBefore] = useState<string | null>(null);
  useEffect(() => { strip.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [activeId]);
  const activate = (id: string) => { void commands.run("tab.activate", id).catch(reportError); };
  const isEmptySpace = (target: EventTarget) => target instanceof Element && !target.closest('[role="tab"], button');
  return <div className={`tab-bar ${isMac ? "mac" : "windows"}`}
    onClickCapture={event => {
      // Closing a tab can retarget the second click to the empty strip.
      if (event.detail === 1) startedOnEmptySpace.current = isEmptySpace(event.target);
    }}
    onDoubleClick={event => {
      if (startedOnEmptySpace.current && isEmptySpace(event.target)) void commands.run("tab.new").catch(reportError);
    }}>
    <div ref={strip} className="tab-strip" role="tablist" aria-label="Open documents"
      onWheel={event => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && strip.current) strip.current.scrollLeft += event.deltaY; }}>
      {documents.map((document, index) => <div key={document.id} role="tab" aria-selected={document.id === activeId}
        aria-controls="editor-panel" id={`tab-${document.id}`} tabIndex={document.id === activeId ? 0 : -1}
        aria-label={`${safeName(document.name)}${document.isDirty ? ", unsaved changes" : ""}`}
        title={safeName(document.path ?? document.name)} draggable
        className={`tab ${document.id === activeId ? "active" : ""} ${dropBefore === document.id ? "drop-before" : ""} ${dragging === document.id ? "dragging" : ""}`}
        onClick={() => activate(document.id)}
        onKeyDown={event => {
          if (event.altKey && event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
            event.preventDefault(); void commands.run(event.key === "ArrowLeft" ? "tab.moveLeft" : "tab.moveRight").catch(reportError); return;
          }
          if (!["ArrowLeft", "ArrowRight", "Home", "End", "Enter", " "].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? documents.length - 1 :
            event.key === "ArrowLeft" ? (index - 1 + documents.length) % documents.length :
            event.key === "ArrowRight" ? (index + 1) % documents.length : index;
          activate(documents[next].id);
          strip.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
        }}
        onDragStart={event => { event.dataTransfer.setData("text/plain", document.id); event.dataTransfer.effectAllowed = "move"; setDragging(document.id); }}
        onDragOver={event => { if (dragging) { event.preventDefault(); setDropBefore(document.id); } }}
        onDrop={event => {
          event.preventDefault();
          void commands.run("tab.reorder", { id: event.dataTransfer.getData("text/plain"), before: document.id }).catch(reportError);
          setDragging(null); setDropBefore(null);
        }} onDragEnd={() => { setDragging(null); setDropBefore(null); }}>
        <bdi dir="ltr" className="tab-name">{middleName(document.name)}</bdi>
        <button tabIndex={-1} disabled={!commands.enabled("file.close")} className="tab-close" aria-label={`Close ${safeName(document.name)}`} title={`Close (${isMac ? "Cmd" : "Ctrl"}+W)`}
          onClick={event => { event.stopPropagation(); void commands.run("file.close", document.id).catch(reportError); }}>
          {document.isDirty && <span className="dirty-dot" aria-hidden="true" />}
          <X size={14} aria-hidden="true" className={document.isDirty ? "dirty-close-icon" : ""} />
        </button>
      </div>)}
      <span className="tab-drop-end" onDragOver={event => event.preventDefault()} onDrop={event => {
        void commands.run("tab.reorder", { id: event.dataTransfer.getData("text/plain"), before: null }); setDragging(null); setDropBefore(null);
      }} />
    </div>
    <button className="new-tab" disabled={!commands.enabled("tab.new")} aria-label="New Tab" title={`New Tab (${isMac ? "Cmd" : "Ctrl"}+T)`} onClick={() => { void commands.run("tab.new").catch(reportError); }}><Plus size={16} /></button>
  </div>;
}