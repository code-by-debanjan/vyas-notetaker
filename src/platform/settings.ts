import { loadSettings, saveSettings } from "./ipc";
import { reportError } from "../state/ui";
import { useSettings } from "../state/settings";
import { applyTheme } from "./theme";
let writes = Promise.resolve();
export async function flushSettings() {
  const { wordWrap, fontSize, theme, draftCaching, englishAutocorrect, syntaxHighlighting } = useSettings.getState();
  writes = writes.catch(() => {}).then(() => saveSettings({ wordWrap, fontSize, theme, draftCaching, englishAutocorrect, syntaxHighlighting }));
  await writes;
}

export function installSettings() {
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe = () => {};
  const before = useSettings.getState();
  let previousTheme = "";
  const apply = () => {
    const state = useSettings.getState();
    document.documentElement.style.setProperty("--editor-size", `${state.fontSize}px`);
    if (previousTheme !== state.theme) { previousTheme = state.theme; void applyTheme(state.theme).catch(reportError); }
  };
  apply();
  void loadSettings().then(saved => {
    if (disposed) return;
    useSettings.setState(saved && useSettings.getState() === before ? { ...saved, settingsLoaded: true } : { settingsLoaded: true });
    apply();
    unsubscribe = useSettings.subscribe(() => {
      apply(); clearTimeout(timer);
      timer = setTimeout(() => {
        void flushSettings().catch(reportError);
      }, 150);
    });
  }).catch(reportError);
  return () => { disposed = true; clearTimeout(timer); unsubscribe(); };
}