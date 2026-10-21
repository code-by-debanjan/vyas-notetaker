import { useEffect } from "react";
import { commands } from "./commands/registry";
import { setupCommands } from "./commands/setup";
import { onMenuCommand, onWindowFocus, onCloseRequested } from "./platform/ipc";
import { syncMenus } from "./state/menuSync";
import { EditorHost } from "./editor/EditorHost";
import { FileErrorDialog } from "./dialogs/FileError";
import { reportError, useUI } from "./state/ui";
import { useDocuments } from "./state/documents";
import { Toolbar } from "./workspace/Toolbar";
import { refreshClipboard } from "./state/clipboard";
import { TabBar } from "./workspace/tabs/TabBar";
import { installLocalShortcuts } from "./editor/keymap";
import { UnsavedChanges } from "./dialogs/UnsavedChanges";
import { TextPrompt } from "./dialogs/TextPrompt";
import { installSettings } from "./platform/settings";
import { installSearch } from "./search/controller";
import { FindBar } from "./search/FindBar";
import { FindReplaceDialog } from "./search/FindReplaceDialog";
import { useCompare } from "./state/compare";
import { ComparePicker } from "./compare/ComparePicker";
import { CompareView } from "./compare/CompareView";
import { installRecovery } from "./platform/recovery";
import { installFileInputs } from "./platform/inputs";
import { PreferencesDialog } from "./preferences/PreferencesDialog";
import { About } from "./dialogs/About";
import { StatusBar } from "./workspace/StatusBar";

setupCommands();
export default function App() {
  const decodeErrors = useDocuments(state => state.document?.hadErrors);
  const hasDocument = useDocuments(state => !!state.document);
  const missing = useDocuments(state => state.document?.missing);
  const pending = useDocuments(state => state.document?.pending);
  const restoring = useUI(state => state.restoring);
  const comparing = useCompare(state => state.active);
  useEffect(() => {
    const settings = installSettings();
    const recovery = installRecovery();
    const fileInputs = installFileInputs();
    const search = installSearch();
    const unsubscribe = syncMenus(reportError);
    const listener = onMenuCommand(id => { void commands.run(id).catch(reportError); });
    const focus = onWindowFocus(() => { void refreshClipboard(); });
    void refreshClipboard();
    const shortcuts = installLocalShortcuts();
    const close = onCloseRequested(kind => { void commands.run(kind === "window" ? "app.closeWindow" : "app.quit").catch(reportError); });
    return () => { fileInputs(); recovery(); search(); settings(); unsubscribe(); shortcuts(); void listener.then(stop => stop()); void focus.then(stop => stop()); void close.then(stop => stop()); };
  }, []);
  return <main className="workspace" aria-label="Vyas Notetaker workspace">
    <Toolbar />
    {!comparing && <TabBar />}
    {decodeErrors && <p className="banner" role="alert">Some bytes could not be decoded. Save As to a different file to preserve the original.</p>}
    {missing && <div className="banner" role="alert">File not found. It may have been moved or deleted.
      <button onClick={() => { void commands.run("file.close").catch(reportError); }}>Close tab</button>
      <button onClick={() => { void commands.run("file.locate").catch(reportError); }}>Locate...</button></div>}
    {comparing ? <CompareView /> : pending || restoring ? <div className="empty-workspace" role="status">Loading document...</div> : hasDocument ? <section id="editor-panel" role="tabpanel" className="editor-panel"><EditorHost /><FindBar /></section> :
      <div className="empty-workspace"><button onClick={() => { void commands.run("file.new"); }}>New file</button><button onClick={() => { void commands.run("file.open").catch(reportError); }}>Open file</button></div>}
    <FileErrorDialog />
    <UnsavedChanges />
    <TextPrompt />
    <FindReplaceDialog />
    <ComparePicker />
    <PreferencesDialog />
    <About />
    <StatusBar />
  </main>;
}