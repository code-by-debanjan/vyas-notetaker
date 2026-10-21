import { beforeEach, expect, test } from "vitest";
import { commands } from "../src/commands/registry";
import { setupCommands } from "../src/commands/setup";
import { useDocuments } from "../src/state/documents";
import { useSettings } from "../src/state/settings";
import { deriveMenuState } from "../src/state/menuSync";

beforeEach(() => { setupCommands(); useDocuments.getState().reset(); useSettings.setState({ wordWrap: false }); });
test("disabled and unknown commands do not dispatch; dirty state drives Save", async () => {
  expect(await commands.run("unknown")).toBe(false);
  expect(await commands.run("file.save")).toBe(false);
  useDocuments.getState().update("notes");
  expect(deriveMenuState().find(item => item.id === "file.save")?.enabled).toBe(true);
  expect(await commands.run("file.save")).toBe(true);
  expect(useDocuments.getState().isDirty).toBe(false);
});
test("Word Wrap command drives the menu checkmark", async () => {
  await commands.run("format.wordWrap");
  expect(deriveMenuState().find(item => item.id === "format.wordWrap")?.checked).toBe(true);
});