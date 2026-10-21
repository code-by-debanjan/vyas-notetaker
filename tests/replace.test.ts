import { expect, test, vi } from "vitest";
import { undo } from "@codemirror/commands";
import { createEditorState } from "../src/editor/state";
import { defaultOptions, findMatches } from "../src/search/searchEngine";
import { replaceMatches } from "../src/search/replace";
import { setupCommands } from "../src/commands/setup";
import { commands } from "../src/commands/registry";
import { currentDocument, useDocuments } from "../src/state/documents";
import { useSearch } from "../src/state/search";
import * as worker from "../src/search/runSearch";
test("regex replacement captures and Replace All are one undo step", () => {
  const original = createEditorState("name=one name=two");
  const options = { ...defaultOptions, mode: "regex" as const };
  const matches = findMatches(original.doc.toString(), "name=(\\w+)", options);
  let state = replaceMatches(original, matches, "$1:$&", options);
  expect(state.doc.toString()).toBe("one:name=one two:name=two");
  undo({ state, dispatch: transaction => { state = transaction.state; } });
  expect(state.doc.toString()).toBe(original.doc.toString());
});
test("normal replacement is literal and stale results never apply", () => {
  const state = createEditorState("a a"); const matches = findMatches("a a", "a", defaultOptions);
  expect(replaceMatches(state, matches, "$1", defaultOptions).doc.toString()).toBe("$1 $1");
  expect(() => replaceMatches(createEditorState("changed"), matches, "x", defaultOptions)).toThrow("changed");
});
test("volatile searches leave stored query/history/results untouched", async () => {
  setupCommands(); useDocuments.getState().reset();
  useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "word word" }, selection: { anchor: 0, head: 4 } }).state);
  const stored = findMatches("word word", "stored", defaultOptions);
  useSearch.setState({ term: "stored", history: ["stored"], matches: stored });
  vi.spyOn(worker, "runSearch").mockReturnValue({ promise: Promise.resolve(findMatches("word word", "word", defaultOptions)), cancel: () => {} });
  try {
    await commands.run("search.volatileNext");
    expect(currentDocument().state.selection.main.from).toBe(5);
    expect(useSearch.getState().term).toBe("stored"); expect(useSearch.getState().history).toEqual(["stored"]);
    expect(useSearch.getState().matches).toBe(stored);
  } finally { vi.restoreAllMocks(); }
});