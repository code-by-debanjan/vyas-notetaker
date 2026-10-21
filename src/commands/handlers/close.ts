import type { Text } from "@codemirror/state";
import { useDocuments } from "../../state/documents";
import { requestUnsaved, type Decision } from "../../state/confirmation";
import { saveDocument, withFileOperation } from "./file";
import { completeClose } from "../../platform/ipc";
import { commands } from "../registry";
import { useUI } from "../../state/ui";

export async function approveClose(ids: string[], ask: (name: string) => Promise<Decision> = requestUnsaved,
  save: () => Promise<boolean> = saveDocument): Promise<boolean> {
  const discarded = new Map<string, Text>();
  for (;;) {
    const document = useDocuments.getState().documents.find(item => ids.includes(item.id) && item.isDirty && !discarded.get(item.id)?.eq(item.state.doc));
    if (!document) return true;
    useDocuments.getState().activate(document.id);
    const snapshot = document.state.doc;
    const decision = await ask(document.name);
    if (decision === "cancel") return false;
    if (decision === "discard") discarded.set(document.id, snapshot);
    else if (!(await save())) return false;
  }
}
export function closeTab(id: string) {
  return withFileOperation(async () => {
    if (!useDocuments.getState().documents.some(document => document.id === id)) return false;
    if (!(await approveClose([id]))) return false;
    useDocuments.getState().remove(id);
    return true;
  });
}
export function setupCloseCommands() {
  commands.register("file.close", { run: argument => {
    const id = typeof argument === "string" ? argument : useDocuments.getState().activeId;
    return id ? closeTab(id) : Promise.resolve(false);
  }, enabled: () => !useUI.getState().busy && !!useDocuments.getState().document });
  commands.register("app.quit", { run: () => withFileOperation(async () => {
    const ids = useDocuments.getState().documents.map(document => document.id);
    if (!(await approveClose(ids))) return false;
    await completeClose();
    return true;
  }), enabled: () => !useUI.getState().busy });
}