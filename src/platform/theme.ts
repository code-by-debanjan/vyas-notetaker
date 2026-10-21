import { setWindowTheme } from "./ipc";
import type { Preferences } from "../state/settings";
export async function applyTheme(theme: Preferences["theme"]) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === "system" ? "light dark" : theme;
  await setWindowTheme(theme === "system" ? null : theme);
}