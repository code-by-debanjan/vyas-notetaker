import { create } from "zustand";
import { EditorState, type Text } from "@codemirror/state";
import { createEditorState } from "../editor/state";

export type Document = {
  id: string; name: string; path: string | null; state: EditorState;
  savedDoc: Text; isDirty: boolean; encoding: string; bom: boolean;
  eol: "LF" | "CRLF" | "CR"; hadErrors: boolean; scroll: { top: number; left: number };
};
let untitled = 0;
export function makeDocument(text = ""): Document {
  const state = createEditorState(text);
  return { id: crypto.randomUUID(), name: `Untitled-${++untitled}`, path: null,
    state, savedDoc: state.doc, isDirty: false, encoding: "utf-8", bom: false,
    eol: "LF", hadErrors: false, scroll: { top: 0, left: 0 } };
}
type Documents = {
  document: Document;
  updateState: (state: EditorState) => void;
  reset: () => void;
  markSaved: () => void;
  replace: (document: Document) => void;
  saved: (id: string, path: string, savedDoc: Text) => void;
};
export const useDocuments = create<Documents>(set => ({
  document: makeDocument(),
  updateState: state => set(store => ({ document: { ...store.document, state,
    isDirty: !state.doc.eq(store.document.savedDoc) } })),
  reset: () => set({ document: makeDocument() }),
  markSaved: () => set(store => ({ document: { ...store.document, savedDoc: store.document.state.doc, isDirty: false } })),
  replace: document => set({ document }),
  saved: (id, path, savedDoc) => set(store => store.document.id !== id ? store : ({ document: {
    ...store.document, path, name: path.split(/[\\/]/).pop()!, savedDoc, hadErrors: false,
    isDirty: !store.document.state.doc.eq(savedDoc),
  } })),
}));