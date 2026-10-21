import { commands } from "./registry";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { undo, redo, undoDepth, redoDepth } from "@codemirror/commands";
import { setupFileCommands } from "./handlers/file";

export function setupCommands() {
  setupFileCommands();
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