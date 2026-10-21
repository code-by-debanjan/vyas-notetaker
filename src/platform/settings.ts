import { loadSettings, saveSettings } from "./ipc";
import { reportError } from "../state/ui";
import { useSettings } from "../state/settings";

export function installSettings() {
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe = () => {};
  const before = useSettings.getState();
  const apply = () => document.documentElement.style.setProperty("--editor-size", `${useSettings.getState().fontSize}px`);
  apply();
  void loadSettings().then(saved => {
    if (disposed) return;
    if (saved && useSettings.getState() === before) useSettings.setState(saved);
    apply();
    unsubscribe = useSettings.subscribe(() => {
      apply(); clearTimeout(timer);
      timer = setTimeout(() => {
        const { wordWrap, fontSize, theme, draftCaching } = useSettings.getState();
        void saveSettings({ wordWrap, fontSize, theme, draftCaching }).catch(reportError);
      }, 150);
    });
  }).catch(reportError);
  return () => { disposed = true; clearTimeout(timer); unsubscribe(); };
}