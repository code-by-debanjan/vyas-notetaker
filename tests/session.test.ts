import { beforeEach, expect, test, vi } from "vitest";
import { openSession, sessionSnapshot } from "../src/commands/handlers/session";
import { currentDocument, useDocuments } from "../src/state/documents";
import * as ipc from "../src/platform/ipc";
beforeEach(() => { vi.restoreAllMocks(); useDocuments.getState().reset(); });
test("named sessions contain paths and metadata, never text", () => {
  useDocuments.getState().patch(currentDocument().id, { path: "C:\\notes.txt", name: "notes.txt" });
  const snapshot = sessionSnapshot(); expect(snapshot.tabs).toHaveLength(1);
  expect(Object.keys(snapshot.tabs[0]).sort()).toEqual(["bom", "encoding", "path"]);
});
test("session replacement applies only after all reads succeed", async () => {
  const original = currentDocument().id;
  vi.spyOn(ipc, "readFile").mockResolvedValueOnce({ text: "first", metadata: { path: "C:\\first.txt", encoding: "utf-8", bom: false, eol: "LF", hadErrors: false } }).mockRejectedValueOnce(new Error("permission denied"));
  await expect(openSession({ version: 1, tabs: [{ path: "C:\\first.txt", encoding: "utf-8" }, { path: "C:\\second.txt", encoding: "utf-8" }] }, true)).rejects.toThrow();
  expect(currentDocument().id).toBe(original); expect(useDocuments.getState().documents).toHaveLength(1);
});
test("missing session files become non-destructive placeholders", async () => {
  await openSession({ version: 1, tabs: [{ path: "C:\\missing.txt", encoding: "utf-8", missing: true }] }, true);
  expect(currentDocument().missing).toBe(true); expect(currentDocument().path).toBe("C:\\missing.txt");
});