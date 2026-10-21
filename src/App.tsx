import { useEffect } from "react";
import { commands } from "./commands/registry";
import { setupCommands } from "./commands/setup";
import { onMenuCommand } from "./platform/ipc";
import { syncMenus } from "./state/menuSync";
import { EditorHost } from "./editor/EditorHost";
import { FileErrorDialog } from "./dialogs/FileError";
import { reportError } from "./state/ui";
import { useDocuments } from "./state/documents";

setupCommands();
export default function App() {
  const decodeErrors = useDocuments(state => state.document.hadErrors);
  useEffect(() => {
    const unsubscribe = syncMenus(reportError);
    const listener = onMenuCommand(id => { void commands.run(id).catch(reportError); });
    return () => { unsubscribe(); void listener.then(stop => stop()); };
  }, []);
  return <main className="workspace" aria-label="Vyas Notetaker workspace">
    {decodeErrors && <p className="banner" role="alert">Some bytes could not be decoded. Save As to a different file to preserve the original.</p>}
    <EditorHost />
    <FileErrorDialog />
  </main>;
}