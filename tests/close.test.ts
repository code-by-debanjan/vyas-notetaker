import { beforeEach, expect, test } from "vitest";
import { approveClose } from "../src/commands/handlers/close";
import { currentDocument, useDocuments } from "../src/state/documents";

function edit(text: string) {
  useDocuments.getState().updateState(currentDocument().state.update({ changes: { from: 0, to: currentDocument().state.doc.length, insert: text } }).state);
}
beforeEach(() => { useDocuments.getState().reset(); edit("unsaved"); });
test("Cancel and cancelled Save As preserve dirty work", async () => {
  const id = currentDocument().id;
  expect(await approveClose([id], async () => "cancel")).toBe(false);
  expect(await approveClose([id], async () => "save", async () => false)).toBe(false);
  expect(currentDocument().isDirty).toBe(true);
  expect(currentDocument().state.doc.toString()).toBe("unsaved");
});
test("Don't Save grants permission only for the confirmed snapshot", async () => {
  let prompts = 0;
  const approved = await approveClose([currentDocument().id], async () => {
    if (++prompts === 1) edit("newer edit");
    return prompts === 1 ? "discard" : "cancel";
  });
  expect(approved).toBe(false); expect(prompts).toBe(2);
});
test("save failures abort close and preserve the document", async () => {
  await expect(approveClose([currentDocument().id], async () => "save", async () => { throw new Error("disk full"); })).rejects.toThrow("disk full");
  expect(currentDocument().isDirty).toBe(true);
});
test("all dirty documents must be approved before quitting", async () => {
  const first = currentDocument().id;
  useDocuments.getState().add(); edit("another unsaved tab");
  const second = currentDocument().id;
  let prompts = 0;
  expect(await approveClose([first, second], async () => ++prompts === 1 ? "discard" : "cancel")).toBe(false);
  expect(useDocuments.getState().documents).toHaveLength(2);
});
test("successful Save permits close but newer edits are prompted again", async () => {
  let prompts = 0;
  const approved = await approveClose([currentDocument().id], async () => ++prompts === 1 ? "save" : "cancel", async () => {
    const document = currentDocument();
    edit("typed during save");
    useDocuments.getState().saved(document.id, "C:\\notes.txt", document.state.doc);
    return true;
  });
  expect(approved).toBe(false); expect(prompts).toBe(2);
  expect(currentDocument().state.doc.toString()).toBe("typed during save");
});
test("discard and successful save each permit a clean close", async () => {
  expect(await approveClose([currentDocument().id], async () => "discard")).toBe(true);
  expect(await approveClose([currentDocument().id], async () => "save", async () => {
    const document = currentDocument();
    useDocuments.getState().saved(document.id, "C:\\notes.txt", document.state.doc);
    return true;
  })).toBe(true);
});