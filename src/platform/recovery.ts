import { EditorSelection } from "@codemirror/state";
import { createEditorState } from "../editor/state";
import { makeDocument, useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { reportError, useUI } from "../state/ui";
import { loadWorkspace, native, persistWorkspace, readDraft, readFile, type WorkspaceSnapshot } from "./ipc";

let installed = false;
let writes = Promise.resolve();
const hydration = new Map<string, Promise<void>>();
export function recoveryPacket(discarded = new Set<string>()) {
  const encoder = new TextEncoder(); const drafts: Uint8Array[] = [];
  const store = useDocuments.getState(); const caching = useSettings.getState().draftCaching;
  const snapshot: WorkspaceSnapshot = { version: 1, activeId: store.activeId, draftCaching: caching, tabs: store.documents.map(document => {
    const discard = discarded.has(document.id);
    const hasDraft = !discard && caching && document.isDirty;
    const content = hasDraft && !document.pending ? encoder.encode(document.state.doc.toString()) : null;
    if (content) drafts.push(content);
    const selection = document.state.selection.main;
    const format = discard ? document.savedFormat ?? document : document;
    return { id: document.id, path: document.path, name: document.name, encoding: format.encoding, bom: format.bom, eol: format.eol, savedFormat: document.savedFormat,
      isDirty: !discard && document.isDirty, hasDraft: document.pending ? hasDraft && !!document.recovery?.hasDraft : hasDraft,
      ...(content ? { draftLength: content.length } : {}),
      anchor: document.pending ? document.recovery?.anchor ?? 0 : selection.anchor, head: document.pending ? document.recovery?.head ?? 0 : selection.head,
      top: document.scroll.top, left: document.scroll.left, missing: document.missing,
    };
  }) };
  const header = encoder.encode(JSON.stringify(snapshot));
  const packet = new Uint8Array(4 + header.length + drafts.reduce((size, draft) => size + draft.length, 0));
  new DataView(packet.buffer).setUint32(0, header.length, true); packet.set(header, 4);
  let offset = header.length + 4; for (const draft of drafts) { packet.set(draft, offset); offset += draft.length; }
  return packet;
}
export function recoveryReady() { return installed && native; }
export async function flushRecovery(discarded = new Set<string>()) {
  if (!installed || !native) return;
  const packet = recoveryPacket(discarded);
  writes = writes.catch(() => {}).then(() => persistWorkspace(packet));
  await writes;
}
export async function ensureHydrated(id: string): Promise<void> {
  if (hydration.has(id)) return hydration.get(id)!;
  const document = useDocuments.getState().documents.find(document => document.id === id);
  if (!document?.pending) return;
  const pending = (async () => {
    let disk = ""; let hadErrors = false;
    if (document.path && !document.missing) {
      const result = await readFile(document.path); disk = result.text; hadErrors = result.metadata.hadErrors;
    }
    const text = document.recovery?.hasDraft ? await readDraft(id) : disk;
    let state = createEditorState(text, useSettings.getState().wordWrap);
    state = state.update({ selection: EditorSelection.single(Math.min(text.length, document.recovery?.anchor ?? 0), Math.min(text.length, document.recovery?.head ?? 0)) }).state;
    const saved = createEditorState(disk).doc;
    useDocuments.getState().patch(id, { state, savedDoc: saved, hadErrors, pending: false,
      isDirty: document.recovery?.hasDraft ? true : !!document.recovery?.isDirty,
      metadataDirty: !!document.savedFormat && (document.savedFormat.encoding !== document.encoding || document.savedFormat.bom !== document.bom || document.savedFormat.eol !== document.eol),
    });
  })();
  hydration.set(id, pending);
  try { await pending; } finally { hydration.delete(id); }
}
export function installRecovery() {
  if (!native) return () => {};
  let disposed = false; let timer: ReturnType<typeof setTimeout> | undefined;
  let unsubscribe = () => {}; let settings = () => {};
  const original = useDocuments.getState();
  useUI.setState({ busy: true, restoring: true });
  void loadWorkspace().then(async workspace => {
    if (disposed) return;
    const current = useDocuments.getState();
    const untouched = current.documents.length === original.documents.length && current.documents.every((document, index) => document.id === original.documents[index].id && document.state.doc.eq(original.documents[index].state.doc));
    if (workspace && untouched) {
      useDocuments.getState().openMany(workspace.tabs.map(tab => ({ ...makeDocument(), ...tab, pending: true,
        scroll: { top: tab.top, left: tab.left }, recovery: tab })), true);
      if (workspace.activeId) useDocuments.getState().activate(workspace.activeId);
      const active = useDocuments.getState().activeId; if (active) await ensureHydrated(active);
    }
    if (disposed) return;
    installed = true;
    const schedule = (immediate = false) => {
      clearTimeout(timer); timer = setTimeout(() => { void flushRecovery().catch(reportError); }, immediate ? 0 : 1000);
    };
    unsubscribe = useDocuments.subscribe((state, previous) => {
      if (state.activeId !== previous.activeId && state.activeId) {
        const acquired = !useUI.getState().busy; if (acquired) useUI.setState({ busy: true });
        void ensureHydrated(state.activeId).catch(reportError).finally(() => { if (acquired) useUI.setState({ busy: false }); });
      }
      schedule(state.documents.length < previous.documents.length || previous.documents.some(document => document.isDirty && !state.documents.find(item => item.id === document.id)?.isDirty));
    });
    settings = useSettings.subscribe(() => schedule(true));
  }).catch(reportError).finally(() => { if (!disposed) useUI.setState({ busy: false, restoring: false }); });
  return () => { disposed = true; installed = false; clearTimeout(timer); unsubscribe(); settings(); };
}