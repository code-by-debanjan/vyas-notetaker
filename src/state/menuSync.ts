import { commands } from "../commands/registry";
import { setMenuState } from "../platform/ipc";
import { useDocuments } from "./documents";
import { useSettings } from "./settings";
import { useUI } from "./ui";
import { useClipboard } from "./clipboard";
import { encodings } from "../commands/handlers/encoding";
import { useSearch } from "./search";
import { useCompare } from "./compare";

export function deriveMenuState() {
  return [
    ...(["file.loadSession", "file.saveSession"] as const).map(id => ({ id, enabled: commands.enabled(id) })),
    ...(["search.incremental", "search.next", "search.previous", "search.find", "search.replace", "search.selectNext", "search.selectPrevious", "search.volatileNext", "search.volatilePrevious"] as const).map(id => ({ id, enabled: commands.enabled(id) })),
    ...(["edit.delete", "edit.selectAll", "edit.beginEnd", "edit.insertShort", "edit.insertLong", "edit.copyPath", "edit.copyName", "edit.copyDirectory"] as const).map(id => ({ id, enabled: commands.enabled(id) })),
    ...encodings.flatMap(option => ["set", "convert"].map(mode => ({
      id: `encoding.${mode}.${option.id}`, enabled: !useUI.getState().busy && !!useDocuments.getState().document,
      ...(mode === "set" ? { checked: option.id !== "ansi" && option.encoding === useDocuments.getState().document?.encoding && option.bom === useDocuments.getState().document?.bom } : {}),
    }))),
    ...(["file.reveal", "file.openDefault", "file.reload", "file.saveCopy", "file.saveAll", "file.rename", "file.trash", "file.close.all", "file.close.others", "file.close.left", "file.close.right", "file.close.unmodified", "file.print", "file.printNow"] as const)
      .map(id => ({ id, enabled: commands.enabled(id) })),
    { id: "file.new", enabled: commands.enabled("file.new") },
    { id: "file.save", enabled: commands.enabled("file.save") },
    { id: "file.open", enabled: commands.enabled("file.open") },
    { id: "file.saveAs", enabled: commands.enabled("file.saveAs") },
    { id: "file.close", enabled: commands.enabled("file.close") },
    { id: "tab.new", enabled: commands.enabled("tab.new") },
    { id: "tab.next", enabled: commands.enabled("tab.next") },
    { id: "tab.previous", enabled: commands.enabled("tab.previous") },
    { id: "app.quit", enabled: commands.enabled("app.quit") },
    { id: "edit.undo", enabled: commands.enabled("edit.undo") },
    { id: "edit.redo", enabled: commands.enabled("edit.redo") },
    { id: "edit.cut", enabled: commands.enabled("edit.cut") },
    { id: "edit.copy", enabled: commands.enabled("edit.copy") },
    { id: "edit.paste", enabled: commands.enabled("edit.paste") },
    { id: "format.wordWrap", checked: useSettings.getState().wordWrap },
  ];
}
export function syncMenus(onError: (error: unknown) => void) {
  let disposed = false;
  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      if (!disposed) void setMenuState(deriveMenuState()).catch(onError);
    });
  }
  const unsubscribeDoc = useDocuments.subscribe(schedule);
  const unsubscribeSettings = useSettings.subscribe(schedule);
  const unsubscribeUI = useUI.subscribe(schedule);
  const unsubscribeClipboard = useClipboard.subscribe(schedule);
  const unsubscribeSearch = useSearch.subscribe(schedule);
  const unsubscribeCompare = useCompare.subscribe(schedule);
  schedule();
  return () => { disposed = true; unsubscribeDoc(); unsubscribeSettings(); unsubscribeUI(); unsubscribeClipboard(); unsubscribeSearch(); unsubscribeCompare(); };
}