import { commands } from "./registry";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";

export function setupCommands() {
  commands.register("file.new", { run: () => useDocuments.getState().reset() });
  commands.register("file.save", {
    run: () => useDocuments.getState().markSaved(),
    enabled: () => useDocuments.getState().isDirty,
  });
  commands.register("format.wordWrap", { run: () => useSettings.getState().toggleWrap() });
}