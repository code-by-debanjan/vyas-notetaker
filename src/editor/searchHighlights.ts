import { StateEffect } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type ViewUpdate, type EditorView } from "@codemirror/view";
import { useSearch } from "../state/search";
export const refreshHighlights = StateEffect.define<void>();
function decorations(length: number) {
  const { matches, active } = useSearch.getState();
  return Decoration.set(matches.flatMap((match, index) => match.to > match.from && match.to <= length
    ? [Decoration.mark({ class: index === active ? "search-match current" : "search-match" }).range(match.from, match.to)] : []), true);
}
export const searchHighlights = ViewPlugin.fromClass(class {
  decorations: DecorationSet = Decoration.none;
  constructor(view: EditorView) { this.decorations = decorations(view.state.doc.length); }
  update(update: ViewUpdate) {
    if (!update.docChanged && !update.transactions.some(transaction => transaction.effects.some(effect => effect.is(refreshHighlights)))) return;
    this.decorations = decorations(update.state.doc.length);
  }
}, { decorations: plugin => plugin.decorations });