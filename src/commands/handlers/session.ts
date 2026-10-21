import { commands } from "../registry";
import { currentDocument, makeDocument, useDocuments, type Document } from "../../state/documents";
import { chooseFilePath, loadSession, readFile, saveSession, type Session } from "../../platform/ipc";
import { approveBatch } from "./close";
import { withFileOperation } from "./file";
import { useUI } from "../../state/ui";

export function sessionSnapshot(): Session {
  return { version: 1, tabs: useDocuments.getState().documents.flatMap(document => document.path ? [{ path: document.path, encoding: document.encoding, bom: document.bom }] : []) };
}
export async function openSession(session: Session, replace: boolean) {
  const documents: Document[] = [];
  for (const tab of session.tabs) {
    if (tab.missing) { documents.push({ ...makeDocument(), ...tab, name: tab.path.split(/[\\/]/).pop()!, missing: true }); continue; }
    try {
      const { metadata, text } = await readFile(tab.path, tab.encoding, tab.bom ?? false);
      documents.push({ ...makeDocument(text), ...metadata, name: metadata.path.split(/[\\/]/).pop()! });
    } catch (error) {
      if (!error || typeof error !== "object" || !("code" in error) || error.code !== "missing") throw error;
      documents.push({ ...makeDocument(), ...tab, name: tab.path.split(/[\\/]/).pop()!, missing: true });
    }
  }
  useDocuments.getState().openMany(documents, replace);
}
export function setupSessionCommands() {
  commands.register("file.saveSession", { enabled: () => !useUI.getState().busy, run: () => withFileOperation(() => saveSession(sessionSnapshot())) });
  commands.register("file.loadSession", { enabled: () => !useUI.getState().busy, run: argument => withFileOperation(async () => {
    const replace = argument !== "add";
    if (replace && !(await approveBatch(useDocuments.getState().documents.map(document => document.id)))) return;
    const session = await loadSession(); if (session) await openSession(session, replace);
  }) });
  commands.register("file.locate", { enabled: () => !!useDocuments.getState().document?.missing && !useUI.getState().busy, run: () => withFileOperation(async () => {
    const document = currentDocument(); const path = await chooseFilePath(false); if (!path) return;
    const { metadata, text } = await readFile(path); const replacement = makeDocument(text);
    useDocuments.getState().patch(document.id, { ...metadata, name: metadata.path.split(/[\\/]/).pop()!, missing: false,
      ...(document.isDirty ? { savedDoc: replacement.savedDoc } : { state: replacement.state, savedDoc: replacement.savedDoc, isDirty: false }) });
  }) });
}