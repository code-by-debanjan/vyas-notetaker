import { beforeEach, expect, test } from "vitest";
import { redo, undo, undoDepth } from "@codemirror/commands";
import { countColumn, EditorSelection, EditorState, StateEffect, type Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { createEditorState } from "../src/editor/state";
import { editTab } from "../src/editor/tabEditing";
import { columnMode, columnMovement, toggleColumnSelection } from "../src/editor/columnSelect";
import { useUI } from "../src/state/ui";

function target(initial: EditorState) {
  let state = initial;
  return { get state() { return state; }, compositionStarted: false,
    dispatch(transaction: Transaction) { state = transaction.state; } };
}
beforeEach(() => useUI.setState({ error: null, notice: "" }));

test("Tab inserts one literal tab at four-column stops and isolates undo from typing", () => {
  for (const column of [0, 1, 3, 4, 7]) {
    let state = createEditorState(" ".repeat(column));
    state = state.update({ selection: { anchor: column }, changes: { from: column, insert: "x" }, userEvent: "input.type" }).state;
    const view = target(state);
    expect(editTab(view)).toBe(true);
    expect(view.state.doc.toString()).toBe(" ".repeat(column) + "\tx");
    const head = view.state.selection.main.head;
    expect(countColumn(view.state.doc.sliceString(0, head), view.state.tabSize)).toBe(column + 4 - column % 4);
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe(state.doc.toString());
    expect(redo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe(" ".repeat(column) + "\tx");
  }
});

test("Tab indents selected lines once, excludes the last line start and preserves selection direction", () => {
  for (const backward of [false, true]) {
    let state = createEditorState("ab\n cd\nlast");
    const end = state.doc.line(3).from;
    state = state.update({ selection: EditorSelection.single(backward ? end : 1, backward ? 1 : end) }).state;
    const view = target(state);
    editTab(view);
    expect(view.state.doc.toString()).toBe("\tab\n\t cd\nlast");
    expect(view.state.selection.main.anchor > view.state.selection.main.head).toBe(backward);
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)).toBe("b\n\t cd\n");
    expect(undoDepth(view.state)).toBe(1);
    undo(view);
    expect(view.state.doc.toString()).toBe(state.doc.toString());
    expect(view.state.selection.eq(state.selection)).toBe(true);
    redo(view);
    expect(view.state.doc.toString()).toBe("\tab\n\t cd\nlast");
  }
});

test("Shift+Tab removes only one leading tab or up to four leading spaces per selected line", () => {
  let state = createEditorState("\tab\n     cd\n  \tef\nlast");
  state = state.update({ selection: EditorSelection.single(0, state.doc.line(4).from) }).state;
  const view = target(state);
  editTab(view, true);
  expect(view.state.doc.toString()).toBe("ab\n cd\n\tef\nlast");
  expect(undoDepth(view.state)).toBe(1);
  undo(view);
  expect(view.state.doc.toString()).toBe(state.doc.toString());
  redo(view);
  expect(view.state.doc.toString()).toBe("ab\n cd\n\tef\nlast");
});

test("single-line selections and blank selected lines indent, and a collapsed Shift+Tab outdents its line", () => {
  let state = createEditorState("ab\n\ncd");
  state = state.update({ selection: EditorSelection.single(1, 2) }).state;
  const view = target(state);
  editTab(view);
  expect(view.state.doc.toString()).toBe("\tab\n\ncd");
  view.dispatch(view.state.update({ selection: EditorSelection.single(0, view.state.doc.length) }));
  editTab(view);
  expect(view.state.doc.toString()).toBe("\t\tab\n\t\n\tcd");
  view.dispatch(view.state.update({ selection: { anchor: 3 } }));
  editTab(view, true);
  expect(view.state.doc.toString()).toBe("\tab\n\t\n\tcd");
});

test("multiple cursors and virtual-column rectangles remain unchanged with an explicit notice", () => {
  let multi = createEditorState("abcd\nx");
  multi = multi.update({ selection: EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(6)]) }).state;
  let rectangle = createEditorState("abcd\nx");
  rectangle = rectangle.update({ selection: { anchor: 3 } }).state;
  rectangle = toggleColumnSelection(rectangle).state;
  const singleColumn = rectangle;
  rectangle = columnMovement(rectangle, "ArrowDown")!.state;
  rectangle = columnMovement(rectangle, "ArrowRight")!.state;
  for (const state of [multi, singleColumn, rectangle]) for (const outdent of [false, true]) {
    const view = target(state);
    expect(editTab(view, outdent)).toBe(true);
    expect(view.state).toBe(state);
    expect(view.state.field(columnMode)).toBe(state.field(columnMode));
    expect(undoDepth(view.state)).toBe(0);
    expect(useUI.getState().notice).toContain("multiple cursors or column selection");
    expect(useUI.getState().error).toBeNull();
  }
});

test("Tab does not intercept composition, read-only or noneditable views", () => {
  const composing = target(createEditorState("text"));
  composing.compositionStarted = true;
  const readOnly = target(createEditorState("text").update({ effects: StateEffect.appendConfig.of(EditorState.readOnly.of(true)) }).state);
  const noneditable = target(createEditorState("text").update({ effects: StateEffect.appendConfig.of(EditorView.editable.of(false)) }).state);
  for (const view of [composing, readOnly, noneditable]) {
    const state = view.state;
    expect(editTab(view)).toBe(false);
    expect(view.state).toBe(state);
  }
  expect(useUI.getState().error).toBeNull();
});
