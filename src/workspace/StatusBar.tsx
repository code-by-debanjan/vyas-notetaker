import { useEffect, useState } from "react";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { useCompare } from "../state/compare";
import { useUI } from "../state/ui";
import { statusData } from "./statusData";
import { FilePathDialog } from "../dialogs/FilePath";
export function StatusBar() {
  const fontSize = useSettings(state => state.fontSize);
  const comparing = useCompare(state => state.active);
  const notice = useUI(state => state.notice);
  const path = useDocuments(state => state.document?.path);
  const [inspectedPath, setInspectedPath] = useState<string | null>(null);
  const [status, setStatus] = useState(() => statusData(useDocuments.getState().document, fontSize));
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setStatus(statusData(useDocuments.getState().document, fontSize)));
    };
    update(); const unsubscribe = useDocuments.subscribe(update);
    return () => { cancelAnimationFrame(frame); unsubscribe(); };
  }, [fontSize]);
  return <><footer className="status-bar" tabIndex={0} role="region" aria-label="Document status">
    <div className="status-details">
    <span>{comparing ? "Comparison" : status.position}</span>
    {!comparing && <><span>{status.encoding}</span><span>{status.eol}</span><span>{status.type}</span></>}
    <span>{status.zoom}</span></div>
    <span className="save-notice" role="status" aria-live="polite">{notice}</span>
    {!comparing && <button className="status-file-path" disabled={!path} aria-haspopup="dialog"
      title={path ? `${path}\nDouble-click to view and copy the full path.` : "Save the file to give it an absolute path."}
      onDoubleClick={() => { if (path) setInspectedPath(path); }}
      onClick={event => { if (event.detail === 0 && path) setInspectedPath(path); }}>
      {path ?? (path === null ? "Not saved yet" : "No file selected")}
    </button>}
  </footer>
  {inspectedPath !== null && <FilePathDialog path={inspectedPath} onClose={() => setInspectedPath(null)} />}</>;
}