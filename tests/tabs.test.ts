import { beforeEach, expect, test } from "vitest";
import { commands } from "../src/commands/registry";
import { setupCommands } from "../src/commands/setup";
import { currentDocument, useDocuments } from "../src/state/documents";

beforeEach(() => { setupCommands(); useDocuments.getState().reset(); });
test("three tabs retain independent text, history, selection and scroll", async () => {
  const first = currentDocument().id;
  useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "first" }, selection: { anchor: 3 } }).state);
  useDocuments.getState().setScroll(first, 120, 18);
  await commands.run("tab.new"); const second = currentDocument().id;
  useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "second" } }).state);
  await commands.run("tab.new");
  expect(useDocuments.getState().documents).toHaveLength(3);
  expect(commands.enabled("edit.undo")).toBe(false);
  await commands.run("tab.activate", first);
  expect(currentDocument().state.selection.main.head).toBe(3);
  expect(currentDocument().scroll).toEqual({ top: 120, left: 18 });
  await commands.run("edit.undo"); expect(currentDocument().state.doc.toString()).toBe("");
  await commands.run("tab.activate", second);
  expect(currentDocument().state.doc.toString()).toBe("second");
});
test("reorder/cycle/closing last tab preserve invariants", async () => {
  const first = currentDocument().id;
  await commands.run("tab.new"); const second = currentDocument().id;
  await commands.run("tab.reorder", { id: second, before: first });
  expect(useDocuments.getState().documents.map(document => document.id)).toEqual([second, first]);
  await commands.run("tab.next"); expect(currentDocument().id).toBe(first);
  await commands.run("file.close"); await commands.run("file.close");
  expect(useDocuments.getState().activeId).toBeNull();
  expect(useDocuments.getState().document).toBeNull();
  expect(commands.enabled("edit.undo")).toBe(false);
  await commands.run("tab.new"); expect(useDocuments.getState().documents).toHaveLength(1);
});