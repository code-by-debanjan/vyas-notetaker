import { useEffect, useRef } from "react";
import { create } from "zustand";
import type { EditorState } from "@codemirror/state";
import { hasBoldFormatting } from "../editor/bold";
import { isMarkdownPath } from "../editor/language";
import { isMac } from "../platform/ipc";

type Request = { path: string; resolve: (save: boolean) => void };
const useRequest = create<{ request: Request | null }>(() => ({ request: null }));

export function confirmFormattedSave(state: EditorState, path: string): Promise<boolean> {
  if (isMarkdownPath(path) || !hasBoldFormatting(state)) return Promise.resolve(true);
  if (useRequest.getState().request) throw new Error("Another formatting warning is already open.");
  return new Promise(resolve => useRequest.setState({ request: { path, resolve } }));
}

export function FormattedSaveWarning() {
  const request = useRequest(state => state.request);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!request) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    cancel.current?.focus();
    return () => { dialog.current?.close(); if (previous?.isConnected) previous.focus(); };
  }, [request]);
  if (!request) return null;
  const finish = (save: boolean) => { useRequest.setState({ request: null }); request.resolve(save); };
  const cancelButton = <button ref={cancel} onClick={() => finish(false)}>Cancel</button>;
  const saveButton = <button onClick={() => finish(true)}>Save anyway</button>;
  return <dialog ref={dialog} aria-labelledby="format-save-title" aria-describedby="format-save-message"
    onCancel={event => { event.preventDefault(); finish(false); }}>
    <h2 id="format-save-title">Formatting cannot be saved</h2>
    <p id="format-save-message">Vyas saves this format as plain text, which cannot store bold formatting. Saving <bdi>{request.path}</bdi> will
      keep Markdown markers such as **text** as literal text, not formatted text. Save as .md or .markdown to preserve Markdown formatting.</p>
    <footer>{isMac ? <>{cancelButton}{saveButton}</> : <>{saveButton}{cancelButton}</>}</footer>
  </dialog>;
}
