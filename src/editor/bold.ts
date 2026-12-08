import { isolateHistory } from "@codemirror/commands";
import { ensureSyntaxTree } from "@codemirror/language";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { EditorSelection, EditorState, type Transaction } from "@codemirror/state";
import type { Tree } from "@lezer/common";
import { clearSelectionAnchor } from "./beginEndSelect";
import { columnMode } from "./columnSelect";

const transactions = new WeakMap<EditorState, Transaction | null>();

function exactStrong(state: EditorState, tree: Tree, from: number, to: number) {
  let exact = false;
  tree.iterate({ from: Math.max(0, from - 2), to: Math.min(state.doc.length, to + 2), enter(node) {
    if (node.name !== "StrongEmphasis" || node.from !== from - 2 || node.to !== to + 2) return;
    const first = node.node.firstChild, last = node.node.lastChild;
    exact = first?.name === "EmphasisMark" && first.to === from && last?.name === "EmphasisMark" && last.from === to
      && state.sliceDoc(node.from, from) === "**" && state.sliceDoc(to, node.to) === "**";
  } });
  return exact;
}

function createBoldTransaction(state: EditorState) {
  if (state.readOnly || state.selection.ranges.length !== 1 || state.field(columnMode, false)
    || !markdownLanguage.isActiveAt(state, state.selection.main.from)) return null;
  let range = state.selection.main;
  if (range.empty || state.doc.lineAt(range.from).number !== state.doc.lineAt(range.to).number) return null;
  const text = state.sliceDoc(range.from, range.to);
  if (/^\s|\s$/.test(text)) return null;
  const lineEnd = state.doc.lineAt(range.to).to;
  const tree = ensureSyntaxTree(state, lineEnd, 50);
  if (!tree) return null;
  if (range.to - range.from > 4 && exactStrong(state, tree, range.from + 2, range.to - 2)) {
    range = range.anchor < range.head ? EditorSelection.range(range.from + 2, range.to - 2) : EditorSelection.range(range.to - 2, range.from + 2);
  }
  const remove = exactStrong(state, tree, range.from, range.to);
  if (!remove) {
    let formatted = false;
    tree.iterate({ from: range.from, to: range.to, enter(node) {
      if (node.from < range.to && node.to > range.from && node.name !== "Document" && node.name !== "Paragraph") formatted = true;
      // Inline HTML does not have a containing element node; its whole paragraph is ambiguous.
      if (node.name === "Paragraph") {
        for (let child = node.node.firstChild; child; child = child.nextSibling) if (child.name === "HTMLTag") formatted = true;
      }
    } });
    if (formatted) return null;
  }
  const offset = remove ? -2 : 2;
  const transaction = state.update({
    changes: remove
      ? [{ from: range.from - 2, to: range.from }, { from: range.to, to: range.to + 2 }]
      : [{ from: range.from, insert: "**" }, { from: range.to, insert: "**" }],
    selection: EditorSelection.single(range.anchor + offset, range.head + offset),
    effects: clearSelectionAnchor.of(),
    annotations: isolateHistory.of("full"),
    userEvent: "input.format.bold", scrollIntoView: true,
  });
  if (!remove) {
    const nextTree = ensureSyntaxTree(transaction.state, lineEnd + 4, 50);
    if (!nextTree || !exactStrong(transaction.state, nextTree, range.from + 2, range.to + 2)) return null;
  }
  return transaction;
}

export function boldTransaction(state: EditorState) {
  const cached = transactions.get(state);
  if (cached !== undefined) return cached;
  const transaction = createBoldTransaction(state);
  transactions.set(state, transaction);
  return transaction;
}

export function boldBoundaryTransaction(state: EditorState, backward: boolean) {
  const range = state.selection.main;
  if (!range.empty || state.readOnly || state.selection.ranges.length !== 1 || state.field(columnMode, false)
    || !markdownLanguage.isActiveAt(state, range.head)) return null;
  const tree = ensureSyntaxTree(state, state.doc.lineAt(range.head).to, 50);
  if (!tree) return null;
  let span: { from: number; to: number } | null = null;
  tree.iterate({ from: Math.max(0, range.head - 2), to: Math.min(state.doc.length, range.head + 2), enter(node) {
    if (node.name !== "StrongEmphasis" || state.doc.lineAt(node.from).number !== state.doc.lineAt(node.to).number) return;
    const from = node.from + 2, to = node.to - 2;
    if (!exactStrong(state, tree, from, to)) return;
    if (backward ? range.head === from || range.head === to + 2 : range.head === from - 2 || range.head === to) span = { from, to };
  } });
  if (!span) return null;
  const { from, to } = span;
  const changes = state.changes([{ from: from - 2, to: from }, { from: to, to: to + 2 }]);
  return state.update({
    changes, selection: EditorSelection.cursor(changes.mapPos(range.head)),
    effects: clearSelectionAnchor.of(), annotations: isolateHistory.of("full"), userEvent: "delete.format.bold",
  });
}

export function hasBoldFormatting(state: EditorState) {
  const text = state.doc.toString();
  if (!text.includes("**") && !text.includes("__")) return false;
  const tree = ensureSyntaxTree(state, state.doc.length, 100) ?? markdownLanguage.parser.parse(text);
  let found = false;
  tree.iterate({ enter(node) {
    if (node.name === "StrongEmphasis") found = true;
    return !found;
  } });
  return found;
}
