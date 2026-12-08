import { isolateHistory } from "@codemirror/commands";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorSelection, type ChangeSpec, type EditorState, type StateCommand, type Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { clearSelectionAnchor } from "./beginEndSelect";
import { columnMode } from "./columnSelect";

export type ListKind = "bullet" | "numbered";
export type BulletListStyle = "dash" | "circle" | "check";
export type NumberedListStyle = "numbers" | "alphabet" | "roman";
export type ListStyle = BulletListStyle | NumberedListStyle;
export const listStyles = {
  bullet: [{ style: "dash", label: "Dash (-)" }, { style: "circle", label: "Circle (\u25cb)" }, { style: "check", label: "Check (\u2713)" }],
  numbered: [{ style: "numbers", label: "Numbers (1.)" }, { style: "alphabet", label: "Alphabets (a.)" }, { style: "roman", label: "Roman numerals (i.)" }],
} as const;
const transactions = new WeakMap<EditorState, Map<string, Transaction | null>>();
const fencedSelections = new WeakMap<EditorState, boolean>();
const romanDigits = [[1000n, "m"], [900n, "cm"], [500n, "d"], [400n, "cd"], [100n, "c"], [90n, "xc"], [50n, "l"], [40n, "xl"], [10n, "x"], [9n, "ix"], [5n, "v"], [4n, "iv"], [1n, "i"]] as const;

function roman(value: bigint) {
  let text = "";
  for (const [amount, digits] of romanDigits) {
    text += digits.repeat(Number(value / amount));
    value %= amount;
  }
  return text;
}
function romanValue(text: string) {
  const values: Record<string, bigint> = { m: 1000n, d: 500n, c: 100n, l: 50n, x: 10n, v: 5n, i: 1n };
  let value = 0n;
  for (let index = 0; index < text.length; index++) {
    const digit = values[text[index]];
    if (!digit) return null;
    value += digit < (values[text[index + 1]] ?? 0n) ? -digit : digit;
  }
  return value > 0n && roman(value) === text ? value : null;
}
function alphabet(value: bigint) {
  let text = "";
  while (value > 0n) {
    value--;
    text = String.fromCharCode(97 + Number(value % 26n)) + text;
    value /= 26n;
  }
  return text;
}
function alphabetValue(text: string) {
  let value = 0n;
  for (const letter of text) value = value * 26n + BigInt(letter.charCodeAt(0) - 96);
  return value;
}
function marker(style: ListStyle, value = 1n) {
  switch (style) {
    case "dash": return "- ";
    case "circle": return "\u25cb ";
    case "check": return "\u2713 ";
    case "numbers": return `${value}. `;
    case "alphabet": return `${alphabet(value)}. `;
    case "roman": return `${roman(value)}. `;
  }
}

function selectedLines(state: EditorState) {
  const range = state.selection.main;
  const first = state.doc.lineAt(range.from), last = state.doc.lineAt(range.to);
  return { first, last: !range.empty && range.to === last.from ? state.doc.line(last.number - 1) : last };
}
function inFencedCode(state: EditorState) {
  const cached = fencedSelections.get(state);
  if (cached !== undefined) return cached;
  const { first, last } = selectedLines(state);
  const prefix = state.sliceDoc(0, last.to);
  let fenced = false;
  if (/`{3}|~{3}/.test(prefix)) {
    const tree = ensureSyntaxTree(state, last.to, 50) ?? markdownLanguage.parser.parse(prefix);
    tree.iterate({ from: Math.max(0, first.from - 1), to: Math.min(state.doc.length, last.to + 1), enter(node) {
      if (node.name === "FencedCode" && node.from <= last.to && node.to >= first.from) fenced = true;
      return !fenced;
    } });
  }
  fencedSelections.set(state, fenced);
  return fenced;
}
function editable(state: EditorState) {
  return !state.readOnly && state.facet(EditorView.editable) && state.selection.ranges.length === 1 && !state.field(columnMode, false);
}
function listItem(text: string, preferred: NumberedListStyle) {
  const match = /^(\s*)([-+*\u25cb\u2713] |(\d+|[a-z]+)\. )(.*)$/.exec(text);
  if (!match) return null;
  const ordinal = match[3];
  const content = { indent: match[1], marker: match[2], body: match[4] };
  if (ordinal) {
    let style: NumberedListStyle;
    if (/^\d+$/.test(ordinal)) style = "numbers";
    else {
      // Plain text cannot distinguish every alphabetic marker from a Roman numeral.
      const isRoman = romanValue(ordinal) !== null;
      if (isRoman && (preferred === "roman" || ordinal.length > 1 && preferred !== "alphabet")) style = "roman";
      else if (ordinal.length === 1 || preferred === "alphabet") style = "alphabet";
      else return null;
    }
    return { ...content, ordinal, style, kind: "numbered" as const };
  }
  const style = match[2] === "- " ? "dash" : match[2] === "\u25cb " ? "circle" : match[2] === "\u2713 " ? "check" : "other";
  return { ...content, style, kind: "bullet" as const };
}
function createListTransaction(state: EditorState, kind: ListKind, style: ListStyle, apply: boolean, preferred: NumberedListStyle) {
  if (!editable(state) || inFencedCode(state)) return null;
  const { first, last } = selectedLines(state);
  const lines = [];
  let existing: boolean | undefined;
  let remove = !apply;
  for (let index = first.number; index <= last.number; index++) {
    const line = state.doc.line(index);
    if (!line.text.trim() && !state.selection.main.empty) continue;
    const item = listItem(line.text, preferred);
    if (item && (item.kind !== kind || item.style === "other")
      || !item && /^\s*(?:[-+*\u25cb\u2713]|\d+[.)]|[a-z][.)])(?:\s|$)/.test(line.text)) return null;
    if (existing !== undefined && existing !== !!item) return null;
    existing = !!item;
    remove &&= item?.style === style;
    lines.push({ line, item });
  }
  const changes: ChangeSpec[] = [];
  let emptyCursor: number | undefined;
  let number = 1n;
  for (const { line, item } of lines) {
    const indent = item?.indent.length ?? /^\s*/.exec(line.text)![0].length;
    const insert = remove ? "" : marker(style, number++);
    changes.push({ from: line.from + indent, to: line.from + indent + (item?.marker.length ?? 0), insert });
    if (!line.text.trim()) emptyCursor = line.to + insert.length;
  }
  if (!changes.length) return null;
  const changeSet = state.changes(changes);
  return state.update({
    changes: changeSet, selection: emptyCursor === undefined ? state.selection.map(changeSet, 1) : EditorSelection.cursor(emptyCursor),
    effects: clearSelectionAnchor.of(), annotations: isolateHistory.of("full"),
    userEvent: remove ? "delete.format.list" : "input.format.list", scrollIntoView: true,
  });
}
export function listTransaction(state: EditorState, kind: ListKind, style: ListStyle = kind === "bullet" ? "dash" : "numbers",
  apply = false, preferred: NumberedListStyle = style === "alphabet" || style === "roman" ? style : "numbers") {
  if (!listStyles[kind].some(option => option.style === style)) throw new Error("The list style does not match the list type.");
  let cached = transactions.get(state);
  if (!cached) { cached = new Map(); transactions.set(state, cached); }
  const key = `${style}:${apply}:${preferred}`;
  if (!cached.has(key)) cached.set(key, createListTransaction(state, kind, style, apply, preferred));
  return cached.get(key) ?? null;
}

export function continueList(view: Parameters<StateCommand>[0] & Pick<EditorView, "compositionStarted">, preferred: NumberedListStyle = "numbers") {
  const { state } = view;
  if (view.compositionStarted || !editable(state) || !state.selection.main.empty) return false;
  const line = state.doc.lineAt(state.selection.main.head);
  if (state.selection.main.head !== line.to) return false;
  const item = listItem(line.text, preferred);
  if (!item || inFencedCode(state)) return false;
  const next = item.kind === "bullet" ? item.marker : marker(item.style,
    (item.style === "numbers" ? BigInt(item.ordinal) : item.style === "roman" ? romanValue(item.ordinal)! : alphabetValue(item.ordinal)) + 1n);
  const end = item.body.trim() ? `\n${item.indent}${next}` : "";
  const from = end ? line.to : line.from + item.indent.length;
  view.dispatch(state.update({
    changes: { from, to: line.to, insert: end }, selection: EditorSelection.cursor(from + end.length),
    effects: clearSelectionAnchor.of(), annotations: isolateHistory.of("full"),
    userEvent: end ? "input.list.continue" : "delete.list.exit", scrollIntoView: true,
  }));
  return true;
}
