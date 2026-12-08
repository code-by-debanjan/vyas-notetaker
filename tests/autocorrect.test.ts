import { beforeEach, expect, test, vi } from "vitest";
import { redo, undo, undoDepth } from "@codemirror/commands";
import { EditorSelection, EditorState, StateEffect, type Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import bundle from "../shared/english-autocorrect.json";
import { autocorrectTransaction, reconfigureAutocorrect } from "../src/editor/autocorrect";
import { readCorrections, validateCorrections } from "../src/editor/autocorrectData";
import { createEditorState } from "../src/editor/state";
import { toggleColumnSelection } from "../src/editor/columnSelect";
import { makeDocument, useDocuments } from "../src/state/documents";
import { useSettings } from "../src/state/settings";
import { useUI } from "../src/state/ui";
import { useCompare } from "../src/state/compare";
import { setupCommands } from "../src/commands/setup";
import { commands } from "../src/commands/registry";
import * as ipc from "../src/platform/ipc";

const corrections = validateCorrections(bundle);
function editor(text = "", path: string | null = null, position = text.length) {
  return reconfigureAutocorrect(createEditorState(text), path, true)
    .update({ selection: EditorSelection.cursor(position) }).state;
}
function insert(state: EditorState, text: string, userEvent = "input.type") {
  const from = state.selection.main.head;
  return state.update({ changes: { from, insert: text }, selection: EditorSelection.cursor(from + text.length), userEvent }).state;
}
function typed(state: EditorState, text: string, event = "input.type") {
  for (const character of text) state = insert(state, character, event);
  return state;
}
beforeEach(() => {
  vi.restoreAllMocks();
  useSettings.setState({ englishAutocorrect: true, settingsLoaded: true });
  useUI.setState({ busy: false, restoring: false });
  useCompare.setState({ active: false });
  useDocuments.getState().reset();
});

test.each([
  ["teh ", "the "], ["Teh,", "The,"], ["TEH!", "THE!"], ["recieve?", "receive?"],
  ["accomodations ", "accommodations "], ["WHCIH ", "WHICH "], ["wtih ", "with "],
  ["tEh ", null], ["unrecognized ", null], ["éteh ", null], ["123teh ", null], ["my_teh ", null],
  ["https://teh.test ", null], ["www.teh.com ", null], ["teh.com ", null], ["teh@example.com ", null],
  ["name+teh@example.com ", null], ["teh's ", null], ["teh-name ", null],
  ["teh.", null], ["teh. ", "the. "], ['"teh" ', '"the" '],
])("only exact, newly typed whole words are corrected: %s", (text, expected) => {
  const state = typed(editor(), text);
  const transaction = autocorrectTransaction(state, corrections);
  expect(transaction?.newDoc.toString() ?? null).toBe(expected);
  expect(state.doc.toString()).toBe(text);
});

test("correction is an isolated history event: Undo retains the boundary and does not immediately reapply", () => {
  let state = typed(editor(), "teh ");
  const view = { get state() { return state; }, dispatch(transaction: Transaction) { state = transaction.state; } };
  view.dispatch(autocorrectTransaction(state, corrections)!);
  expect(state.doc.toString()).toBe("the ");
  expect(state.selection.main.head).toBe(4);
  expect(undoDepth(state)).toBe(2);
  undo(view);
  expect(state.doc.toString()).toBe("teh ");
  expect(autocorrectTransaction(state, corrections)).toBeNull();
  redo(view);
  expect(state.doc.toString()).toBe("the ");
  expect(autocorrectTransaction(state, corrections)).toBeNull();
});

test("named CMake build scripts are not prose even though their extension is txt", () => {
  for (const path of ["C:\\code\\CMakeLists.txt", "C:\\code\\CMAKELISTS.TXT"]) {
    expect(autocorrectTransaction(typed(editor("", path), "teh "), corrections)).toBeNull();
  }
  expect(autocorrectTransaction(typed(editor("", "C:\\notes\\ordinary.txt"), "teh "), corrections)?.newDoc.toString()).toBe("the ");
});

test("provenance excludes existing, pasted, programmatic, composed and selected text", () => {
  for (const state of [
    insert(editor("teh"), " "),
    insert(insert(editor(), "teh", "input.paste"), " "),
    typed(editor(), "teh ", "input.type.compose"),
    insert(typed(editor(), "teh"), " ", "input.replace"),
    insert(insert(editor(), "teh", "input"), " "),
    insert(editor("te"), "h "),
  ]) expect(autocorrectTransaction(state, corrections)).toBeNull();
  const selected = editor("old").update({ selection: EditorSelection.single(0, 3) }).state;
  const replaced = selected.update({ changes: { from: 0, to: 3, insert: "teh " }, selection: EditorSelection.cursor(4), userEvent: "input.type" }).state;
  expect(autocorrectTransaction(replaced, corrections)).toBeNull();
});

test("read-only, multiple-cursor, column and disabled states cannot autocorrect", () => {
  const initial = editor();
  for (const state of [
    initial.update({ effects: StateEffect.appendConfig.of(EditorState.readOnly.of(true)) }).state,
    initial.update({ effects: StateEffect.appendConfig.of(EditorView.editable.of(false)) }).state,
    toggleColumnSelection(initial).state,
    reconfigureAutocorrect(initial, null, false),
  ]) expect(autocorrectTransaction(typed(state, "teh "), corrections)).toBeNull();
  const multiple = editor("x\nx").update({ selection: EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(3)]) }).state;
  const state = multiple.update({ changes: [{ from: 1, insert: "teh " }, { from: 3, insert: "teh " }], userEvent: "input.type" }).state;
  expect(autocorrectTransaction(state, corrections)).toBeNull();
});

test.each([
  ["`code ", "`"], ["`code ", ""], ["``code ", ""], ["```\n", "\n```"], ["~~~js\n", ""], ["    ", ""],
  ["[link](", ")"], ["[link](url (", ""], ['<span title="a ', '">'], ['<span title="a > ', ""],
  ["<span> ", "</span>"], ["<div>\n", "\n</div>"], ["<!-- ", " -->"],
])("Markdown exclusions cover complete and unfinished code, destinations and raw HTML (case %#)", (prefix, suffix) => {
  const state = typed(editor(prefix + suffix, "C:\\notes\\note.MARKDOWN", prefix.length), "teh ");
  expect(autocorrectTransaction(state, corrections)).toBeNull();
});

test("Markdown prose after closed syntax and link labels still correct, even without the normal formatting parser", () => {
  for (const [prefix, suffix] of [["`code` ", ""], ["<span>code</span> ", ""], ["[", "](https://example.test)"]]) {
    const state = typed(editor(prefix + suffix, "C:\\notes\\note.md", prefix.length), "teh ");
    expect(autocorrectTransaction(state, corrections)?.newDoc.toString()).toBe(prefix + "the " + suffix);
  }
  const prefix = "x".repeat(20_001) + "\n```\n";
  expect(autocorrectTransaction(typed(editor(prefix, "large.md"), "teh "), corrections)).toBeNull();
  const indented = "x".repeat(20_001) + "\n\n   \t";
  expect(autocorrectTransaction(typed(editor(indented, "large.md"), "teh "), corrections)).toBeNull();
});

test("repeated corrections remain bounded in five-MiB plain and Markdown prose", () => {
  const text = "plain text line\n".repeat(350_000);
  for (const path of [null, "large.md"]) {
    let state = editor(text, path);
    const started = performance.now();
    for (let index = 0; index < 20; index++) {
      state = typed(state, "teh ");
      state = autocorrectTransaction(state, corrections)!.state;
    }
    expect(state.sliceDoc(text.length)).toBe("the ".repeat(20));
    expect(performance.now() - started).toBeLessThan(5000);
  }
});

test.each([["input", "\n"], ["input.tab", "\t"], ["input.list.continue", "\n- "]])("typed %s boundaries retain their insertion when the correction is undone", (event, text) => {
  let state = insert(typed(editor(), "teh"), text, event);
  const view = { get state() { return state; }, dispatch(transaction: Transaction) { state = transaction.state; } };
  view.dispatch(autocorrectTransaction(state, corrections)!);
  expect(state.doc.toString()).toBe("the" + text);
  undo(view);
  expect(state.doc.toString()).toBe("teh" + text);
});

test("preference and path changes reconfigure active, inactive and restored states without changing text, selection or history", () => {
  const documents = [null, "note.TXT", "note.md", "code.ts", "README"].map(path => ({ ...makeDocument("teh"), path }));
  useDocuments.getState().openMany(documents, true);
  for (const document of useDocuments.getState().documents) {
    const candidate = autocorrectTransaction(typed(document.state.update({ selection: EditorSelection.cursor(3) }).state, " teh "), corrections);
    expect(!!candidate).toBe(document.path === null || /\.(txt|md)$/i.test(document.path));
  }
  useSettings.setState({ englishAutocorrect: false });
  for (const document of useDocuments.getState().documents) {
    expect(autocorrectTransaction(typed(document.state, "teh "), corrections)).toBeNull();
    expect(document.isDirty).toBe(false);
    expect(document.state.doc.toString()).toBe("teh");
    expect(undoDepth(document.state)).toBe(0);
  }
  const id = documents[3].id;
  useDocuments.getState().patch(id, { path: "renamed.txt", pending: true });
  useSettings.setState({ englishAutocorrect: true });
  expect(autocorrectTransaction(typed(useDocuments.getState().documents.find(document => document.id === id)!.state, "teh "), corrections)).toBeNull();
  useDocuments.getState().patch(id, { pending: false, state: editor() });
  const restored = useDocuments.getState().documents.find(document => document.id === id)!;
  expect(autocorrectTransaction(typed(restored.state, "teh "), corrections)?.newDoc.toString()).toBe("the ");
  useDocuments.getState().saved(id, "saved.json", restored.savedDoc);
  expect(autocorrectTransaction(typed(useDocuments.getState().documents.find(document => document.id === id)!.state, "teh "), corrections)).toBeNull();
});

test("missing and invalid data produce actionable errors and no correction without a mapping", async () => {
  await expect(readCorrections(async () => { throw new Error("Missing bundled file."); })).rejects.toThrow("Disable English autocorrect in Preferences or reinstall");
  await expect(readCorrections(async () => ({ ...bundle, corrections: { teh: 42 } }))).rejects.toThrow("invalid entry");
  for (const data of [null, {}, { ...bundle, corrections: {} }, { ...bundle, corrections: { teh: "teh" } }, { ...bundle, license: "unknown" }]) {
    expect(() => validateCorrections(data)).toThrow();
  }
  const state = typed(editor(), "teh ");
  expect(autocorrectTransaction(state, null)).toBeNull();
  expect(state.doc.toString()).toBe("teh ");
});

test("expanded correction datasets are accepted while the size limit remains enforced", () => {
  const entries = Array.from({ length: 4097 }, (_, index) => [
    `typo${String.fromCharCode(97 + Math.floor(index / 676), 97 + Math.floor(index / 26) % 26, 97 + index % 26)}`,
    "correction",
  ]);
  expect(validateCorrections({ ...bundle, corrections: Object.fromEntries(entries.slice(0, 4096)) }).size).toBe(4096);
  expect(() => validateCorrections({ ...bundle, corrections: Object.fromEntries(entries) })).toThrow("invalid entry");
});

test("the shared preference command persists the choice and reports save errors", async () => {
  const save = vi.spyOn(ipc, "saveSettings").mockResolvedValue();
  setupCommands();
  await commands.run("preferences.englishAutocorrect", false);
  expect(useSettings.getState().englishAutocorrect).toBe(false);
  expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ englishAutocorrect: false }));
  save.mockRejectedValueOnce(new Error("Settings could not be saved."));
  await expect(commands.run("preferences.englishAutocorrect", true)).rejects.toThrow("Settings could not be saved");
  await expect(commands.run("preferences.englishAutocorrect", "false")).rejects.toThrow("enabled or disabled");
});
