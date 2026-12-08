import { commands } from "./registry";
import { currentDocument, useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { undo, redo, undoDepth, redoDepth } from "@codemirror/commands";
import { setupFileCommands } from "./handlers/file";
import { setupClipboardCommands } from "./handlers/edit";
import { setupTabCommands } from "./handlers/tabs";
import { setupCloseCommands } from "./handlers/close";
import { setupExtendedFileCommands } from "./handlers/extendedFile";
import { printDocument } from "../platform/print";
import { setupEncodingCommands } from "./handlers/encoding";
import { setupExtendedEditCommands } from "./handlers/extendedEdit";
import { useSearch } from "../state/search";
import { closeSearch, navigateMatch } from "../search/controller";
import { setupSearchCommands } from "./handlers/search";
import { setupCompareCommands } from "./handlers/compare";
import { setupSessionCommands } from "./handlers/session";
import { setupPreferencesCommands } from "./handlers/preferences";
import { boldTransaction } from "../editor/bold";
import { useUI } from "../state/ui";
import { useCompare } from "../state/compare";

export function setupCommands() {
  commands.setGuard(id => !(useDocuments.getState().document?.pending && (id.startsWith("edit.") || id.startsWith("encoding.") || id.startsWith("search."))));
  setupFileCommands();
  setupClipboardCommands();
  setupTabCommands();
  setupCloseCommands();
  setupExtendedFileCommands();
  setupEncodingCommands();
  setupExtendedEditCommands();
  setupSearchCommands();
  setupCompareCommands();
  setupSessionCommands();
  setupPreferencesCommands();
  commands.register("app.cycleRegion", { run: () => {
    const regions = [document.querySelector('[role="toolbar"]'), document.querySelector('[role="tablist"][aria-label="Open documents"]'), document.querySelector(".cm-content"), document.querySelector(".status-bar")].filter((region): region is HTMLElement => region instanceof HTMLElement);
    const current = regions.findIndex(region => region.contains(document.activeElement));
    const next = regions[(current + 1) % regions.length];
    const target = next?.querySelector<HTMLElement>('button:not(:disabled), [role="tab"][aria-selected="true"]') ?? next;
    target?.focus();
  } });
  commands.register("search.incremental", { run: () => useSearch.setState({ open: true, panel: null }), enabled: () => !!useDocuments.getState().document });
  commands.register("search.close", { run: closeSearch });
  commands.register("search.query", { run: value => { if (typeof value === "string") useSearch.setState({ term: value }); } });
  commands.register("search.case", { run: () => useSearch.setState(state => ({ options: { ...state.options, matchCase: !state.options.matchCase } })) });
  commands.register("search.next", { run: () => navigateMatch(useSearch.getState().options.backward), enabled: () => useSearch.getState().matches.length > 0 });
  commands.register("search.previous", { run: () => navigateMatch(!useSearch.getState().options.backward), enabled: () => useSearch.getState().matches.length > 0 });
  commands.register("format.increaseFont", { run: () => useSettings.getState().stepFont(1) });
  commands.register("format.decreaseFont", { run: () => useSettings.getState().stepFont(-1) });
  commands.register("format.resetFont", { run: () => useSettings.getState().resetFont() });
  for (const id of ["file.print", "file.printNow"] as const) commands.register(id, {
    enabled: () => !!useDocuments.getState().document,
    run: () => printDocument(currentDocument().state.doc.toString(), useSettings.getState().wordWrap),
  });
  commands.register("edit.undo", {
    run: () => { undo({ state: currentDocument().state, dispatch: transaction => useDocuments.getState().updateState(transaction.state) }); },
    enabled: () => !!useDocuments.getState().document && undoDepth(currentDocument().state) > 0,
  });
  commands.register("edit.redo", {
    run: () => { redo({ state: currentDocument().state, dispatch: transaction => useDocuments.getState().updateState(transaction.state) }); },
    enabled: () => !!useDocuments.getState().document && redoDepth(currentDocument().state) > 0,
  });
  commands.register("format.wordWrap", { run: () => useSettings.getState().toggleWrap() });
  commands.register("format.bold", {
    enabled: () => {
      const document = useDocuments.getState().document;
      return !!document && !document.pending && !useUI.getState().busy && !useUI.getState().restoring
        && !useCompare.getState().active && !!boldTransaction(document.state);
    },
    run: () => {
      const document = currentDocument();
      const transaction = boldTransaction(document.state);
      if (!transaction) throw new Error("Select plain, single-line text or the exact content of a bold span.");
      useDocuments.getState().updateState(transaction.state, document.id);
    },
  });
}