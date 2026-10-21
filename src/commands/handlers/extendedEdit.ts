import { EditorSelection } from "@codemirror/state";
import { commands } from "../registry";
import { currentDocument, useDocuments } from "../../state/documents";
import { clearSelectionAnchor, toggleSelectionAnchor } from "../../editor/beginEndSelect";
import { clearColumnMode, columnDelete, columnMode, toggleColumnSelection } from "../../editor/columnSelect";
import { writeClipboard } from "../../platform/ipc";
import { refreshClipboard } from "../../state/clipboard";

export function setupExtendedEditCommands() {
  const hasDocument = () => !!useDocuments.getState().document;
  const insert = (text: string) => {
    const state = currentDocument().state;
    useDocuments.getState().updateState(state.update(state.replaceSelection(text), { userEvent: "input" }).state);
  };
  commands.register("edit.delete", {
    enabled: () => !!useDocuments.getState().document && (!!currentDocument().state.field(columnMode) || currentDocument().state.selection.ranges.some(range => !range.empty)),
    run: () => { const transaction = columnDelete(currentDocument().state, false); if (transaction) useDocuments.getState().updateState(transaction.state); else insert(""); },
  });
  commands.register("edit.selectAll", { enabled: hasDocument, run: () => {
    const state = currentDocument().state;
    useDocuments.getState().updateState(state.update({ selection: EditorSelection.single(0, state.doc.length) }).state);
  } });
  commands.register("edit.beginEnd", { enabled: hasDocument, run: () => {
    useDocuments.getState().updateState(currentDocument().state.update({ effects: [toggleSelectionAnchor.of(), clearColumnMode.of()] }).state);
  } });
  commands.register("edit.column", { enabled: hasDocument, run: () => {
    const state = currentDocument().state.update({ effects: clearSelectionAnchor.of() }).state;
    useDocuments.getState().updateState(toggleColumnSelection(state).state);
  } });
  commands.register("edit.insertShort", { enabled: hasDocument, run: () => insert(new Date().toLocaleString()) });
  commands.register("edit.insertLong", { enabled: hasDocument, run: () => insert(new Date().toLocaleString(undefined, { dateStyle: "full", timeStyle: "long" })) });
  for (const id of ["edit.copyPath", "edit.copyName", "edit.copyDirectory"] as const) commands.register(id, {
    enabled: () => !!useDocuments.getState().document?.path,
    run: async () => {
      const document = currentDocument();
      const path = document.path!;
      await writeClipboard(id === "edit.copyName" ? document.name : id === "edit.copyDirectory" ? path.slice(0, Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1) : path);
      await refreshClipboard();
    },
  });
}