import { commands } from "../registry";
import { readClipboard, writeClipboard } from "../../platform/ipc";
import { currentDocument, useDocuments } from "../../state/documents";
import { useClipboard, refreshClipboard } from "../../state/clipboard";

export function setupClipboardCommands() {
  const hasSelection = () => !!useDocuments.getState().document?.state.selection.ranges.some(range => !range.empty);
  const copy = async (cut: boolean) => {
    const document = currentDocument();
    const snapshot = document.state;
    const text = snapshot.selection.ranges.map(range => snapshot.sliceDoc(range.from, range.to)).join("\n");
    await writeClipboard(text);
    const current = useDocuments.getState().document;
    if (cut && current?.id === document.id && current.state === snapshot) {
      useDocuments.getState().updateState(snapshot.update(snapshot.replaceSelection(""), { userEvent: "delete.cut" }).state);
    }
    await refreshClipboard();
  };
  commands.register("edit.copy", { run: () => copy(false), enabled: hasSelection });
  commands.register("edit.cut", { run: () => copy(true), enabled: hasSelection });
  commands.register("edit.paste", { run: async () => {
    const document = currentDocument();
    const text = await readClipboard();
    const current = useDocuments.getState().document;
    if (current?.id === document.id && current.state === document.state && text) {
      useDocuments.getState().updateState(current.state.update(current.state.replaceSelection(text), { userEvent: "input.paste", scrollIntoView: true }).state);
    }
    useClipboard.setState({ hasText: text.length > 0 });
  }, enabled: () => !!useDocuments.getState().document && useClipboard.getState().hasText });
}