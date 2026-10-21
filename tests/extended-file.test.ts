import { beforeEach, expect, test, vi } from "vitest";
import { commands } from "../src/commands/registry";
import { setupCommands } from "../src/commands/setup";
import { currentDocument, useDocuments } from "../src/state/documents";
import { useConfirmation, resolveUnsaved } from "../src/state/confirmation";
import { closeIds } from "../src/commands/handlers/extendedFile";
import * as ipc from "../src/platform/ipc";

beforeEach(() => { vi.restoreAllMocks(); useDocuments.getState().reset(); setupCommands(); });
test("path-dependent commands disable on untitled documents", () => {
  for (const id of ["file.reveal", "file.openDefault", "file.rename", "file.trash", "file.reload"] as const) expect(commands.enabled(id)).toBe(false);
});
test("close multiple uses one batched decision and Cancel retains every tab", async () => {
  for (let index = 0; index < 2; index++) {
    useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "dirty" } }).state);
    useDocuments.getState().add();
  }
  expect(closeIds("all")).toHaveLength(3);
  const pending = commands.run("file.close.all");
  expect(useConfirmation.getState().prompt?.name).toContain(",");
  resolveUnsaved("cancel"); await pending;
  expect(useDocuments.getState().documents).toHaveLength(3);
});
test("save copy does not rebind or clear the source dirty state", async () => {
  vi.spyOn(ipc, "chooseFilePath").mockResolvedValue("C:\\copy.txt");
  const write = vi.spyOn(ipc, "writeFile").mockResolvedValue();
  useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "copy me" } }).state);
  await commands.run("file.saveCopy");
  expect(write).toHaveBeenCalled(); expect(currentDocument().path).toBeNull(); expect(currentDocument().isDirty).toBe(true);
});