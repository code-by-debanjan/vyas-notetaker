import { useEffect, useRef } from "react";
import { useUI } from "../state/ui";
import { useDocuments } from "../state/documents";

export function FileErrorDialog() {
  const error = useUI(state => state.error);
  const name = useDocuments(state => state.document?.name);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!error) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => { dialog.current?.close(); previous?.focus(); };
  }, [error]);
  if (!error) return null;
  const close = () => useUI.setState({ error: null });
  return <dialog ref={dialog} aria-labelledby="file-error-title" onCancel={close}
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); close(); } }}>
    <h2 id="file-error-title">File operation failed</h2>
    <p><bdi>{name}</bdi></p>
    <p>{error.message}</p>
    <details><summary>Technical detail</summary><p>{error.code}</p></details>
    <footer><button autoFocus onClick={close}>Close</button></footer>
  </dialog>;
}