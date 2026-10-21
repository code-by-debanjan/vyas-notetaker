import { beforeEach, expect, test } from "vitest";
import { commands } from "../src/commands/registry";
import { setupCommands } from "../src/commands/setup";
import { useDocuments } from "../src/state/documents";
import { useSettings } from "../src/state/settings";
import { deriveMenuState } from "../src/state/menuSync";
import { editorKey } from "../src/editor/state";

beforeEach(() => { setupCommands(); useDocuments.getState().reset(); useSettings.setState({ wordWrap: false }); });
test("display shortcuts normalize letter keys for CodeMirror", () => {
  expect(editorKey("Ctrl+Z")).toBe("Ctrl-z");
  expect(editorKey("Cmd+Shift+Z")).toBe("Meta-Shift-z");
});
test("disabled and unknown commands do not dispatch; dirty state drives Save", async () => {
  expect(await commands.run("unknown")).toBe(false);
  expect(await commands.run("file.save")).toBe(false);
  const state = useDocuments.getState().document.state;
  useDocuments.getState().updateState(state.update({ changes: { from: 0, insert: "notes" } }).state);
  expect(deriveMenuState().find(item => item.id === "file.save")?.enabled).toBe(true);
  expect(await commands.run("file.save")).toBe(true);
  expect(useDocuments.getState().document.isDirty).toBe(false);
});
test("Word Wrap command drives the menu checkmark", async () => {
  await commands.run("format.wordWrap");
  expect(deriveMenuState().find(item => item.id === "format.wordWrap")?.checked).toBe(true);
});
test("undo/redo history and dirty state share the document's EditorState", async () => {
  const state = useDocuments.getState().document.state;
  useDocuments.getState().updateState(state.update({ changes: { from: 0, insert: "hello" } }).state);
  expect(commands.enabled("edit.undo")).toBe(true);
  expect(commands.enabled("edit.redo")).toBe(false);
  await commands.run("edit.undo");
  expect(useDocuments.getState().document.state.doc.toString()).toBe("");
  expect(useDocuments.getState().document.isDirty).toBe(false);
  expect(commands.enabled("edit.redo")).toBe(true);
  await commands.run("edit.redo");
  expect(useDocuments.getState().document.state.doc.toString()).toBe("hello");
});