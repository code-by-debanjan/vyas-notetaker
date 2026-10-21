import { useEffect, useRef, useState } from "react";
import { commands } from "../commands/registry";
import { useCompare } from "../state/compare";
import { useDocuments } from "../state/documents";
import { reportError } from "../state/ui";
export function ComparePicker() {
  const open = useCompare(state => state.picker);
  const documents = useDocuments(state => state.documents);
  const [mode, setMode] = useState("tabs");
  const [left, setLeft] = useState(""); const [right, setRight] = useState("");
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    setLeft(documents[0]?.id ?? ""); setRight(documents[1]?.id ?? documents[0]?.id ?? "");
    dialog.current?.showModal(); return () => dialog.current?.close();
  }, [open]);
  if (!open) return null;
  const tabs = (label: string, value: string, change: (value: string) => void) => <label>{label}<select value={value} onChange={event => change(event.target.value)}>
    {documents.map(document => <option value={document.id} key={document.id}>{document.name}</option>)}
  </select></label>;
  return <dialog ref={dialog} aria-labelledby="compare-picker-title" onCancel={event => { event.preventDefault(); if (!busy) void commands.run("compare.cancel"); }}>
    <h2 id="compare-picker-title">Compare Files</h2>
    <fieldset disabled={busy}><legend>Sources</legend>
      {[["tabs", "Two tabs"], ["mixed", "Tab and disk file"], ["files", "Two disk files"]].map(([value, label]) => <label className="option-row" key={value}><input type="radio" name="compare-mode" checked={mode === value} onChange={() => setMode(value)} />{label}</label>)}
      {mode !== "files" && tabs("Left tab", left, setLeft)}
      {mode === "tabs" && tabs("Right tab", right, setRight)}
    </fieldset>
    <footer><button disabled={busy} onClick={() => { void commands.run("compare.cancel"); }}>Cancel</button>
      <button disabled={busy || (mode !== "files" && !left) || (mode === "tabs" && !right)} onClick={() => {
        setBusy(true); void commands.run("compare.start", { mode, left, right }).catch(reportError).finally(() => setBusy(false));
      }}>{busy ? "Comparing..." : mode === "tabs" ? "Compare" : "Browse..."}</button></footer>
  </dialog>;
}