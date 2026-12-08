import { create } from "zustand";
import { EditorState, type Text } from "@codemirror/state";
import { createEditorState } from "../editor/state";
import { useSettings } from "./settings";
import { reconfigureAutocorrect } from "../editor/autocorrect";
import { reconfigureSyntax } from "../editor/syntax";

export type Document = {
  id: string; name: string; path: string | null; state: EditorState;
  savedDoc: Text; isDirty: boolean; encoding: string; bom: boolean;
  eol: "LF" | "CRLF" | "CR"; hadErrors: boolean; scroll: { top: number; left: number };
  metadataDirty?: boolean;
  savedFormat?: { encoding: string; bom: boolean; eol: "LF" | "CRLF" | "CR" };
  missing?: boolean;
  pending?: boolean;
  recovery?: { hasDraft: boolean; anchor: number; head: number; top: number; left: number; isDirty: boolean };
};
let untitled = 0;
export function makeDocument(text = ""): Document {
  const settings = useSettings.getState();
  const state = reconfigureSyntax(reconfigureAutocorrect(createEditorState(text, settings.wordWrap), null, settings.settingsLoaded && settings.englishAutocorrect),
    null, settings.settingsLoaded && settings.syntaxHighlighting);
  return { id: crypto.randomUUID(), name: `Untitled-${++untitled}`, path: null,
    state, savedDoc: state.doc, isDirty: false, encoding: "utf-8", bom: false,
    eol: "LF", hadErrors: false, scroll: { top: 0, left: 0 } };
}
type Documents = {
  documents: Document[];
  activeId: string | null;
  document: Document | null;
  updateState: (state: EditorState, id?: string) => void;
  reset: () => void;
  replace: (document: Document) => void;
  saved: (id: string, path: string, savedDoc: Text) => void;
  add: (document?: Document) => void;
  activate: (id: string) => void;
  remove: (id: string) => void;
  reorder: (id: string, before: string | null) => void;
  setScroll: (id: string, top: number, left: number) => void;
  patch: (id: string, patch: Partial<Omit<Document, "id">>) => void;
  openMany: (documents: Document[], replace?: boolean) => void;
};
const initial = makeDocument();
function active(documents: Document[], activeId: string | null) {
  documents = documents.map(document => {
    const settings = useSettings.getState();
    const state = reconfigureSyntax(
      reconfigureAutocorrect(document.state, document.path, settings.settingsLoaded && settings.englishAutocorrect && !document.pending),
      document.path, settings.settingsLoaded && settings.syntaxHighlighting && !document.pending);
    return state === document.state ? document : { ...document, state };
  });
  const document = documents.find(item => item.id === activeId) ?? documents[0] ?? null;
  return { documents, activeId: document?.id ?? null, document };
}
export const useDocuments = create<Documents>(set => ({
  ...active([initial], initial.id),
  openMany: (incoming, replace = false) => set(store => {
    const documents = replace ? [] : [...store.documents];
    for (const document of incoming) if (!document.path || !documents.some(item => item.path === document.path)) documents.push(document);
    return active(documents, replace ? incoming[0]?.id ?? null : store.activeId ?? incoming[0]?.id ?? null);
  }),
  patch: (id, patch) => set(store => active(store.documents.map(document => document.id === id ? { ...document, ...patch, id: document.id } : document), store.activeId)),
  updateState: (state, id) => set(store => {
    const target = id === undefined ? store.document : store.documents.find(document => document.id === id);
    if (!target) return store;
    const updated = { ...target, state, isDirty: !!target.metadataDirty || !state.doc.eq(target.savedDoc) };
    return active(store.documents.map(document => document.id === updated.id ? updated : document), store.activeId);
  }),
  reset: () => set(() => { const document = makeDocument(); return active([document], document.id); }),
  replace: document => set(store => active(store.documents.map(item => item.id === store.activeId ? document : item), document.id)),
  saved: (id, path, savedDoc) => set(store => active(store.documents.map(document => document.id !== id ? document : {
    ...document, path, name: path.split(/[\\/]/).pop()!, savedDoc, hadErrors: false, metadataDirty: false, savedFormat: { encoding: document.encoding, bom: document.bom, eol: document.eol },
    isDirty: !document.state.doc.eq(savedDoc),
  }), store.activeId)),
  add: (document = makeDocument()) => set(store => {
    const existing = document.path && store.documents.find(item => item.path === document.path);
    return existing ? active(store.documents, existing.id) : active([...store.documents, document], document.id);
  }),
  activate: id => set(store => store.documents.some(document => document.id === id) ? active(store.documents, id) : store),
  remove: id => set(store => {
    const index = store.documents.findIndex(document => document.id === id);
    if (index < 0) return store;
    const documents = store.documents.filter(document => document.id !== id);
    return active(documents, store.activeId === id ? documents[Math.min(index, documents.length - 1)]?.id ?? null : store.activeId);
  }),
  reorder: (id, before) => set(store => {
    const document = store.documents.find(item => item.id === id);
    if (!document || id === before || (before !== null && !store.documents.some(item => item.id === before))) return store;
    const documents = store.documents.filter(item => item.id !== id);
    documents.splice(before === null ? documents.length : documents.findIndex(item => item.id === before), 0, document);
    return active(documents, store.activeId);
  }),
  setScroll: (id, top, left) => set(store => active(store.documents.map(document => document.id !== id ? document : {
    ...document, scroll: { top, left },
  }), store.activeId)),
}));
export function refreshDocumentLanguages() {
  useDocuments.setState(store => active(store.documents, store.activeId));
}
useSettings.subscribe((settings, previous) => {
  if (settings.englishAutocorrect !== previous.englishAutocorrect || settings.syntaxHighlighting !== previous.syntaxHighlighting || settings.settingsLoaded !== previous.settingsLoaded) {
    refreshDocumentLanguages();
  }
});
export function currentDocument() {
  const document = useDocuments.getState().document;
  if (!document) throw new Error("No document is open.");
  return document;
}