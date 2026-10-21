import { expect, test, vi } from "vitest";
import { makeDocument, currentDocument, useDocuments } from "../src/state/documents";
import { createEditorState, wrapCompartment } from "../src/editor/state";
import { statusData } from "../src/workspace/statusData";
import { syncMenus } from "../src/state/menuSync";
import { setupCommands } from "../src/commands/setup";
import * as ipc from "../src/platform/ipc";
test("1/5 MiB state editing/status stay bounded and long lines do not enable wrapping", () => {
  const metrics = [];
  for (const size of [1, 5]) for (const singleLine of [false, true]) {
    const bytes = size * 1024 * 1024;
    const text = singleLine ? "x".repeat(bytes) : "plain text line\n".repeat(Math.ceil(bytes / 16)).slice(0, bytes);
    const started = performance.now(); const document = makeDocument(text);
    const created = performance.now();
    for (let index = 0; index < 20; index++) {
      const end = document.state.doc.length;
      document.state = document.state.update({ changes: { from: end, insert: "x" }, selection: { anchor: end + 1 }, userEvent: "input.type" }).state;
      statusData(document, 14);
    }
    const edited = performance.now();
    metrics.push({ sizeMiB: size, singleLine, createMs: +(created - started).toFixed(2), editAndStatusAverageMs: +((edited - created) / 20).toFixed(2) });
    expect(edited - created).toBeLessThan(5000);
    if (singleLine) expect(wrapCompartment.get(createEditorState(text, true))).toEqual([]);
  }
  console.info("Local state-only metrics", JSON.stringify(metrics));
});
test("menu synchronization sends changed states only", async () => {
  setupCommands(); useDocuments.getState().reset();
  const send = vi.spyOn(ipc, "setMenuState").mockResolvedValue();
  const stop = syncMenus(error => { throw error; });
  try {
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    useDocuments.getState().updateState(currentDocument().state.update({ selection: { anchor: 0 } }).state);
    await Promise.resolve(); await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, insert: "edit" } }).state);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(send.mock.calls[1][0].length).toBeLessThan(send.mock.calls[0][0].length);
    expect(send.mock.calls[1][0].some(item => item.id.startsWith("encoding."))).toBe(false);
  } finally { stop(); vi.restoreAllMocks(); }
});
test("a large paste disables wrapping without changing content", () => {
  const original = createEditorState("short", true);
  const inserted = "x".repeat(25000);
  const next = original.update({ changes: { from: 5, insert: inserted } }).state;
  expect(wrapCompartment.get(next)).toEqual([]); expect(next.doc.toString()).toBe(`short${inserted}`);
});