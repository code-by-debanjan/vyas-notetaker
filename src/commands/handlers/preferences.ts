import { commands } from "../registry";
import { useUI } from "../../state/ui";
import { useSettings } from "../../state/settings";
import { useDocuments } from "../../state/documents";
import { ensureHydrated, flushRecovery } from "../../platform/recovery";
import { flushSettings } from "../../platform/settings";
import { withFileOperation } from "./file";
export function setupPreferencesCommands() {
  commands.register("app.about", { run: () => useUI.setState({ about: true }) });
  commands.register("about.close", { run: () => useUI.setState({ about: false }) });
  commands.register("app.preferences", { run: () => useUI.setState({ preferences: "theme" }) });
  commands.register("preferences.shortcuts", { run: () => useUI.setState({ preferences: "shortcuts" }) });
  commands.register("preferences.close", { run: () => useUI.setState({ preferences: null }) });
  commands.register("preferences.theme", { run: value => {
    if (value === "system" || value === "light" || value === "dark") useSettings.setState({ theme: value });
  } });
  commands.register("preferences.englishAutocorrect", { enabled: () => !useUI.getState().busy, run: async value => {
    if (typeof value !== "boolean") throw new Error("English autocorrect must be enabled or disabled.");
    useSettings.setState({ englishAutocorrect: value, settingsLoaded: true });
    await flushSettings();
  } });
  commands.register("preferences.syntaxHighlighting", { enabled: () => !useUI.getState().busy, run: async value => {
    if (typeof value !== "boolean") throw new Error("Syntax highlighting must be enabled or disabled.");
    useSettings.setState({ syntaxHighlighting: value, settingsLoaded: true });
    await flushSettings();
  } });
  commands.register("preferences.drafts", { enabled: () => !useUI.getState().busy, run: value => withFileOperation(async () => {
    if (typeof value !== "boolean") return;
    if (!value) for (const document of useDocuments.getState().documents) await ensureHydrated(document.id);
    useSettings.setState({ draftCaching: value }); await flushRecovery(); await flushSettings();
  }) });
}