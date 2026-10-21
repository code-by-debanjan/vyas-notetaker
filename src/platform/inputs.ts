import { makeDocument, useDocuments } from "../state/documents";
import { reportError, useUI } from "../state/ui";
import { native, onOpenFiles, readFile, takePendingFiles } from "./ipc";
export function installFileInputs() {
  if (!native) return () => {};
  let disposed = false; let draining = false; let queued = true;
  async function drain() {
    if (disposed || draining || useUI.getState().busy) return;
    draining = true;
    try {
      while (queued && !disposed && !useUI.getState().busy) {
        queued = false;
        const paths = await takePendingFiles();
        if (!paths.length || disposed) continue;
        useUI.setState({ busy: true });
        try {
          for (const path of paths) {
            const existing = useDocuments.getState().documents.find(document => document.path === path);
            if (existing) { useDocuments.getState().activate(existing.id); continue; }
            try {
              const { text, metadata } = await readFile(path);
              useDocuments.getState().add({ ...makeDocument(text), ...metadata, name: path.split(/[\\/]/).pop()! });
            } catch (error) { reportError(error); }
          }
        } finally { useUI.setState({ busy: false }); }
      }
    } catch (error) { reportError(error); }
    finally { draining = false; }
  }
  const request = () => { queued = true; void drain(); };
  const listener = onOpenFiles(request);
  const unsubscribe = useUI.subscribe((state, previous) => { if (!state.busy && previous.busy) request(); });
  request();
  return () => { disposed = true; unsubscribe(); void listener.then(stop => stop()); };
}