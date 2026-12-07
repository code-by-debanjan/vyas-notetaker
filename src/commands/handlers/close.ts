import type { Text } from "@codemirror/state";
import { useDocuments } from "../../state/documents";
import { requestUnsaved, type Decision } from "../../state/confirmation";
import { saveDocument, withFileOperation } from "./file";
import { completeClose, isMac } from "../../platform/ipc";
import { commands } from "../registry";
import { reportError, useUI } from "../../state/ui";
import { useSettings } from "../../state/settings";
import { ensureHydrated, flushRecovery, recoveryReady } from "../../platform/recovery";
import { flushSettings } from "../../platform/settings";

export async function approveClose(ids: string[], ask: (name: string) => Promise<Decision> = requestUnsaved,
  save: () => Promise<boolean> = saveDocument): Promise<boolean> {
  const discarded = new Map<string, Text>();
  for (;;) {
    for (const id of ids) if (useDocuments.getState().documents.find(document => document.id === id)?.pending) await ensureHydrated(id);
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
  const closeApplication = (quit: boolean) => withFileOperation(async () => {
    if (await retainSession()) {
      await flushSettings();
      await completeClose(quit);
      return true;
    }
    const ids = useDocuments.getState().documents.map(document => document.id);
    if (!(await approveClose(ids))) return false;
    if (isMac && !quit) { useDocuments.getState().openMany([], true); useDocuments.getState().add(); }
    await flushRecovery(new Set(useDocuments.getState().documents.filter(document => document.isDirty).map(document => document.id)));
    await flushSettings();
    await completeClose(quit);
    return true;
  });
  commands.register("app.quit", { run: () => closeApplication(true), enabled: () => !useUI.getState().busy });
  commands.register("app.closeWindow", { run: () => closeApplication(false), enabled: () => !useUI.getState().busy });
}
// Keeps open tabs and unsaved text for the next launch; returns false when the caller must ask the user instead.
export async function retainSession(persist: () => Promise<void> = flushRecovery): Promise<boolean> {
  if (!useSettings.getState().draftCaching || !recoveryReady()) return false;
  try { await persist(); return true; } catch (error) { reportError(error); return false; }
}
export async function approveBatch(ids: string[]) {
  for (const id of ids) if (useDocuments.getState().documents.find(document => document.id === id)?.pending) await ensureHydrated(id);
  const dirty = useDocuments.getState().documents.filter(document => ids.includes(document.id) && document.isDirty);
  if (!dirty.length) return true;
  const decision = await requestUnsaved(dirty.map(document => document.name).join(", "));
  if (decision === "cancel") return false;
  if (decision === "save") {
    for (const document of dirty) {
      useDocuments.getState().activate(document.id);
      if (!(await saveDocument())) return false;
    }
    return !useDocuments.getState().documents.some(document => ids.includes(document.id) && document.isDirty);
  }
  return dirty.every(document => useDocuments.getState().documents.find(current => current.id === document.id)?.state.doc.eq(document.state.doc));
}