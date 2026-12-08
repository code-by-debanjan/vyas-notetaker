import { beforeEach, expect, test } from "vitest";
import { redo, undo, undoDepth } from "@codemirror/commands";
import { EditorSelection, EditorState, StateEffect, type Transaction } from "@codemirror/state";
import { createEditorState, MAX_FORMATTING_LENGTH } from "../src/editor/state";
import { boldBoundaryTransaction, boldTransaction, hasBoldFormatting } from "../src/editor/bold";
import { toggleColumnSelection } from "../src/editor/columnSelect";
import { setupCommands } from "../src/commands/setup";
import { commands } from "../src/commands/registry";
import { makeDocument, useDocuments } from "../src/state/documents";
import { useUI } from "../src/state/ui";
import { useCompare } from "../src/state/compare";
import { deriveMenuState } from "../src/state/menuSync";

function markdownState(text: string, anchor = 0, head = text.length) {
  const state = createEditorState(text);
  return state.update({ selection: EditorSelection.single(anchor, head) }).state;
}
function target(initial: EditorState) {
  let state = initial;
  return { get state() { return state; }, dispatch(transaction: Transaction) { state = transaction.state; } };
}
beforeEach(() => {
  useDocuments.getState().reset();
  useUI.setState({ busy: false, restoring: false });
  useCompare.setState({ active: false });
  setupCommands();
});

test("Bold wraps and exactly unwraps text, preserves both selection directions, and isolates undo/redo", () => {
  for (const backward of [false, true]) {
    const state = markdownState("hello", backward ? 5 : 0, backward ? 0 : 5);
    const view = target(state);
    view.dispatch(boldTransaction(view.state)!);
    expect(view.state.doc.toString()).toBe("**hello**");
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("hello");
    expect(view.state.selection.main.anchor > view.state.selection.main.head).toBe(backward);
    expect(undoDepth(view.state)).toBe(1);
    view.dispatch(boldTransaction(view.state)!);
    expect(view.state.doc.toString()).toBe("hello");
    expect(undoDepth(view.state)).toBe(2);
    undo(view); expect(view.state.doc.toString()).toBe("**hello**");
    undo(view); expect(view.state.doc.toString()).toBe("hello");
    expect(view.state.selection.eq(state.selection)).toBe(true);
    redo(view); expect(view.state.doc.toString()).toBe("**hello**");
    redo(view); expect(view.state.doc.toString()).toBe("hello");
  }
});

test.each([
  ["hello", 2, 2],
  [" hello", 0, 6],
  ["hello ", 0, 6],
  ["hello\nworld", 0, 11],
  ["`hello`", 1, 6],
  ["```md\nhello\n```", 6, 11],
  ["~~~\nhello\n~~~", 4, 9],
  ["    hello", 4, 9],
  ["*hello*", 1, 6],
  ["**hello**", 3, 6],
  ["**before\nhello\nafter**", 9, 14],
  ["`before\nhello\nafter`", 8, 13],
  ["__hello__", 2, 7],
  ["[hello](url)", 1, 6],
  ["![hello](url)", 2, 7],
  ["hello *world*", 0, 12],
  ["<b>hello</b>", 3, 8],
  ["# hello", 2, 7],
  ["- hello", 2, 7],
  ["\\hello", 1, 6],
  ["hello*", 0, 6],
] as const)("unsupported selection stays unchanged: %s (%i, %i)", (text, from, to) => {
  const state = markdownState(text, from, to);
  expect(boldTransaction(state)).toBeNull();
  expect(state.doc.toString()).toBe(text);
  expect(undoDepth(state)).toBe(0);
});

test("plain text elsewhere in a formatted paragraph is eligible and exact nested strong can be toggled off", () => {
  const plain = markdownState("*first* hello `last`", 8, 13);
  expect(boldTransaction(plain)?.newDoc.toString()).toBe("*first* **hello** `last`");
  const nested = markdownState("***hello***", 3, 8);
  expect(boldTransaction(nested)?.newDoc.toString()).toBe("*hello*");
});

test("multiple selections, column mode and read-only documents cannot be modified", () => {
  const state = markdownState("hello world", 0, 5);
  const multi = state.update({ selection: EditorSelection.create([EditorSelection.range(0, 5), EditorSelection.range(6, 11)]) }).state;
  const column = toggleColumnSelection(state).state;
  const readOnly = state.update({ effects: StateEffect.appendConfig.of(EditorState.readOnly.of(true)) }).state;
  for (const unsupported of [multi, column, readOnly]) expect(boldTransaction(unsupported)).toBeNull();
  expect(boldTransaction(createEditorState("hello"))).toBeNull();
});

test("shared Bold command, menu availability and dirty tracking respect document and workspace guards", async () => {
  const document = { ...makeDocument("hello"), path: "C:\\notes\\note.md", state: markdownState("hello") };
  useDocuments.getState().add(document);
  expect(commands.enabled("format.bold")).toBe(true);
  expect(deriveMenuState().find(item => item.id === "format.bold")?.enabled).toBe(true);
  for (const patch of [{ busy: true }, { restoring: true }]) {
    useUI.setState(patch);
    expect(await commands.run("format.bold")).toBe(false);
    useUI.setState({ busy: false, restoring: false });
  }
  useCompare.setState({ active: true });
  expect(await commands.run("format.bold")).toBe(false);
  useCompare.setState({ active: false });
  useDocuments.getState().patch(document.id, { pending: true });
  expect(await commands.run("format.bold")).toBe(false);
  useDocuments.getState().patch(document.id, { pending: false });
  await commands.run("format.bold");
  expect(useDocuments.getState().document?.state.doc.toString()).toBe("**hello**");
  expect(useDocuments.getState().document?.isDirty).toBe(true);
  await commands.run("edit.undo");
  expect(useDocuments.getState().document?.state.doc.toString()).toBe("hello");
  expect(useDocuments.getState().document?.isDirty).toBe(false);
});

test("untitled, Save As, rename, recovery and tab switching retain Bold without changing text or history", async () => {
  const document = { ...makeDocument("hello"), state: createEditorState("hello").update({ selection: EditorSelection.single(0, 5) }).state };
  useDocuments.getState().add(document);
  expect(commands.enabled("format.bold")).toBe(true);
  for (const path of ["C:\\notes\\note.MD", "C:\\notes\\note.txt", "C:\\notes\\note.markdown"]) {
    useDocuments.getState().saved(document.id, path, document.state.doc);
    const active = useDocuments.getState().document!;
    expect(active.isDirty).toBe(false);
    expect(active.state.doc.toString()).toBe("hello");
    expect(active.state.selection.eq(document.state.selection)).toBe(true);
    expect(undoDepth(active.state)).toBe(0);
    expect(commands.enabled("format.bold")).toBe(true);
  }
  await commands.run("format.bold");
  const bold = useDocuments.getState().document!;
  useDocuments.getState().patch(document.id, { path: "C:\\notes\\renamed.txt" });
  expect(commands.enabled("format.bold")).toBe(true);
  expect(useDocuments.getState().document?.isDirty).toBe(true);
  expect(undoDepth(useDocuments.getState().document!.state)).toBe(1);
  useDocuments.getState().patch(document.id, { path: "C:\\notes\\renamed.md" });
  const plain = makeDocument("other");
  useDocuments.getState().add(plain);
  expect(commands.enabled("format.bold")).toBe(false);
  useDocuments.getState().activate(document.id);
  expect(commands.enabled("format.bold")).toBe(true);
  expect(useDocuments.getState().document?.state.doc.eq(bold.state.doc)).toBe(true);
  const recovered = { ...makeDocument("**hello**"), path: "C:\\notes\\restored.md", state: createEditorState("**hello**").update({ selection: EditorSelection.single(2, 7) }).state };
  useDocuments.getState().openMany([recovered], true);
  expect(commands.enabled("format.bold")).toBe(true);
  await commands.run("format.bold");
  expect(useDocuments.getState().document?.state.doc.toString()).toBe("hello");
});

test.each([false, true])("a selection including hidden strong delimiters toggles off (backward: %s)", backward => {
  const state = markdownState("**hello**", backward ? 9 : 0, backward ? 0 : 9);
  const transaction = boldTransaction(state)!;
  expect(transaction.newDoc.toString()).toBe("hello");
  expect(transaction.state.sliceDoc(transaction.newSelection.main.from, transaction.newSelection.main.to)).toBe("hello");
  expect(transaction.newSelection.main.anchor > transaction.newSelection.main.head).toBe(backward);
});

test.each([[2, true], [9, true], [0, false], [7, false]] as const)(
  "deleting a hidden boundary removes both delimiters without deleting text (position %i, backward %s)", (position, backward) => {
    const state = markdownState("**hello**", position, position);
    const view = target(state);
    view.dispatch(boldBoundaryTransaction(state, backward)!);
    expect(view.state.doc.toString()).toBe("hello");
    undo(view);
    expect(view.state.doc.toString()).toBe("**hello**");
    expect(view.state.selection.eq(state.selection)).toBe(true);
    expect(boldBoundaryTransaction(markdownState("**hello**", 4, 4), backward)).toBeNull();
  },
);

test("very long lines disable Bold without changing text, and removing them restores formatting", () => {
  const long = "x".repeat(25_000);
  const state = markdownState(long, 0, 5);
  expect(boldTransaction(state)).toBeNull();
  expect(state.doc.toString()).toBe(long);
  const shortened = state.update({ changes: { from: 5, to: state.doc.length }, selection: EditorSelection.single(0, 5) }).state;
  expect(boldTransaction(shortened)?.newDoc.toString()).toBe("**xxxxx**");
  const pasted = shortened.update({ changes: { from: 5, insert: long } }).state;
  expect(boldTransaction(pasted)).toBeNull();
});

test("the large-document cutoff disables Bold at the boundary and restores it below the boundary", () => {
  const text = "hello\n".repeat(Math.ceil(MAX_FORMATTING_LENGTH / 6)).slice(0, MAX_FORMATTING_LENGTH);
  const state = markdownState(text, 0, 5);
  expect(boldTransaction(state)).toBeNull();
  const smaller = state.update({ changes: { from: 6, to: state.doc.length }, selection: EditorSelection.single(0, 5) }).state;
  expect(boldTransaction(smaller)?.newDoc.toString()).toBe("**hello**\n");
  const grown = smaller.update({ changes: { from: 6, insert: text.slice(6) } }).state;
  expect(grown.doc.length).toBe(MAX_FORMATTING_LENGTH);
  expect(boldTransaction(grown)).toBeNull();
});

test.each([
  ["plain text", false], ["**hello**", true], ["__hello__", true],
  ["**before\nhello\nafter**", true], ["**unclosed", false],
  ["`**literal**`", false], ["```\n**code**\n```", false], ["\\*\\*literal**", false],
  ["plain\n".repeat(2000) + "**later**", true],
] as const)("save warnings detect actual bold formatting (case %#)", (text, expected) => {
  expect(hasBoldFormatting(createEditorState(text))).toBe(expected);
});
