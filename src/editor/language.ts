import { markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree, HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { Compartment, type EditorState, type Extension, type Range, type Text } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import type { Tree } from "@lezer/common";

const markdownTrees = new WeakMap<Text, Tree>();
export function markdownTree(state: EditorState, upto: number, timeout = 50) {
  if (markdownLanguage.isActiveAt(state, 0)) return ensureSyntaxTree(state, upto, timeout);
  let tree = markdownTrees.get(state.doc);
  if (!tree) { tree = markdownLanguage.parser.parse(state.doc.toString()); markdownTrees.set(state.doc, tree); }
  return tree;
}
function hiddenBoldMarkers(view: EditorView): [DecorationSet, DecorationSet] {
  const ranges: Range<Decoration>[] = [];
  const markers: Range<Decoration>[] = [];
  const text = view.state.doc.toString();
  if (!text.includes("**") && !text.includes("__")) return [Decoration.none, Decoration.none];
  const tree = markdownTree(view.state, view.visibleRanges[view.visibleRanges.length - 1]?.to ?? 0);
  if (!tree) return [Decoration.none, Decoration.none];
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({ from, to, enter(node) {
      if (node.name !== "StrongEmphasis" || view.state.doc.lineAt(node.from).number !== view.state.doc.lineAt(node.to).number) return;
      const first = node.node.firstChild, last = node.node.lastChild;
      ranges.push(Decoration.mark({ class: "editor-strong" }).range(node.from, node.to));
      if (first?.name !== "EmphasisMark" || last?.name !== "EmphasisMark"
        || view.state.sliceDoc(first.from, first.to) !== "**" || view.state.sliceDoc(last.from, last.to) !== "**") return;
      markers.push(Decoration.replace({}).range(first.from, first.to), Decoration.replace({}).range(last.from, last.to));
    } });
  }
  return [Decoration.set([...ranges, ...markers], true), Decoration.set(markers, true)];
}
const boldPresentation = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  atomicRanges: DecorationSet;
  constructor(view: EditorView) { [this.decorations, this.atomicRanges] = hiddenBoldMarkers(view); }
  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged || syntaxTree(update.state) !== syntaxTree(update.startState)) {
      [this.decorations, this.atomicRanges] = hiddenBoldMarkers(update.view);
    }
  }
}, {
  decorations: plugin => plugin.decorations,
  provide: plugin => EditorView.atomicRanges.of(view => view.plugin(plugin)?.atomicRanges ?? Decoration.none),
});

export const formattingCompartment = new Compartment();
export const documentLanguage: Extension = [
  markdownLanguage,
  syntaxHighlighting(HighlightStyle.define([{ tag: tags.strong, fontWeight: "700" }])),
  boldPresentation,
];

export function isMarkdownPath(path: string | null) {
  return !!path && /\.(md|markdown)$/i.test(path);
}
