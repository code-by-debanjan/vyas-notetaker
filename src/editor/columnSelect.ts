import { countColumn, EditorSelection, EditorState, findColumn, StateEffect, StateField, Transaction, type Text } from "@codemirror/state";
import { crosshairCursor, EditorView, keymap, rectangularSelection, ViewPlugin } from "@codemirror/view";
import { isolateHistory } from "@codemirror/commands";
import { reportError } from "../state/ui";
import { clearSelectionAnchor } from "./beginEndSelect";
export type Column = { anchorLine: number; anchorColumn: number; headLine: number; headColumn: number; pointer?: boolean };
export const setColumnMode = StateEffect.define<Column | null>();
export const clearColumnMode = StateEffect.define<void>();
const MAX_COLUMN = 100_000;
export function columnSelection(document: Text, mode: Column, tabSize: number) {
  const top = Math.min(mode.anchorLine, mode.headLine); const bottom = Math.max(mode.anchorLine, mode.headLine);
  if (bottom - top >= 10_000 || top < 1 || bottom > document.lines || Math.max(mode.anchorColumn, mode.headColumn) > MAX_COLUMN) throw new Error("The rectangular selection exceeds its safe size limit.");
  const ranges = [];
  for (let number = top; number <= bottom; number++) {
    const line = document.line(number);
    const anchor = line.from + findColumn(line.text, mode.anchorColumn, tabSize);
    const head = line.from + findColumn(line.text, mode.headColumn, tabSize);
    ranges.push(EditorSelection.range(anchor, head));
  }
  return EditorSelection.create(ranges, mode.headLine - top);
}
export const columnMode = StateField.define<Column | null>({
  create: () => null,
  update(mode, transaction) {
    if (transaction.effects.some(effect => effect.is(clearColumnMode))) return null;
    const changed = transaction.effects.find(effect => effect.is(setColumnMode));
    if (changed) return changed.value as Column | null;
    if (!mode) return null;
    if (transaction.docChanged) {
      let multiline = false; transaction.changes.iterChanges((_from, _to, _start, _end, inserted) => { if (inserted.lines > 1) multiline = true; });
      if (multiline) return null;
      const anchor = transaction.newDoc.lineAt(transaction.changes.mapPos(transaction.startState.doc.line(mode.anchorLine).from)).number;
      const line = transaction.newDoc.lineAt(transaction.newSelection.main.head);
      const column = transaction.isUserEvent("delete") ? Math.min(mode.anchorColumn, mode.headColumn) : countColumn(line.text, transaction.startState.tabSize, transaction.newSelection.main.head - line.from);
      return { anchorLine: anchor, headLine: line.number, anchorColumn: column, headColumn: column };
    }
    return transaction.selection && !mode.pointer ? null : mode;
  },
});
export function toggleColumnSelection(state: EditorState) {
  if (state.field(columnMode)) return state.update({ effects: setColumnMode.of(null) });
  const head = state.selection.main.head; const line = state.doc.lineAt(head);
  const column = Math.min(MAX_COLUMN, countColumn(line.text, state.tabSize, head - line.from));
  return state.update({ effects: setColumnMode.of({ anchorLine: line.number, headLine: line.number, anchorColumn: column, headColumn: column }), selection: EditorSelection.cursor(head) });
}
export function columnMovement(state: EditorState, key: string) {
  const mode = state.field(columnMode);
  if (!mode) return null;
  const next = { ...mode };
  if (key === "ArrowLeft") next.headColumn = Math.max(0, next.headColumn - 1);
  if (key === "ArrowRight") next.headColumn = Math.min(MAX_COLUMN, next.headColumn + 1);
  if (key === "ArrowUp") next.headLine = Math.max(1, next.headLine - 1);
  if (key === "ArrowDown") next.headLine = Math.min(state.doc.lines, next.headLine + 1);
  if (key === "Home") next.headColumn = 0;
  if (key === "End") next.headColumn = Math.min(MAX_COLUMN, countColumn(state.doc.line(next.headLine).text, state.tabSize));
  return state.update({ selection: columnSelection(state.doc, next, state.tabSize), effects: setColumnMode.of(next), scrollIntoView: true });
}
export function columnDelete(state: EditorState, backward: boolean) {
  const mode = state.field(columnMode); if (!mode) return null;
  const left = Math.min(mode.anchorColumn, mode.headColumn); const right = Math.max(mode.anchorColumn, mode.headColumn);
  const start = left === right && backward ? Math.max(0, left - 1) : left;
  const end = left === right && !backward ? Math.min(MAX_COLUMN, right + 1) : right;
  const selected = columnSelection(state.doc, { ...mode, anchorColumn: start, headColumn: end }, state.tabSize);
  const changes = state.changes(selected.ranges.map(range => ({ from: range.from, to: range.to, insert: "" })));
  const selection = EditorSelection.create(selected.ranges.map(range => EditorSelection.cursor(changes.mapPos(range.from))), selected.mainIndex);
  return state.update({ changes, selection, effects: setColumnMode.of({ ...mode, anchorColumn: start, headColumn: start }), annotations: isolateHistory.of("full"), userEvent: "delete.column", scrollIntoView: true });
}
const padVirtualColumns = EditorState.transactionFilter.of(transaction => {
  const mode = transaction.startState.field(columnMode);
  if (!mode || !transaction.docChanged || !transaction.isUserEvent("input")) return transaction;
  const left = Math.min(mode.anchorColumn, mode.headColumn);
  const changes: { from: number; to: number; insert: string }[] = [];
  let padded = false; let value: string | undefined; let inconsistent = false;
  transaction.changes.iterChanges((from, to, _start, _end, inserted) => {
    let text = inserted.toString();
    if (value === undefined) value = text; else if (value !== text) inconsistent = true;
    const line = transaction.startState.doc.lineAt(from);
    if (from === to && from === line.to) {
      const amount = Math.max(0, left - countColumn(line.text, transaction.startState.tabSize));
      if (amount) { text = " ".repeat(amount) + text; padded = true; }
    }
    changes.push({ from, to, insert: text });
  });
  if (!padded) return transaction;
  const changeSet = transaction.startState.changes(changes);
  const nextColumn = countColumn(" ".repeat(left) + (value ?? ""), transaction.startState.tabSize);
  return { changes: changeSet,
    selection: EditorSelection.create(transaction.startState.selection.ranges.map(range => EditorSelection.cursor(changeSet.mapPos(range.to, 1))), transaction.startState.selection.mainIndex),
    effects: [...transaction.effects, setColumnMode.of(inconsistent || value?.includes("\n") ? null : { ...mode, anchorColumn: nextColumn, headColumn: nextColumn })],
    annotations: [Transaction.userEvent.of(transaction.annotation(Transaction.userEvent) ?? "input"), Transaction.addToHistory.of(transaction.annotation(Transaction.addToHistory) ?? true), isolateHistory.of("full")],
    scrollIntoView: transaction.scrollIntoView, filter: false,
  };
});
const movementKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
export function columnAtCoordinates(view: EditorView, x: number, y: number) {
  const position = view.posAtCoords({ x, y }, false);
  if (position === null) return null;
  const line = view.state.doc.lineAt(position);
  let column = countColumn(line.text, view.state.tabSize, position - line.from);
  const end = position === line.to ? view.coordsAtPos(line.to) : null;
  if (end && x > end.right) column += Math.max(0, Math.round((x - end.right) / view.defaultCharacterWidth));
  return { line: line.number, column: Math.min(MAX_COLUMN, column) };
}
const pointerColumns = ViewPlugin.fromClass(class {
  private blocked = false;
  constructor(readonly view: EditorView) {
    view.dom.ownerDocument.addEventListener("mousemove", this.move);
    view.dom.ownerDocument.addEventListener("mouseup", this.end);
  }
  start(event: MouseEvent) {
    if (event.button !== 0) return false;
    this.blocked = false;
    if (!event.altKey) { if (this.view.state.field(columnMode)) this.view.dispatch({ effects: clearColumnMode.of() }); return false; }
    const point = columnAtCoordinates(this.view, event.clientX, event.clientY);
    if (point) this.view.dispatch({ effects: [clearSelectionAnchor.of(), setColumnMode.of({ anchorLine: point.line, headLine: point.line, anchorColumn: point.column, headColumn: point.column, pointer: true })] });
    return false;
  }
  move = (event: MouseEvent) => {
    const mode = this.view.state.field(columnMode);
    if (!mode?.pointer || !(event.buttons & 1)) return;
    const point = columnAtCoordinates(this.view, event.clientX, event.clientY); if (!point) return;
    const next = { ...mode, headLine: point.line, headColumn: point.column };
    try { this.view.dispatch({ effects: setColumnMode.of(next), selection: columnSelection(this.view.state.doc, next, this.view.state.tabSize) }); }
    catch (error) { event.stopImmediatePropagation(); if (!this.blocked) reportError(error); this.blocked = true; }
  };
  end = () => {
    const mode = this.view.state.field(columnMode); if (!mode?.pointer) return;
    queueMicrotask(() => { if (this.view.dom.isConnected) this.view.dispatch({ effects: setColumnMode.of({ ...mode, pointer: false }) }); });
  };
  destroy() {
    this.view.dom.ownerDocument.removeEventListener("mousemove", this.move);
    this.view.dom.ownerDocument.removeEventListener("mouseup", this.end);
  }
}, { eventHandlers: { mousedown(event) { return this.start(event); } } });
export const columnExtensions = [columnMode, padVirtualColumns, pointerColumns, rectangularSelection(), crosshairCursor(),
  keymap.of([...movementKeys.flatMap(key => [key, `Shift-${key}`].map(binding => ({ key: binding, run: (view: EditorView) => {
    try { const transaction = columnMovement(view.state, key); if (!transaction) return false; view.dispatch(transaction); }
    catch (error) { reportError(error); } return true;
  } }))), ...["Backspace", "Delete"].map(key => ({ key, run: (view: EditorView) => {
    const transaction = columnDelete(view.state, key === "Backspace"); if (!transaction) return false; view.dispatch(transaction); return true;
  } }))]),
];