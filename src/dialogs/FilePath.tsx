import { useEffect, useRef, useState } from "react";
import { writeClipboard } from "../platform/ipc";
import { refreshClipboard } from "../state/clipboard";
import { reportError } from "../state/ui";

export function FilePathDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    element?.showModal();
    return () => {
      element?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  const copy = async () => {
    setCopying(true);
    setCopied(false);
    try {
      await writeClipboard(path);
      await refreshClipboard();
      setCopied(true);
    } catch (error) {
      reportError(error);
    } finally {
      setCopying(false);
    }
  };
  return <dialog className="file-path-dialog" ref={dialog} aria-labelledby="file-path-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <h2 id="file-path-title">Full file path</h2>
    <label htmlFor="file-path-value">Absolute file path</label>
    <textarea id="file-path-value" dir="ltr" readOnly autoFocus rows={4} value={path} onFocus={event => event.currentTarget.select()} />
    <p role="status" aria-live="polite">{copied ? "Path copied to clipboard." : ""}</p>
    <footer><button disabled={copying} onClick={() => { void copy(); }}>{copying ? "Copying..." : "Copy path"}</button>
      <button onClick={onClose}>Close</button></footer>
  </dialog>;
}
