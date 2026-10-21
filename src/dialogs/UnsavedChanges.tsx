import { useEffect, useRef } from "react";
import { isMac } from "../platform/ipc";
import { resolveUnsaved, useConfirmation } from "../state/confirmation";

export function UnsavedChanges() {
  const prompt = useConfirmation(state => state.prompt);
  const dialog = useRef<HTMLDialogElement>(null);
  const save = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!prompt) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    save.current?.focus();
    return () => { dialog.current?.close(); if (previous?.isConnected) previous.focus(); };
  }, [prompt]);
  if (!prompt) return null;
  const saveButton = <button ref={save} className="primary" onClick={() => resolveUnsaved("save")}>Save</button>;
  const discardButton = <button className={isMac ? "discard-left" : ""} onClick={() => resolveUnsaved("discard")}>Don't Save</button>;
  const cancelButton = <button onClick={() => resolveUnsaved("cancel")}>Cancel</button>;
  return <dialog ref={dialog} aria-labelledby="unsaved-title" aria-describedby="unsaved-message"
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); resolveUnsaved("cancel"); } }}
    onCancel={event => { event.preventDefault(); resolveUnsaved("cancel"); }}>
    <h2 id="unsaved-title">Save changes?</h2>
    <p id="unsaved-message">Save changes to <bdi>{prompt.name}</bdi> before closing?</p>
    <footer>{isMac ? <>{discardButton}{cancelButton}{saveButton}</> : <>{saveButton}{discardButton}{cancelButton}</>}</footer>
  </dialog>;
}