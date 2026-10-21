import { commands } from "../registry";
import { useDocuments } from "../../state/documents";
import { useUI } from "../../state/ui";

export function setupTabCommands() {
  const available = () => !useUI.getState().busy;
  commands.register("tab.new", { run: () => useDocuments.getState().add(), enabled: available });
  commands.register("tab.activate", { run: id => { if (typeof id === "string") useDocuments.getState().activate(id); }, enabled: available });
  const cycle = (direction: number) => {
    const { documents, activeId } = useDocuments.getState();
    const index = documents.findIndex(document => document.id === activeId);
    useDocuments.getState().activate(documents[(index + direction + documents.length) % documents.length].id);
  };
  commands.register("tab.next", { run: () => cycle(1), enabled: () => available() && useDocuments.getState().documents.length > 1 });
  commands.register("tab.previous", { run: () => cycle(-1), enabled: () => available() && useDocuments.getState().documents.length > 1 });
  for (const [id, direction] of [["tab.moveLeft", -1], ["tab.moveRight", 1]] as const) commands.register(id, {
    enabled: () => available() && useDocuments.getState().documents.length > 1,
    run: () => {
      const { documents, activeId } = useDocuments.getState();
      const index = documents.findIndex(document => document.id === activeId);
      if (index + direction < 0 || index + direction >= documents.length) return;
      useDocuments.getState().reorder(activeId!, direction < 0 ? documents[index - 1].id : documents[index + 2]?.id ?? null);
    },
  });
  commands.register("tab.reorder", { run: argument => {
    if (!argument || typeof argument !== "object" || !("id" in argument) || !("before" in argument)) return;
    if (typeof argument.id === "string" && (typeof argument.before === "string" || argument.before === null)) {
      useDocuments.getState().reorder(argument.id, argument.before);
    }
  }, enabled: available });
}