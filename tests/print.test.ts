import { expect, test, vi } from "vitest";
import * as ipc from "../src/platform/ipc";
import { printDocument } from "../src/platform/print";
test("printing uses literal text, honors wrap and cleans up after failure", async () => {
  const output = { className: "", dataset: {} as Record<string, string>, textContent: "", remove: vi.fn() };
  vi.stubGlobal("document", { createElement: () => output, body: { append: vi.fn() } });
  vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.spyOn(ipc, "printCurrentView").mockRejectedValue(new Error("no printer"));
  try {
    await expect(printDocument("<script>unsafe()</script>", true)).rejects.toThrow("no printer");
    expect(output.textContent).toBe("<script>unsafe()</script>");
    expect(output.dataset.wrap).toBe("true"); expect(output.remove).toHaveBeenCalled();
  } finally { vi.restoreAllMocks(); vi.unstubAllGlobals(); }
});