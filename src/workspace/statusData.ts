import type { Document } from "../state/documents";
import { columnMode } from "../editor/columnSelect";
import { syntaxStatus } from "../editor/syntax";
export function statusData(document: Document | null, fontSize: number) {
  if (!document || document.pending) return { position: "No document", encoding: "", eol: "", type: "", zoom: `${Math.round(fontSize / 14 * 100)}%` };
  const head = document.state.selection.main.head;
  const line = document.state.doc.lineAt(head);
  return { position: `Ln ${line.number}, Col ${head - line.from + 1}`,
    encoding: `${document.encoding.toUpperCase()}${document.bom ? " BOM" : ""}`,
    eol: document.eol, type: `${syntaxStatus(document.state)}${document.state.field(columnMode, false) ? " (Column)" : ""}`, zoom: `${Math.round(fontSize / 14 * 100)}%` };
}