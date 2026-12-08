import { isolateHistory } from "@codemirror/commands";
import { Prec, type ChangeSpec, type StateCommand } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { announceNotice } from "../state/ui";
import { columnMode } from "./columnSelect";

export function editTab(view: Parameters<StateCommand>[0] & Pick<EditorView, "compositionStarted">, outdent = false) {
  const { state } = view;
  if (view.compositionStarted || state.readOnly || !state.facet(EditorView.editable)) return false;
  if (state.selection.ranges.length !== 1 || state.field(columnMode, false)) {
    announceNotice("Tab indentation is unavailable with multiple cursors or column selection. Use a single cursor or normal selection, or press Escape then Tab to move focus.");
    return true;
  }
  const range = state.selection.main;
  const options = { annotations: isolateHistory.of("full"), userEvent: outdent ? "delete.dedent" : "input.tab", scrollIntoView: true };
  if (range.empty && !outdent) {
    view.dispatch(state.update(state.replaceSelection("\t"), options));
    return true;
  }
  const first = state.doc.lineAt(range.from);
  const last = state.doc.lineAt(range.to);
  const end = last.number - (!range.empty && range.to === last.from ? 1 : 0);
  const changes: ChangeSpec[] = [];
  for (let number = first.number; number <= end; number++) {
    const line = state.doc.line(number);
    if (!outdent) changes.push({ from: line.from, insert: "\t" });
    else {
      const length = line.text.startsWith("\t") ? 1 : /^ {1,4}/.exec(line.text)?.[0].length ?? 0;
      if (length) changes.push({ from: line.from, to: line.from + length });
    }
  }
  if (changes.length) {
    const changeSet = state.changes(changes);
    view.dispatch(state.update({ changes: changeSet, selection: state.selection.map(changeSet, 1), ...options }));
  }
  return true;
}

export const tabEditing = Prec.high(keymap.of([{ key: "Tab", run: view => editTab(view), shift: view => editTab(view, true) }]));
