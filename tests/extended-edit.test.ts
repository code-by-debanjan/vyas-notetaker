import { beforeEach, expect, test } from "vitest";
import { setupCommands } from "../src/commands/setup";
import { commands } from "../src/commands/registry";
import { currentDocument, useDocuments } from "../src/state/documents";
import { editorKey } from "../src/editor/state";
beforeEach(() => { setupCommands(); useDocuments.getState().reset(); });
test("Begin/End Select extends from a stable anchor and toggles off", async () => {
  useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "abcdef" }, selection: { anchor: 1 } }).state);
  await commands.run("edit.beginEnd");
  useDocuments.getState().updateState(currentDocument().state.update({ selection: { anchor: 4 } }).state);
  expect(currentDocument().state.selection.main.from).toBe(1); expect(currentDocument().state.selection.main.to).toBe(4);
  await commands.run("edit.beginEnd");
  useDocuments.getState().updateState(currentDocument().state.update({ selection: { anchor: 5 } }).state);
  expect(currentDocument().state.selection.main.empty).toBe(true);
});
test("Select All/Delete affect content without clipboard and secondary keys normalize", async () => {
  useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "content" } }).state);
  await commands.run("edit.selectAll"); await commands.run("edit.delete");
  expect(currentDocument().state.doc.length).toBe(0);
  expect(editorKey("Shift+Del")).toBe("Shift-Delete"); expect(editorKey("Ctrl+Ins")).toBe("Ctrl-Insert");
});