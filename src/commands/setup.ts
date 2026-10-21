import { commands } from "./registry";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { undo, redo, undoDepth, redoDepth } from "@codemirror/commands";

export function setupCommands() {
  commands.register("file.new", { run: () => useDocuments.getState().reset() });
  commands.register("file.save", {
    run: () => useDocuments.getState().markSaved(),
    enabled: () => useDocuments.getState().document.isDirty,
  });
  commands.register("edit.undo", {
    run: () => { undo({ state: useDocuments.getState().document.state, dispatch: transaction => useDocuments.getState().updateState(transaction.state) }); },
    enabled: () => undoDepth(useDocuments.getState().document.state) > 0,
  });
  commands.register("edit.redo", {
    run: () => { redo({ state: useDocuments.getState().document.state, dispatch: transaction => useDocuments.getState().updateState(transaction.state) }); },
    enabled: () => redoDepth(useDocuments.getState().document.state) > 0,
  });
  commands.register("format.wordWrap", { run: () => useSettings.getState().toggleWrap() });
}