import { expect, test } from "vitest";
import config from "../src-tauri/tauri.conf.json";
import { middleName, safeName } from "../src/workspace/tabs/TabBar";
import { commands } from "../src/commands/registry";
import { setupCommands } from "../src/commands/setup";
import { currentDocument, useDocuments } from "../src/state/documents";
test("Windows keeps native decorations, minimum size and safe long-name extensions", () => {
  expect(config.app.windows[0].decorations).toBe(true);
  expect(config.app.windows[0].minWidth).toBe(640); expect(config.app.windows[0].minHeight).toBe(400);
  expect(middleName("a very long document title.verylongextension").endsWith(".verylongextension")).toBe(true);
  expect(safeName("deceptive\u202etxt.exe")).toContain("\\u202e");
});
test("tab-local reorder commands preserve the active document", async () => {
  setupCommands(); useDocuments.getState().reset(); const first = currentDocument().id;
  await commands.run("tab.new"); const second = currentDocument().id;
  await commands.run("tab.moveLeft"); expect(useDocuments.getState().documents.map(document => document.id)).toEqual([second, first]);
  expect(currentDocument().id).toBe(second);
  await commands.run("tab.moveRight"); expect(useDocuments.getState().documents.map(document => document.id)).toEqual([first, second]);
});