import { useEffect } from "react";
import { commands } from "./commands/registry";
import { setupCommands } from "./commands/setup";
import { onMenuCommand, onWindowFocus } from "./platform/ipc";
import { syncMenus } from "./state/menuSync";
import { EditorHost } from "./editor/EditorHost";
import { FileErrorDialog } from "./dialogs/FileError";
import { reportError } from "./state/ui";
import { useDocuments } from "./state/documents";
import { Toolbar } from "./workspace/Toolbar";
import { refreshClipboard } from "./state/clipboard";

setupCommands();
export default function App() {
  const decodeErrors = useDocuments(state => state.document.hadErrors);
  useEffect(() => {
    const unsubscribe = syncMenus(reportError);
    const listener = onMenuCommand(id => { void commands.run(id).catch(reportError); });
    const focus = onWindowFocus(() => { void refreshClipboard(); });
    void refreshClipboard();
    return () => { unsubscribe(); void listener.then(stop => stop()); void focus.then(stop => stop()); };
  }, []);
  return <main className="workspace" aria-label="Vyas Notetaker workspace">
    <Toolbar />
    {decodeErrors && <p className="banner" role="alert">Some bytes could not be decoded. Save As to a different file to preserve the original.</p>}
    <EditorHost />
    <FileErrorDialog />
  </main>;
}