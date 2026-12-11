import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { commands } from "./commands/registry";
import { setupCommands } from "./commands/setup";
import { onMenuCommand, onWindowFocus, onCloseRequested } from "./platform/ipc";
import { syncMenus } from "./state/menuSync";
import { EditorHost } from "./editor/EditorHost";
import { FileErrorDialog } from "./dialogs/FileError";
import { reportError, useUI } from "./state/ui";
import { refreshDocumentLanguages, useDocuments } from "./state/documents";
import { Toolbar } from "./workspace/Toolbar";
import { refreshClipboard } from "./state/clipboard";
import { TabBar } from "./workspace/tabs/TabBar";
import { installLocalShortcuts } from "./editor/keymap";
import { UnsavedChanges } from "./dialogs/UnsavedChanges";
import { FormattedSaveWarning } from "./dialogs/FormattedSaveWarning";
import { TextPrompt } from "./dialogs/TextPrompt";
import { installSettings } from "./platform/settings";
import { installSearch } from "./search/controller";
import { FindBar } from "./search/FindBar";
import { useCompare } from "./state/compare";
import { installRecovery } from "./platform/recovery";
import { installFileInputs } from "./platform/inputs";
import { StatusBar } from "./workspace/StatusBar";
import { useSearch } from "./state/search";
import { useSettings } from "./state/settings";
import { wrapCompartment } from "./editor/state";
import { documentLanguage, formattingCompartment } from "./editor/language";
import { EditorView } from "@codemirror/view";
import { initializeAutocorrect } from "./editor/autocorrectData";
import { loadProgrammingLanguages, programmingLanguage, syntaxConfiguration } from "./editor/syntax";

const CompareView = lazy(() => import("./compare/CompareView").then(module => ({ default: module.CompareView })));
const ComparePicker = lazy(() => import("./compare/ComparePicker").then(module => ({ default: module.ComparePicker })));
const PreferencesDialog = lazy(() => import("./preferences/PreferencesDialog").then(module => ({ default: module.PreferencesDialog })));
const About = lazy(() => import("./dialogs/About").then(module => ({ default: module.About })));
const FindReplaceDialog = lazy(() => import("./search/FindReplaceDialog").then(module => ({ default: module.FindReplaceDialog })));

setupCommands();
export default function App() {
  const workspace = useRef<HTMLElement>(null);
  const decodeErrors = useDocuments(state => state.document?.hadErrors);
  const hasDocument = useDocuments(state => !!state.document);
  const missing = useDocuments(state => state.document?.missing);
  const pending = useDocuments(state => state.document?.pending);
  const restoring = useUI(state => state.restoring);
  const preferences = useUI(state => state.preferences);
  const about = useUI(state => state.about);
  const picker = useCompare(state => state.picker);
  const searchPanel = useSearch(state => state.panel);
  const wrap = useSettings(state => state.wordWrap);
  const wrapLimited = useDocuments(state => !!state.document && wrap && wrapCompartment.get(state.document.state) !== EditorView.lineWrapping);
  const formattingLimited = useDocuments(state => !!state.document && formattingCompartment.get(state.document.state) !== documentLanguage);
  const comparing = useCompare(state => state.active);
  const englishAutocorrect = useSettings(state => state.englishAutocorrect);
  const settingsLoaded = useSettings(state => state.settingsLoaded);
  const syntaxHighlighting = useSettings(state => state.syntaxHighlighting);
  const needsLanguages = useDocuments(state => state.documents.some(document => !document.pending && programmingLanguage(document.path) !== null));
  const syntax = useDocuments(state => state.document?.state.facet(syntaxConfiguration));
  const [languageStatus, setLanguageStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [autocorrectStatus, setAutocorrectStatus] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    const element = workspace.current!;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !event.deltaY ||
        !(event.target instanceof Element) || !event.target.closest(".cm-editor")) return;
      event.preventDefault();
      useSettings.getState().stepFont(event.deltaY < 0 ? 1 : -1);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, []);
  useEffect(() => {
    if (!settingsLoaded || !syntaxHighlighting || !needsLanguages) return;
    let disposed = false;
    setLanguageStatus("loading");
    void loadProgrammingLanguages().then(() => {
      if (!disposed) { refreshDocumentLanguages(); setLanguageStatus("ready"); }
    }).catch(error => {
      if (!disposed) { refreshDocumentLanguages(); setLanguageStatus("failed"); reportError(error); }
    });
    return () => { disposed = true; };
  }, [settingsLoaded, syntaxHighlighting, needsLanguages]);
  useEffect(() => {
    if (!settingsLoaded || !englishAutocorrect) return;
    let disposed = false;
    setAutocorrectStatus("loading");
    void initializeAutocorrect().then(() => { if (!disposed) setAutocorrectStatus("ready"); }).catch(error => {
      if (!disposed) { setAutocorrectStatus("failed"); reportError(error); }
    });
    return () => { disposed = true; };
  }, [settingsLoaded, englishAutocorrect]);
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
  return <main ref={workspace} className="workspace" aria-label="Vyas Notetaker workspace">
    <Toolbar />
    {!comparing && <TabBar />}
    {decodeErrors && <p className="banner" role="alert">Some bytes could not be decoded. Save As to a different file to preserve the original.</p>}
    {englishAutocorrect && autocorrectStatus === "loading" && <p className="banner" role="status">English autocorrect is loading. Typing remains available and unchanged until it is ready.</p>}
    {englishAutocorrect && autocorrectStatus === "failed" && <p className="banner" role="alert">English autocorrect is unavailable. Typing is unchanged. Disable it in Preferences or reinstall Vyas to restore its bundled data.</p>}
    {syntaxHighlighting && needsLanguages && languageStatus === "loading" && <p className="banner" role="status">Syntax highlighting is loading. Files remain editable.</p>}
    {syntaxHighlighting && needsLanguages && languageStatus === "failed" && <p className="banner" role="alert">Syntax highlighting is unavailable. Files remain editable without coloring. Disable it in Preferences or reinstall Vyas to restore its bundled languages.</p>}
    {syntax?.language && syntax.enabled && syntax.paused && <p className="banner" role="status">Syntax highlighting is paused for documents with 1,000,000 or more characters or lines longer than 20,000 characters.</p>}
    {wrapLimited && <p className="banner" role="status">Wrapping is disabled for very long lines.</p>}
    {formattingLimited && <p className="banner" role="status">Bold editing and preview are disabled for documents with 1,000,000 or more characters or lines longer than 20,000 characters. Formatting markers remain in the text.</p>}
    {missing && <div className="banner" role="alert">File not found. It may have been moved or deleted.
      <button onClick={() => { void commands.run("file.close").catch(reportError); }}>Close tab</button>
      <button onClick={() => { void commands.run("file.locate").catch(reportError); }}>Locate...</button></div>}
    {comparing ? <Suspense fallback={<div role="status">Loading comparison...</div>}><CompareView /></Suspense> : pending || restoring ? <div className="empty-workspace" role="status">Loading document...</div> : hasDocument ? <section id="editor-panel" role="tabpanel" className="editor-panel"><EditorHost /><FindBar /></section> :
      <div className="empty-workspace"><button onClick={() => { void commands.run("file.new"); }}>New file</button><button onClick={() => { void commands.run("file.open").catch(reportError); }}>Open file</button></div>}
    <FileErrorDialog />
    <UnsavedChanges />
    <FormattedSaveWarning />
    <TextPrompt />
    <Suspense fallback={null}>
      {searchPanel && <FindReplaceDialog />}
      {picker && <ComparePicker />}
      {preferences && <PreferencesDialog />}
      {about && <About />}
    </Suspense>
    <StatusBar />
  </main>;
}