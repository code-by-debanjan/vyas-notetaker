import { beforeEach, expect, test, vi } from "vitest";
import { currentDocument, useDocuments } from "../src/state/documents";
import { ensureHydrated, recoveryPacket } from "../src/platform/recovery";
import * as ipc from "../src/platform/ipc";
import { useSettings } from "../src/state/settings";
function packet() {
  const bytes = recoveryPacket(); const size = new DataView(bytes.buffer).getUint32(0, true);
  return { metadata: JSON.parse(new TextDecoder().decode(bytes.slice(4, 4 + size))), draft: new TextDecoder().decode(bytes.slice(4 + size)) };
}
beforeEach(() => { vi.restoreAllMocks(); useDocuments.getState().reset(); useSettings.setState({ draftCaching: true }); });
test("recovery keeps content out of JSON and disabling caching removes payload", () => {
  useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "secret draft" } }).state);
  expect(packet().draft).toBe("secret draft"); expect(JSON.stringify(packet().metadata)).not.toContain("secret draft");
  useSettings.setState({ draftCaching: false }); expect(packet().draft).toBe(""); expect(packet().metadata.tabs[0].hasDraft).toBe(false);
});
test("pending inactive drafts are retained without serializing placeholder content", () => {
  useDocuments.getState().patch(currentDocument().id, { pending: true, isDirty: true, recovery: { hasDraft: true, anchor: 4, head: 4, top: 80, left: 0, isDirty: true } });
  const result = packet(); expect(result.draft).toBe(""); expect(result.metadata.tabs[0].hasDraft).toBe(true); expect(result.metadata.tabs[0].draftLength).toBeUndefined();
});
test("lazy hydration restores draft, cursor and dirty state before editing", async () => {
  const id = currentDocument().id;
  useDocuments.getState().patch(id, { pending: true, isDirty: true, recovery: { hasDraft: true, anchor: 2, head: 5, top: 0, left: 0, isDirty: true } });
  vi.spyOn(ipc, "readDraft").mockResolvedValue("recovered text");
  await ensureHydrated(id);
  expect(currentDocument().state.doc.toString()).toBe("recovered text"); expect(currentDocument().state.selection.main.head).toBe(5);
  expect(currentDocument().isDirty).toBe(true); expect(currentDocument().pending).toBe(false);
});
test("discarding an encoding conversion restores the saved format in recovery metadata", () => {
  const id = currentDocument().id;
  useDocuments.getState().patch(id, { encoding: "utf-16le", bom: true, isDirty: true, metadataDirty: true, savedFormat: { encoding: "utf-8", bom: false, eol: "LF" } });
  const bytes = recoveryPacket(new Set([id])); const size = new DataView(bytes.buffer).getUint32(0, true);
  const metadata = JSON.parse(new TextDecoder().decode(bytes.slice(4, 4 + size)));
  expect(metadata.tabs[0].encoding).toBe("utf-8"); expect(metadata.tabs[0].hasDraft).toBe(false);
});