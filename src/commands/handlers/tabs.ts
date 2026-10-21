import { commands } from "../registry";
import { useDocuments } from "../../state/documents";
import { useUI } from "../../state/ui";

export function setupTabCommands() {
  const available = () => !useUI.getState().busy;
  commands.register("tab.new", { run: () => useDocuments.getState().add(), enabled: available });
  commands.register("file.close", { run: argument => {
    const id = typeof argument === "string" ? argument : useDocuments.getState().activeId;
    if (id) useDocuments.getState().remove(id);
  }, enabled: () => available() && !!useDocuments.getState().document });
  commands.register("tab.activate", { run: id => { if (typeof id === "string") useDocuments.getState().activate(id); } });
  const cycle = (direction: number) => {
    const { documents, activeId } = useDocuments.getState();
    const index = documents.findIndex(document => document.id === activeId);
    useDocuments.getState().activate(documents[(index + direction + documents.length) % documents.length].id);
  };
  commands.register("tab.next", { run: () => cycle(1), enabled: () => useDocuments.getState().documents.length > 1 });
  commands.register("tab.previous", { run: () => cycle(-1), enabled: () => useDocuments.getState().documents.length > 1 });
  commands.register("tab.reorder", { run: argument => {
    if (!argument || typeof argument !== "object" || !("id" in argument) || !("before" in argument)) return;
    if (typeof argument.id === "string" && (typeof argument.before === "string" || argument.before === null)) {
      useDocuments.getState().reorder(argument.id, argument.before);
    }
  } });
}