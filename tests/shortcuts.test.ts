import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { shortcuts } from "../src/commands/registry";
import { displayShortcut, shortcutRows } from "../src/preferences/shortcuts";
test("every literal native menu command has a shared definition", () => {
  const source = readFileSync(new URL("../src-tauri/src/menu/spec.rs", import.meta.url), "utf8");
  const ids = [...source.matchAll(/"((?:file|edit|search|format|app|preferences|tools|tab)\.[A-Za-z][A-Za-z.]+)"/g)].map(match => match[1]);
  expect(ids.length).toBeGreaterThan(30);
  for (const id of ids) expect(Object.prototype.hasOwnProperty.call(shortcuts, id), id).toBe(true);
});
test("reference uses actual OS bindings and includes secondary shortcuts", () => {
  expect(shortcutRows(false).find(row => row.id === "edit.copy")?.bindings).toEqual(["Ctrl+C", "Ctrl+Ins"]);
  expect(shortcutRows(true).find(row => row.id === "search.replace")?.bindings[0]).toBe("Cmd+Alt+F");
  expect(shortcutRows(false, "date/time")).toHaveLength(2);
  expect(displayShortcut("Cmd+Shift+Z", true)).toBe("\u2318\u21e7Z");
});