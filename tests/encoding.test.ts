import { beforeEach, expect, test, vi } from "vitest";
import { setupCommands } from "../src/commands/setup";
import { commands } from "../src/commands/registry";
import { currentDocument, useDocuments } from "../src/state/documents";
import * as ipc from "../src/platform/ipc";

beforeEach(() => { vi.restoreAllMocks(); useDocuments.getState().reset(); setupCommands(); });
test("Convert keeps text and marks encoding dirty without touching disk", async () => {
  vi.spyOn(ipc, "checkEncoding").mockResolvedValue("utf-16le");
  const write = vi.spyOn(ipc, "writeFile");
  await commands.run("encoding.convert.utf16le");
  expect(currentDocument().encoding).toBe("utf-16le"); expect(currentDocument().bom).toBe(true);
  expect(currentDocument().state.doc.toString()).toBe(""); expect(currentDocument().isDirty).toBe(true); expect(write).not.toHaveBeenCalled();
  useDocuments.getState().updateState(currentDocument().state.update({ selection: { anchor: 0 } }).state);
  expect(currentDocument().isDirty).toBe(true);
});
test("lossy conversion refusal leaves the original encoding unchanged", async () => {
  vi.spyOn(ipc, "checkEncoding").mockRejectedValue(new Error("unrepresentable characters"));
  await expect(commands.run("encoding.convert.windows1252")).rejects.toThrow("unrepresentable");
  expect(currentDocument().encoding).toBe("utf-8"); expect(currentDocument().isDirty).toBe(false);
});