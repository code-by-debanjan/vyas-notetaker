import { Compartment, EditorState } from "@codemirror/state";
import { drawSelection, EditorView, highlightSpecialChars, keymap } from "@codemirror/view";
import { defaultKeymap, history } from "@codemirror/commands";
import { commands, shortcuts, type CommandId } from "../commands/registry";
import { isMac } from "../platform/ipc";
import { reportError } from "../state/ui";
import { extendFromAnchor, selectionAnchor } from "./beginEndSelect";
import { searchHighlights } from "./searchHighlights";
import { columnExtensions } from "./columnSelect";
import { tabEditing } from "./tabEditing";

export const wrapCompartment = new Compartment();
export function editorKey(shortcut: string) {
  return shortcut.replace(/\+/g, "-").replace("Cmd-", "Meta-")
    .replace(/\bDel$/, "Delete").replace(/\bIns$/, "Insert")
    .replace(/-([A-Z])$/, (_, letter: string) => `-${letter.toLowerCase()}`);
}
export function createEditorState(text = "", wrap = false) {
  const bindings = Object.entries(shortcuts).flatMap(([id, definition]) => {
    if (!("editorLocal" in definition) || !definition.editorLocal) return [];
    const shortcut = isMac ? definition.mac : definition.win;
    if (!shortcut) return [];
    return [...new Set([shortcut, ...definition.secondary])].map(key => ({ key: editorKey(key), run: () => {
      if (!commands.enabled(id as CommandId)) return id !== "edit.delete";
      void commands.run(id).catch(reportError);
      return true;
    } }));
  });
  return EditorState.create({ doc: text, extensions: [
    history(), drawSelection(), searchHighlights, selectionAnchor, extendFromAnchor, columnExtensions, EditorState.tabSize.of(4), EditorState.allowMultipleSelections.of(true),
    highlightSpecialChars({ specialChars: /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g }),
    tabEditing, keymap.of([...bindings, ...defaultKeymap]),
    wrapCompartment.of(wrap && !hasLongLine(text) ? EditorView.lineWrapping : []),
    EditorState.transactionExtender.of(transaction => {
      if (!transaction.docChanged || wrapCompartment.get(transaction.startState) !== EditorView.lineWrapping) return null;
      let limited = false;
      transaction.changes.iterChangedRanges((_from, _to, start, end) => {
        for (let position = start; position <= end;) {
          const line = transaction.newDoc.lineAt(position);
          if (line.to - line.from > 20_000) { limited = true; break; }
          if (line.to === transaction.newDoc.length) break; position = line.to + 1;
        }
      });
      return limited ? { effects: wrapCompartment.reconfigure([]) } : null;
    }),
    EditorView.theme({
      "&": { height: "100%", color: "var(--text)", backgroundColor: "var(--bg)", fontSize: "var(--editor-size, 14px)" },
      ".cm-content": { fontFamily: "var(--editor-font)", padding: "12px", caretColor: "var(--text)", lineHeight: "1.5" },
      ".cm-scroller": { overflow: "auto", fontFamily: "var(--editor-font)" },
      ".cm-cursor": { borderLeftWidth: "2px", borderLeftColor: "var(--text)" },
      "&.cm-focused": { outline: "none" },
      "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": { backgroundColor: "var(--selection)" },
    }),
    EditorView.contentAttributes.of({ "aria-label": "Document editor", spellcheck: "false" }),
  ] });
}
export function hasLongLine(text: string) {
  let length = 0;
  for (const character of text) {
    length = character === "\n" ? 0 : length + 1;
    if (length > 20_000) return true;
  }
  return false;
}