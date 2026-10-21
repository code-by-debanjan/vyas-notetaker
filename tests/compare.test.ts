import { expect, test, vi } from "vitest";
import { compareSources } from "../src/commands/handlers/compare";
import * as ipc from "../src/platform/ipc";
import { useCompare } from "../src/state/compare";
import { setupCommands } from "../src/commands/setup";
import { commands } from "../src/commands/registry";
test("closing an in-flight comparison ignores stale results and disables source edits", async () => {
  setupCommands(); let finish!: (result: { hunks: []; additions: number; deletions: number; modifications: number }) => void;
  vi.spyOn(ipc, "compareTexts").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  try {
    const pending = compareSources({ name: "left", text: "a" }, { name: "right", text: "b" });
    expect(commands.enabled("edit.selectAll")).toBe(false);
    await commands.run("compare.close"); finish({ hunks: [], additions: 0, deletions: 0, modifications: 0 }); await pending;
    expect(useCompare.getState().active).toBe(false); expect(useCompare.getState().result).toBeNull();
  } finally { vi.restoreAllMocks(); }
});