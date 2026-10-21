import { expect, test } from "vitest";
import { decodePacket, encodePacket } from "../src/platform/ipc";
import { useDocuments } from "../src/state/documents";

test("binary IPC preserves hostile text and metadata without rendering HTML", () => {
  const metadata = { path: "C:\\notes.txt", encoding: "utf-16le", bom: true, eol: "CRLF" as const, hadErrors: false };
  const text = '<img onerror="throw 1">\nবাংলা 😀';
  const packet = encodePacket(metadata, text);
  expect(decodePacket(packet.buffer as ArrayBuffer)).toEqual({ metadata, text });
  expect(() => decodePacket(new ArrayBuffer(2))).toThrow();
});
test("edits made while save is in flight stay dirty", () => {
  useDocuments.getState().reset();
  const document = useDocuments.getState().document;
  const first = document.state.update({ changes: { from: 0, insert: "saved" } }).state;
  useDocuments.getState().updateState(first);
  useDocuments.getState().updateState(first.update({ changes: { from: 5, insert: " plus newer edits" } }).state);
  useDocuments.getState().saved(document.id, "C:\\notes.txt", first.doc);
  expect(useDocuments.getState().document.isDirty).toBe(true);
  expect(useDocuments.getState().document.state.doc.toString()).toBe("saved plus newer edits");
});