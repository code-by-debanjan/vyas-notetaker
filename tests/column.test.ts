import { expect, test } from "vitest";
import { undo } from "@codemirror/commands";
import { createEditorState } from "../src/editor/state";
import { columnAtCoordinates, columnDelete, columnMode, columnMovement, toggleColumnSelection } from "../src/editor/columnSelect";
import type { EditorView } from "@codemirror/view";
test("keyboard rectangles pad ragged short lines and edit in one undo step", () => {
  let state = createEditorState("abcdef\nx\nabcdef");
  state = state.update({ selection: { anchor: 2 } }).state; state = toggleColumnSelection(state).state;
  state = columnMovement(state, "ArrowDown")!.state; state = columnMovement(state, "ArrowDown")!.state;
  state = columnMovement(state, "ArrowRight")!.state;
  expect(state.selection.ranges).toHaveLength(3);
  state = state.update(state.replaceSelection("Z"), { userEvent: "input.type" }).state;
  expect(state.doc.toString()).toBe("abZdef\nx Z\nabZdef");
  undo({ state, dispatch: transaction => { state = transaction.state; } });
  expect(state.doc.toString()).toBe("abcdef\nx\nabcdef");
});
test("tab characters use visual columns and virtual backspace does not delete short-row text", () => {
  let state = createEditorState("\tAB\n\tCD"); state = state.update({ selection: { anchor: 1 } }).state;
  state = toggleColumnSelection(state).state; state = columnMovement(state, "ArrowDown")!.state; state = columnMovement(state, "ArrowRight")!.state;
  state = state.update(state.replaceSelection("_"), { userEvent: "input.type" }).state;
  expect(state.doc.toString()).toBe("\t_B\n\t_D");
  let short = createEditorState("abcd\nx"); short = short.update({ selection: { anchor: 3 } }).state;
  short = toggleColumnSelection(short).state; short = columnMovement(short, "ArrowDown")!.state;
  short = columnDelete(short, true)!.state; expect(short.doc.toString()).toBe("abd\nx");
});
test("column mode toggles per state without altering text", () => {
  const original = createEditorState("plain"); const active = toggleColumnSelection(original).state;
  expect(active.field(columnMode)).not.toBeNull(); expect(original.field(columnMode)).toBeNull();
  expect(toggleColumnSelection(active).state.field(columnMode)).toBeNull(); expect(active.doc.toString()).toBe("plain");
});
test("pointer geometry retains virtual columns beyond a short row", () => {
  const state = createEditorState("x");
  const view = { state, defaultCharacterWidth: 8, posAtCoords: () => 1, coordsAtPos: () => ({ right: 8 }) } as unknown as EditorView;
  expect(columnAtCoordinates(view, 32, 0)).toEqual({ line: 1, column: 4 });
});