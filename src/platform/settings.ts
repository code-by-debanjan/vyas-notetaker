import { loadSettings, saveSettings } from "./ipc";
import { reportError } from "../state/ui";
import { useSettings, type Preferences } from "../state/settings";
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
  const preferenceKeys: (keyof Preferences)[] = ["wordWrap", "fontSize", "theme", "draftCaching", "englishAutocorrect", "syntaxHighlighting"];
  const changed = new Set<keyof Preferences>();
  const stopTracking = useSettings.subscribe((current, previous) => {
    for (const key of preferenceKeys) if (current[key] !== previous[key]) changed.add(key);
  });
  let previousTheme = "";
  const apply = () => {
    const state = useSettings.getState();
    document.documentElement.style.setProperty("--editor-size", `${state.fontSize}px`);
    if (previousTheme !== state.theme) { previousTheme = state.theme; void applyTheme(state.theme).catch(reportError); }
  };
  apply();
  void loadSettings().then(saved => {
    if (disposed) return;
    const current = useSettings.getState();
    stopTracking();
    useSettings.setState(saved ? {
      ...saved,
      wordWrap: changed.has("wordWrap") ? current.wordWrap : saved.wordWrap,
      fontSize: changed.has("fontSize") ? current.fontSize : saved.fontSize,
      theme: changed.has("theme") ? current.theme : saved.theme,
      draftCaching: changed.has("draftCaching") ? current.draftCaching : saved.draftCaching,
      englishAutocorrect: changed.has("englishAutocorrect") ? current.englishAutocorrect : saved.englishAutocorrect,
      syntaxHighlighting: changed.has("syntaxHighlighting") ? current.syntaxHighlighting : saved.syntaxHighlighting,
      settingsLoaded: true,
    } : { settingsLoaded: true });
    apply();
    const scheduleSave = () => {
      apply(); clearTimeout(timer);
      timer = setTimeout(() => {
        void flushSettings().catch(reportError);
      }, 150);
    };
    unsubscribe = useSettings.subscribe(scheduleSave);
    if (changed.size) scheduleSave();
  }).catch(error => { stopTracking(); reportError(error); });
  return () => { disposed = true; clearTimeout(timer); stopTracking(); unsubscribe(); };
}