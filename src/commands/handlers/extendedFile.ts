import { commands, type CommandId } from "../registry";
import { currentDocument, makeDocument, useDocuments } from "../../state/documents";
import { chooseFilePath, fileAction, readFile, writeFile } from "../../platform/ipc";
import { saveDocument, withFileOperation } from "./file";
import { approveBatch } from "./close";
import { requestText } from "../../dialogs/TextPrompt";
import { useUI } from "../../state/ui";
import { confirmFormattedSave } from "../../dialogs/FormattedSaveWarning";

export function closeIds(kind: string) {
  const { documents, activeId } = useDocuments.getState();
  const index = documents.findIndex(document => document.id === activeId);
  return documents.filter((document, position) => kind === "all" || (kind === "others" && document.id !== activeId) ||
    (kind === "left" && position < index) || (kind === "right" && position > index) || (kind === "unmodified" && !document.isDirty)).map(document => document.id);
}
export function setupExtendedFileCommands() {
  const available = () => !useUI.getState().busy;
  const hasDocument = () => available() && !!useDocuments.getState().document;
  const hasPath = () => available() && !!useDocuments.getState().document?.path;
  commands.register("file.saveCopy", { enabled: hasDocument, run: () => withFileOperation(async () => {
    const document = currentDocument(); const path = await chooseFilePath(true, document.name);
    if (!path) return;
    if (useDocuments.getState().documents.some(item => item.path === path)) throw new Error("Choose a path not already open in a tab.");
    if (!(await confirmFormattedSave(document.state, path))) return;
    await writeFile({ path, encoding: document.encoding, bom: document.bom, eol: document.eol, hadErrors: false }, document.state.doc.toString());
  }) });
  commands.register("file.saveAll", { enabled: () => available() && useDocuments.getState().documents.some(document => document.isDirty), run: () => withFileOperation(async () => {
    const original = useDocuments.getState().activeId;
    try { for (const document of [...useDocuments.getState().documents]) {
      if (!document.isDirty) continue; useDocuments.getState().activate(document.id); if (!(await saveDocument())) break;
    } } finally { if (original) useDocuments.getState().activate(original); }
  }) });
  commands.register("file.reload", { enabled: hasPath, run: () => withFileOperation(async () => {
    const document = currentDocument(); if (!(await approveBatch([document.id]))) return;
    const result = await readFile(document.path!); const replacement = makeDocument(result.text);
    useDocuments.getState().patch(document.id, { ...replacement, ...result.metadata, name: document.name });
  }) });
  commands.register("file.rename", { enabled: hasPath, run: () => withFileOperation(async () => {
    const document = currentDocument(); const name = await requestText("Rename file", document.name); if (name === null) return;
    const path = await fileAction(document.path!, "rename", name);
    if (path) useDocuments.getState().patch(document.id, { path, name: path.split(/[\\/]/).pop()! });
  }) });
  commands.register("file.trash", { enabled: hasPath, run: () => withFileOperation(async () => {
    const document = currentDocument(); if (!(await approveBatch([document.id]))) return;
    if (await fileAction(document.path!, "trash")) useDocuments.getState().remove(document.id);
  }) });
  commands.register("file.reveal", { enabled: hasPath, run: () => fileAction(currentDocument().path!, "reveal") });
  commands.register("file.openDefault", { enabled: hasPath, run: () => fileAction(currentDocument().path!, "openDefault") });
  for (const kind of ["all", "others", "left", "right", "unmodified"]) {
    commands.register(`file.close.${kind}` as CommandId, { enabled: () => available() && closeIds(kind).length > 0, run: () => withFileOperation(async () => {
      const ids = closeIds(kind); if (!(await approveBatch(ids))) return;
      for (const id of ids) useDocuments.getState().remove(id);
    }) });
  }
}