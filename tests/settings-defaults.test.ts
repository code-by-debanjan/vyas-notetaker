import { afterEach, beforeEach, expect, test, vi } from "vitest";
import * as ipc from "../src/platform/ipc";
import { installSettings } from "../src/platform/settings";
import { useSettings } from "../src/state/settings";
import { useUI } from "../src/state/ui";
import type { Preferences } from "../src/state/settings";

vi.mock("../src/platform/ipc", () => ({
  loadSettings: vi.fn(), saveSettings: vi.fn(), setWindowTheme: vi.fn(),
}));
const root = { dataset: { theme: "light" } as Record<string, string>, style: { colorScheme: "", setProperty: vi.fn() } };
let dispose = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("document", { documentElement: root });
  root.dataset = { theme: "light" };
  useSettings.setState(useSettings.getInitialState(), true);
  useUI.setState({ error: null });
  vi.mocked(ipc.loadSettings).mockResolvedValue(null);
  vi.mocked(ipc.saveSettings).mockResolvedValue();
  vi.mocked(ipc.setWindowTheme).mockResolvedValue();
});
afterEach(() => {
  dispose(); vi.clearAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals();
});

test("a fresh profile applies Light to the frontend and native window without writing over settings", async () => {
  dispose = installSettings();
  await vi.advanceTimersByTimeAsync(200);
  expect(root.dataset.theme).toBe("light");
  expect(root.style.colorScheme).toBe("light");
  expect(ipc.setWindowTheme).toHaveBeenLastCalledWith("light");
  expect(ipc.saveSettings).not.toHaveBeenCalled();
});

test.each<Preferences["theme"]>(["light", "dark", "system"])("saved %s is preserved on load and subsequent saves", async theme => {
  const saved: Preferences = { wordWrap: true, fontSize: 18, theme, draftCaching: false, englishAutocorrect: true, syntaxHighlighting: true };
  vi.mocked(ipc.loadSettings).mockResolvedValue(saved);
  dispose = installSettings();
  await vi.advanceTimersByTimeAsync(200);
  expect(useSettings.getState().theme).toBe(theme);
  expect(root.dataset.theme).toBe(theme === "system" ? undefined : theme);
  expect(ipc.setWindowTheme).toHaveBeenLastCalledWith(theme === "system" ? null : theme);
  expect(ipc.saveSettings).not.toHaveBeenCalled();
  useSettings.getState().stepFont(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(ipc.saveSettings).toHaveBeenLastCalledWith({ ...saved, fontSize: 20 });
});

test("invalid settings keep the existing error reporting path and are not overwritten", async () => {
  vi.mocked(ipc.loadSettings).mockRejectedValue({ code: "settings", message: "The preferences file is invalid." });
  dispose = installSettings();
  await vi.advanceTimersByTimeAsync(200);
  expect(useUI.getState().error?.message).toBe("The preferences file is invalid.");
  expect(ipc.saveSettings).not.toHaveBeenCalled();
});

test("a font change made while settings load is saved without losing other preferences", async () => {
  const saved: Preferences = { wordWrap: true, fontSize: 18, theme: "dark", draftCaching: false, englishAutocorrect: false, syntaxHighlighting: false };
  let resolve!: (settings: Preferences) => void;
  vi.mocked(ipc.loadSettings).mockReturnValue(new Promise(res => { resolve = res; }));
  dispose = installSettings();
  useSettings.getState().stepFont(1);
  useSettings.getState().toggleWrap();
  useSettings.getState().toggleWrap();
  resolve(saved);
  await vi.advanceTimersByTimeAsync(200);
  expect(useSettings.getState()).toMatchObject({ ...saved, fontSize: 16, wordWrap: false });
  expect(ipc.saveSettings).toHaveBeenLastCalledWith({ ...saved, fontSize: 16, wordWrap: false });
});

test.each([false, true])("syntax highlighting choice %s survives loading and saving", async syntaxHighlighting => {
  const saved: Preferences = { wordWrap: false, fontSize: 14, theme: "light", draftCaching: true, englishAutocorrect: true, syntaxHighlighting };
  vi.mocked(ipc.loadSettings).mockResolvedValue(saved);
  dispose = installSettings();
  await vi.advanceTimersByTimeAsync(200);
  expect(useSettings.getState().syntaxHighlighting).toBe(syntaxHighlighting);
  useSettings.getState().stepFont(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(ipc.saveSettings).toHaveBeenLastCalledWith({ ...saved, fontSize: 16 });
});
