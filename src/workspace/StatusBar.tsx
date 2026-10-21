import { useEffect, useState } from "react";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { useCompare } from "../state/compare";
import { useUI } from "../state/ui";
import { statusData } from "./statusData";
export function StatusBar() {
  const fontSize = useSettings(state => state.fontSize);
  const comparing = useCompare(state => state.active);
  const notice = useUI(state => state.notice);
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
  return <footer className="status-bar" tabIndex={0} role="region" aria-label="Document status">
    <span>{comparing ? "Comparison" : status.position}</span>
    {!comparing && <><span>{status.encoding}</span><span>{status.eol}</span><span>{status.type}</span></>}
    <span>{status.zoom}</span><span className="save-notice" role="status" aria-live="polite">{notice}</span>
  </footer>;
}