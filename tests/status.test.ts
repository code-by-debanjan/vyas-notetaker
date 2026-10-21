import { expect, test, vi } from "vitest";
import { makeDocument } from "../src/state/documents";
import { statusData } from "../src/workspace/statusData";
import { announceSaved, useUI } from "../src/state/ui";
test("status derives cursor, encoding/BOM, EOL and zoom from one document/settings value", () => {
  const document = makeDocument("first\nsecond");
  document.state = document.state.update({ selection: { anchor: 8 } }).state;
  document.encoding = "utf-16le"; document.bom = true; document.eol = "CRLF";
  expect(statusData(document, 28)).toEqual({ position: "Ln 2, Col 3", encoding: "UTF-16LE BOM", eol: "CRLF", type: "Plain text", zoom: "200%" });
});
test("Saved announcement clears independently of cursor updates", async () => {
  vi.useFakeTimers(); announceSaved(); expect(useUI.getState().notice).toBe("Saved");
  await vi.advanceTimersByTimeAsync(1501); expect(useUI.getState().notice).toBe(""); vi.useRealTimers();
});