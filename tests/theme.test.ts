import { expect, test, vi } from "vitest";
import { applyTheme } from "../src/platform/theme";
import * as ipc from "../src/platform/ipc";
test("explicit themes update web/native chrome and System removes the override", async () => {
  const root = { dataset: {} as Record<string, string>, style: { colorScheme: "" } };
  vi.stubGlobal("document", { documentElement: root });
  const native = vi.spyOn(ipc, "setWindowTheme").mockResolvedValue();
  try {
    await applyTheme("dark"); expect(root.dataset.theme).toBe("dark"); expect(native).toHaveBeenLastCalledWith("dark");
    await applyTheme("system"); expect(root.dataset.theme).toBeUndefined(); expect(native).toHaveBeenLastCalledWith(null);
  } finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
});