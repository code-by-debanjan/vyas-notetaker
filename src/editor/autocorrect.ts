import { isolateHistory } from "@codemirror/commands";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { Compartment, Facet, StateField, Transaction, type EditorState } from "@codemirror/state";
import { EditorView, ViewPlugin } from "@codemirror/view";
import { columnMode } from "./columnSelect";
import { englishCorrections } from "./autocorrectData";
import { reportError } from "../state/ui";
import { isMarkdownPath } from "./language";
import { programmingLanguage } from "./syntax";

type Configuration = { enabled: boolean; mode: "plain" | "markdown" | "off" };
type Word = { from: number; to: number; end: number };
type TypedWord = { word: Word | null; pending: Word | null };
const empty: TypedWord = { word: null, pending: null };
export const autocorrectCompartment = new Compartment();
const configuration = Facet.define<Configuration, Configuration>({
  combine: values => values[0] ?? { enabled: true, mode: "plain" },
});
const typedWord = StateField.define<TypedWord>({
  create: () => empty,
  update(previous, transaction) {
    const config = transaction.state.facet(configuration);
    const start = transaction.startState;
    if (!config.enabled || config.mode === "off" || start.readOnly || !start.facet(EditorView.editable)
      || start.field(columnMode, false) || start.selection.ranges.length !== 1 || !start.selection.main.empty) return empty;
    if (!transaction.docChanged) return transaction.selection !== undefined || config !== start.facet(configuration) ? empty : previous;
    if (transaction.newSelection.ranges.length !== 1 || !transaction.newSelection.main.empty) return empty;
    let input: { from: number; to: number; text: string } | undefined;
    let count = 0;
    transaction.changes.iterChanges((from, to, _newFrom, _newTo, text) => { input = { from, to, text: text.toString() }; count++; });
    if (count !== 1 || !input || input.from !== input.to || input.from !== start.selection.main.head
      || transaction.newSelection.main.head !== input.from + input.text.length) return empty;
    const { from, text } = input;
    const word = previous.word;
    const event = transaction.annotation(Transaction.userEvent);
    const boundary = event === "input" && /^\n[ \t]*$/.test(text) || event === "input.list.continue" && text.startsWith("\n")
      || event === "input.tab" && text === "\t";
    if (boundary) return word?.end === from ? { word: null, pending: word } : empty;
    if (event !== "input.type" || text.length !== 1) return empty;
    if (/^[A-Za-z]$/.test(text)) {
      if (word && word.to === from) return { word: { from: word.from, to: from + 1, end: from + 1 }, pending: null };
      if (from && /[\p{L}\p{N}_]/u.test(start.sliceDoc(from - 1, from))) return empty;
      return { word: { from, to: from + 1, end: from + 1 }, pending: null };
    }
    if (!word || word.end !== from) return empty;
    // Periods and quotes may continue addresses or contractions. Wait for a clear boundary.
    if (/^[."'\u2019\u201d]$/.test(text)) return { word: { ...word, end: from + 1 }, pending: null };
    if (!/^[ \t\n,!?;)\]}"'*]$/.test(text)) return empty;
    return { word: null, pending: word };
  },
});

export function reconfigureAutocorrect(state: EditorState, path: string | null, enabled: boolean) {
  const mode = isMarkdownPath(path) ? "markdown" : programmingLanguage(path) ? "off" : path === null || /\.txt$/i.test(path) ? "plain" : "off";
  const current = state.facet(configuration);
  if (current.enabled === enabled && current.mode === mode) return state;
  return state.update({ effects: autocorrectCompartment.reconfigure(configuration.of({ enabled, mode })) }).state;
}
function escaped(text: string, position: number) {
  let backslashes = 0;
  while (position > 0 && text[--position] === "\\") backslashes++;
  return backslashes % 2 !== 0;
}
function incompleteMarkup(prefix: string) {
  let ticks = 0;
  for (const match of prefix.matchAll(/`+/g)) {
    if (!ticks && !escaped(prefix, match.index)) ticks = match[0].length;
    else if (ticks === match[0].length) ticks = 0;
  }
  if (ticks) return true;
  for (const match of prefix.matchAll(/\]\(/g)) {
    if (escaped(prefix, match.index)) continue;
    let depth = 1;
    for (let index = match.index + 2; index < prefix.length && depth; index++) {
      if (escaped(prefix, index)) continue;
      if (prefix[index] === "(") depth++;
      else if (prefix[index] === ")") depth--;
    }
    if (depth) return true;
  }
  for (const match of prefix.matchAll(/<(?:\/?[A-Za-z][\w:-]*|!--)(?=[\s/>]|$)/g)) {
    let quote = "", closed = false;
    for (let index = match.index + 1; index < prefix.length; index++) {
      const character = prefix[index];
      if (quote) { if (character === quote) quote = ""; }
      else if (character === "'" || character === '"') quote = character;
      else if (character === ">") { closed = true; break; }
    }
    if (!closed) return true;
  }
  return false;
}
function markdownExcluded(state: EditorState, word: Word) {
  const line = state.doc.lineAt(word.to);
  let tree = ensureSyntaxTree(state, line.to, 50);
  if (!tree) {
    const prefix = state.sliceDoc(0, line.to);
    if (!/[`~<\[]/.test(prefix) && !/^(?: {4}|[ \t]*\t)/.test(state.sliceDoc(line.from, word.from))) return false;
    tree = markdownLanguage.parser.parse(prefix);
  }
  const excluded = new Set(["InlineCode", "FencedCode", "CodeBlock", "URL", "LinkTitle", "HTMLTag", "HTMLBlock", "CommentBlock", "ProcessingInstruction"]);
  let blocked = false;
  tree.iterate({ from: word.from, to: word.to, enter(node) {
    if (excluded.has(node.name)) blocked = true;
    return !blocked;
  } });
  if (blocked) return true;
  let container = tree.resolveInner(word.from, 1);
  for (let parent = container.parent; parent; parent = parent.parent) {
    if (parent.name === "Paragraph" || parent.name.endsWith("Heading")) container = parent;
  }
  const tags: string[] = [];
  let prefixStart = container.from;
  tree.iterate({ from: container.from, to: word.from, enter(node) {
    if (node.name !== "HTMLTag" || node.to > word.from) return;
    prefixStart = node.to;
    const text = state.sliceDoc(node.from, node.to);
    const tag = /^<(\/?)([A-Za-z][\w:-]*)\b/.exec(text);
    if (!tag) return;
    const name = tag[2].toLowerCase();
    if (tag[1]) { const index = tags.lastIndexOf(name); if (index >= 0) tags.splice(index); }
    else if (!/\/>$/.test(text) && !/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(name)) tags.push(name);
  } });
  // The Markdown tree cannot classify delimiters that the user has not closed yet.
  return tags.length > 0 || incompleteMarkup(state.sliceDoc(prefixStart, word.from));
}
function wholeWord(state: EditorState, word: Word) {
  const line = state.doc.lineAt(word.from);
  const from = Math.max(line.from, word.from - 256), to = Math.min(line.to, word.to + 256);
  const before = state.sliceDoc(from, word.from).match(/\S*$/)![0];
  const after = state.sliceDoc(word.to, to).match(/^\S*/)![0];
  if (from > line.from && before.length === word.from - from || to < line.to && after.length === to - word.to) return false;
  return /^[([{"'\u201c\u2018*]*$/.test(before) && /^[.,!?;)\]}"'\u201d\u2019*]*$/.test(after);
}
export function autocorrectTransaction(state: EditorState, corrections: ReadonlyMap<string, string> | null = englishCorrections()): Transaction | null {
  const word = state.field(typedWord, false)?.pending;
  if (!word || !corrections || !wholeWord(state, word)) return null;
  const text = state.sliceDoc(word.from, word.to);
  let replacement = corrections.get(text.toLowerCase());
  if (!replacement) return null;
  if (text === text.toUpperCase()) replacement = replacement.toUpperCase();
  else if (/^[A-Z][a-z]+$/.test(text)) replacement = replacement[0].toUpperCase() + replacement.slice(1);
  else if (text !== text.toLowerCase()) return null;
  if (state.facet(configuration).mode === "markdown" && markdownExcluded(state, word)) return null;
  return state.update({
    changes: { from: word.from, to: word.to, insert: replacement },
    annotations: isolateHistory.of("full"), userEvent: "input.autocorrect",
  });
}
const correctTyping = ViewPlugin.fromClass(class {
  destroyed = false;
  // Effect-only store synchronization recreates views, but retains pending-word identity.
  constructor(readonly view: EditorView) { this.schedule(); }
  update() { this.schedule(); }
  schedule() {
    const pending = this.view.state.field(typedWord).pending;
    if (!pending) return;
    queueMicrotask(() => {
      if (this.destroyed || this.view.compositionStarted || !this.view.hasFocus) return;
      const state = this.view.state;
      if (state.field(typedWord).pending !== pending) return;
      try {
        const transaction = autocorrectTransaction(state);
        if (transaction) this.view.dispatch(transaction);
      } catch (error) { reportError(error); }
    });
  }
  destroy() { this.destroyed = true; }
});
export const autocorrect = [autocorrectCompartment.of(configuration.of({ enabled: true, mode: "plain" })), typedWord, correctTyping];
