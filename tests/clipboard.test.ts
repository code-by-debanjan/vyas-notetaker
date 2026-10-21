import { beforeEach, expect, test, vi } from "vitest";
import { EditorSelection } from "@codemirror/state";
import * as ipc from "../src/platform/ipc";
import { commands } from "../src/commands/registry";
import { setupCommands } from "../src/commands/setup";
import { useDocuments } from "../src/state/documents";
import { useClipboard } from "../src/state/clipboard";

beforeEach(() => {
  vi.restoreAllMocks(); setupCommands(); useDocuments.getState().reset();
  useClipboard.setState({ hasText: true });
  const state = useDocuments.getState().document.state;
  useDocuments.getState().updateState(state.update({ changes: { from: 0, insert: "hello world" }, selection: EditorSelection.single(0, 5) }).state);
});
test("copy and cut use selection and preserve text if clipboard write fails", async () => {
  const write = vi.spyOn(ipc, "writeClipboard").mockResolvedValue();
  await commands.run("edit.copy");
  expect(write).toHaveBeenCalledWith("hello");
  expect(useDocuments.getState().document.state.doc.toString()).toBe("hello world");
  write.mockRejectedValue(new Error("clipboard unavailable"));
  await expect(commands.run("edit.cut")).rejects.toThrow("clipboard unavailable");
  expect(useDocuments.getState().document.state.doc.toString()).toBe("hello world");
});
test("paste replaces the selected range and undo restores it", async () => {
  vi.spyOn(ipc, "readClipboard").mockResolvedValue("new");
  await commands.run("edit.paste");
  expect(useDocuments.getState().document.state.doc.toString()).toBe("new world");
  await commands.run("edit.undo");
  expect(useDocuments.getState().document.state.doc.toString()).toBe("hello world");
});
test("a delayed paste never edits a different document", async () => {
  let finish!: (text: string) => void;
  vi.spyOn(ipc, "readClipboard").mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = commands.run("edit.paste");
  useDocuments.getState().reset();
  finish("unexpected text"); await pending;
  expect(useDocuments.getState().document.state.doc.toString()).toBe("");
});