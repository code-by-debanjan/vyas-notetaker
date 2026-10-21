import { EditorSelection, EditorState, StateEffect, StateField } from "@codemirror/state";
export const toggleSelectionAnchor = StateEffect.define<void>();
export const clearSelectionAnchor = StateEffect.define<void>();
export const selectionAnchor = StateField.define<number | null>({
  create: () => null,
  update(anchor, transaction) {
    if (transaction.effects.some(effect => effect.is(clearSelectionAnchor))) return null;
    if (transaction.effects.some(effect => effect.is(toggleSelectionAnchor))) return anchor === null ? transaction.newSelection.main.head : null;
    return anchor === null ? null : transaction.changes.mapPos(anchor);
  },
});
export const extendFromAnchor = EditorState.transactionFilter.of(transaction => {
  const anchor = transaction.startState.field(selectionAnchor);
  if (anchor === null || !transaction.selection || transaction.effects.some(effect => effect.is(toggleSelectionAnchor) || effect.is(clearSelectionAnchor))) return transaction;
  return [transaction, { selection: EditorSelection.single(transaction.changes.mapPos(anchor), transaction.newSelection.main.head) }];
});