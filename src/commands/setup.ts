import { commands } from "./registry";
import { currentDocument, useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { undo, redo, undoDepth, redoDepth } from "@codemirror/commands";
import { setupFileCommands } from "./handlers/file";
import { setupClipboardCommands } from "./handlers/edit";
import { setupTabCommands } from "./handlers/tabs";
import { setupCloseCommands } from "./handlers/close";

export function setupCommands() {
  setupFileCommands();
  setupClipboardCommands();
  setupTabCommands();
  setupCloseCommands();
  commands.register("edit.undo", {
    run: () => { undo({ state: currentDocument().state, dispatch: transaction => useDocuments.getState().updateState(transaction.state) }); },
    enabled: () => !!useDocuments.getState().document && undoDepth(currentDocument().state) > 0,
  });
  commands.register("edit.redo", {
    run: () => { redo({ state: currentDocument().state, dispatch: transaction => useDocuments.getState().updateState(transaction.state) }); },
    enabled: () => !!useDocuments.getState().document && redoDepth(currentDocument().state) > 0,
  });
  commands.register("format.wordWrap", { run: () => useSettings.getState().toggleWrap() });
}