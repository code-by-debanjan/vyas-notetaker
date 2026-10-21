import { commands } from "../commands/registry";
import { setMenuState } from "../platform/ipc";
import { useDocuments } from "./documents";
import { useSettings } from "./settings";
import { useUI } from "./ui";

export function deriveMenuState() {
  return [
    { id: "file.new", enabled: commands.enabled("file.new") },
    { id: "file.save", enabled: commands.enabled("file.save") },
    { id: "file.open", enabled: commands.enabled("file.open") },
    { id: "file.saveAs", enabled: commands.enabled("file.saveAs") },
    { id: "edit.undo", enabled: commands.enabled("edit.undo") },
    { id: "edit.redo", enabled: commands.enabled("edit.redo") },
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
  schedule();
  return () => { disposed = true; unsubscribeDoc(); unsubscribeSettings(); unsubscribeUI(); };
}