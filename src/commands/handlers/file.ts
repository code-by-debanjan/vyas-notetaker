import { commands } from "../registry";
import { chooseFilePath, readFile, writeFile } from "../../platform/ipc";
import { makeDocument, useDocuments } from "../../state/documents";
import { announceSaved, useUI } from "../../state/ui";
import { ensureHydrated, flushRecovery } from "../../platform/recovery";
import { confirmFormattedSave } from "../../dialogs/FormattedSaveWarning";

export async function withFileOperation(action: () => Promise<unknown>) {
  if (useUI.getState().busy) return false;
  useUI.setState({ busy: true });
  try { return await action(); } finally { useUI.setState({ busy: false }); }
}
export async function saveDocument(saveAs = false): Promise<boolean> {
  const active = useDocuments.getState().document;
  if (active?.pending) await ensureHydrated(active.id);
  const document = useDocuments.getState().document;
  if (!document) return false;
  if (!saveAs && document.hadErrors) throw new Error("This file had decoding errors. Use Save As to a different file to keep the original bytes intact.");
  const path = saveAs || !document.path ? await chooseFilePath(true, document.name) : document.path;
  if (!path) return false;
  if (useDocuments.getState().documents.some(item => item.id !== document.id && item.path === path)) {
    throw new Error("That file is already open in another tab. Choose a different save location.");
  }
  const snapshot = document.state.doc;
  if (!(await confirmFormattedSave(document.state, path))) return false;
  await writeFile({ path, encoding: document.encoding, eol: document.eol, bom: document.bom, hadErrors: false }, snapshot.toString());
  useDocuments.getState().saved(document.id, path, snapshot);
  await flushRecovery();
  announceSaved();
  return true;
}
export function setupFileCommands() {
  const available = () => !useUI.getState().busy;
  commands.register("file.new", { run: () => useDocuments.getState().add(), enabled: available });
  commands.register("file.open", { run: () => withFileOperation(async () => {
    const path = await chooseFilePath(false);
    if (!path) return;
    const existing = useDocuments.getState().documents.find(document => document.path === path);
    if (existing) { useDocuments.getState().activate(existing.id); return; }
    const { metadata, text } = await readFile(path);
    const document = makeDocument(text);
    useDocuments.getState().add({ ...document, ...metadata, name: path.split(/[\\/]/).pop()! });
  }), enabled: available });
  commands.register("file.save", { run: () => withFileOperation(() => saveDocument()),
    enabled: () => {
      const document = useDocuments.getState().document;
      return available() && !!document && (document.isDirty || !document.path);
    } });
  commands.register("file.saveAs", { run: () => withFileOperation(() => saveDocument(true)), enabled: () => available() && !!useDocuments.getState().document });
}