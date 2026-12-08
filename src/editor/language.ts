import { markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { Compartment, type Extension, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { tags } from "@lezer/highlight";

function hiddenBoldMarkers(view: EditorView) {
  const ranges: Range<Decoration>[] = [];
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({ from, to, enter(node) {
      if (node.name !== "StrongEmphasis" || view.state.doc.lineAt(node.from).number !== view.state.doc.lineAt(node.to).number) return;
      const first = node.node.firstChild, last = node.node.lastChild;
      if (first?.name !== "EmphasisMark" || last?.name !== "EmphasisMark"
        || view.state.sliceDoc(first.from, first.to) !== "**" || view.state.sliceDoc(last.from, last.to) !== "**") return;
      ranges.push(Decoration.replace({}).range(first.from, first.to), Decoration.replace({}).range(last.from, last.to));
    } });
  }
  return Decoration.set(ranges, true);
}
const boldPresentation = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) { this.decorations = hiddenBoldMarkers(view); }
  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged || syntaxTree(update.state) !== syntaxTree(update.startState)) {
      this.decorations = hiddenBoldMarkers(update.view);
    }
  }
}, {
  decorations: plugin => plugin.decorations,
  provide: plugin => EditorView.atomicRanges.of(view => view.plugin(plugin)?.decorations ?? Decoration.none),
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
