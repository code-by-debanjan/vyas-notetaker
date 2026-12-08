import { commands } from "../commands/registry";
import { setMenuState, type MenuPatch } from "../platform/ipc";
import { useDocuments } from "./documents";
import { useSettings } from "./settings";
import { useUI } from "./ui";
import { useClipboard } from "./clipboard";
import { encodings } from "../commands/handlers/encoding";
import { useSearch } from "./search";
import { useCompare } from "./compare";
import { useListStyles } from "./listStyles";

export function deriveMenuState(): MenuPatch[] {
  return [
    ...(["file.loadSession", "file.saveSession"] as const).map(id => ({ id, enabled: commands.enabled(id) })),
    ...(["search.incremental", "search.next", "search.previous", "search.find", "search.replace", "search.selectNext", "search.selectPrevious", "search.volatileNext", "search.volatilePrevious"] as const).map(id => ({ id, enabled: commands.enabled(id) })),
    ...(["edit.delete", "edit.selectAll", "edit.beginEnd", "edit.column", "edit.insertShort", "edit.insertLong", "edit.copyPath", "edit.copyName", "edit.copyDirectory"] as const).map(id => ({ id, enabled: commands.enabled(id) })),
    ...encodings.flatMap(option => (["set", "convert"] as const).map(mode => ({
      id: `encoding.${mode}.${option.id}`, enabled: commands.enabled(`encoding.${mode}.${option.id}`),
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
    { id: "format.bold", enabled: commands.enabled("format.bold") },
    ...(["format.bulletedList", "format.numberedList"] as const).map(id => ({ id, enabled: commands.enabled(id) })),
  ];
}
export function syncMenus(onError: (error: unknown) => void) {
  let disposed = false;
  let scheduled = false;
  let running = false;
  let dirty = false;
  const sent = new Map<string, { enabled?: boolean; checked?: boolean }>();
  function schedule() {
    dirty = true;
    if (scheduled || running || disposed) return;
    scheduled = true;
    queueMicrotask(async () => {
      scheduled = false; running = true;
      try {
        while (dirty && !disposed) {
          dirty = false;
          const patch = deriveMenuState().filter(item => {
            const previous = sent.get(item.id);
            return !previous || previous.enabled !== item.enabled || previous.checked !== ("checked" in item ? item.checked : undefined);
          });
          if (!patch.length) continue;
          await setMenuState(patch);
          for (const item of patch) sent.set(item.id, item);
        }
      } catch (error) { sent.clear(); onError(error); }
      finally { running = false; }
    });
  }
  const unsubscribeDoc = useDocuments.subscribe(schedule);
  const unsubscribeSettings = useSettings.subscribe(schedule);
  const unsubscribeUI = useUI.subscribe((state, previous) => { if (state.busy !== previous.busy || state.restoring !== previous.restoring) schedule(); });
  const unsubscribeClipboard = useClipboard.subscribe(schedule);
  const unsubscribeSearch = useSearch.subscribe(schedule);
  const unsubscribeCompare = useCompare.subscribe(schedule);
  const unsubscribeListStyles = useListStyles.subscribe(schedule);
  schedule();
  return () => { disposed = true; unsubscribeDoc(); unsubscribeSettings(); unsubscribeUI(); unsubscribeClipboard(); unsubscribeSearch(); unsubscribeCompare(); unsubscribeListStyles(); };
}