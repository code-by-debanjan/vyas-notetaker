import { beforeEach, expect, test } from "vitest";
import { redo, undo, undoDepth } from "@codemirror/commands";
import { EditorSelection, EditorState, StateEffect, type Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { createEditorState } from "../src/editor/state";
import { continueList, listTransaction, type ListKind, type ListStyle } from "../src/editor/lists";
import { toggleColumnSelection } from "../src/editor/columnSelect";
import { commands } from "../src/commands/registry";
import { setupCommands } from "../src/commands/setup";
import { makeDocument, useDocuments } from "../src/state/documents";
import { deriveMenuState } from "../src/state/menuSync";
import { useUI } from "../src/state/ui";
import { useCompare } from "../src/state/compare";
import { useListStyles } from "../src/state/listStyles";

function selected(text: string, anchor = 0, head = text.length) {
  return createEditorState(text).update({ selection: EditorSelection.single(anchor, head) }).state;
}
function target(initial: EditorState) {
  let state = initial;
  return { get state() { return state; }, compositionStarted: false,
    dispatch(transaction: Transaction) { state = transaction.state; } };
}
beforeEach(() => {
  useDocuments.getState().reset();
  useUI.setState({ busy: false, restoring: false });
  useCompare.setState({ active: false });
  useListStyles.setState({ bullet: "dash", numbered: "numbers" });
  setupCommands();
});

test.each(["bullet", "numbered"] as const)("%s applies and removes selected lines without changing indentation, blanks or selection direction", kind => {
  const text = "\talpha\n\n  beta\nlast";
  for (const backward of [false, true]) {
    const end = createEditorState(text).doc.line(4).from;
    const state = selected(text, backward ? end : 1, backward ? 1 : end);
    const view = target(state);
    view.dispatch(listTransaction(view.state, kind)!);
    expect(view.state.doc.toString()).toBe(kind === "bullet" ? "\t- alpha\n\n  - beta\nlast" : "\t1. alpha\n\n  2. beta\nlast");
    expect(view.state.selection.main.anchor > view.state.selection.main.head).toBe(backward);
    expect(view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.from + 5)).toBe("alpha");
    expect(view.state.selection.main.to).toBe(view.state.doc.line(4).from);
    expect(undoDepth(view.state)).toBe(1);
    view.dispatch(listTransaction(view.state, kind)!);
    expect(view.state.doc.toString()).toBe(text);
    expect(view.state.selection.eq(state.selection)).toBe(true);
    undo(view);
    expect(view.state.doc.toString()).not.toBe(text);
    undo(view);
    expect(view.state.doc.toString()).toBe(text);
    redo(view);
    expect(view.state.doc.toString()).not.toBe(text);
  }
});

test.each(["bullet", "numbered"] as const)("%s uses the current line and inserts an initial marker after whitespace on an empty line", kind => {
  const initial = selected("before\n  item\nafter", 11, 11);
  expect(listTransaction(initial, kind)?.newDoc.toString()).toBe(kind === "bullet" ? "before\n  - item\nafter" : "before\n  1. item\nafter");
  const empty = selected(" \t", 0, 0);
  const transaction = listTransaction(empty, kind)!;
  expect(transaction.newDoc.toString()).toBe(kind === "bullet" ? " \t- " : " \t1. ");
  expect(transaction.newSelection.main.head).toBe(transaction.newDoc.length);
  expect(listTransaction(selected(" \t\n\n"), kind)).toBeNull();
});

test.each([
  ["- one\nplain", "bullet"], ["1. one\nplain", "numbered"],
  ["- one\n1. two", "bullet"], ["- one\n1. two", "numbered"],
  ["+ item", "bullet"], ["* item", "bullet"], ["1) item", "numbered"],
  ["1. item", "bullet"], ["- item", "numbered"], ["-", "bullet"],
] as const)("mixed or different markers are never rewritten: %s (%s)", (text, kind) => {
  const state = selected(text);
  expect(listTransaction(state, kind)).toBeNull();
  expect(state.doc.toString()).toBe(text);
  expect(undoDepth(state)).toBe(0);
});

test.each([
  ["  - item", "  - item\n  - "], ["\t+ item", "\t+ item\n\t+ "], ["* item", "* item\n* "],
  ["3. item", "3. item\n4. "], ["9007199254740992. item", "9007199254740992. item\n9007199254740993. "],
  ["  - ", "  "], ["\t12.   ", "\t"],
] as const)("Enter continues or exits a literal list: %s", (text, expected) => {
  const state = selected(text, text.length, text.length);
  const view = target(state);
  expect(continueList(view)).toBe(true);
  expect(view.state.doc.toString()).toBe(expected);
  expect(view.state.selection.main.head).toBe(expected.length);
  expect(undoDepth(view.state)).toBe(1);
  undo(view);
  expect(view.state.doc.toString()).toBe(text);
  expect(view.state.selection.eq(state.selection)).toBe(true);
  redo(view);
  expect(view.state.doc.toString()).toBe(expected);
});

test("numbering skips blank lines when applied, removes arbitrary existing numbers, and never renumbers following items", () => {
  const state = selected("  3. item\n4. existing", 9, 9);
  const view = target(state);
  continueList(view);
  expect(view.state.doc.toString()).toBe("  3. item\n  4. \n4. existing");
  const existing = selected("9. alpha\n\n3. beta");
  expect(listTransaction(existing, "numbered")?.newDoc.toString()).toBe("alpha\n\nbeta");
});

test.each([
  "```\n- code\n```", "~~~text\n- code\n~~~", "````\n```\n- code\n````",
  "  ```\n  - code\n  ```", "- ```\n  - code\n  ```", "> ```\n> - code\n> ```",
  "```\n- code",
])("fenced code is protected for transforms and continuation (case %#)", text => {
  const position = text.indexOf("code") + 4;
  const state = selected(text, position, position);
  for (const kind of ["bullet", "numbered"] as const) expect(listTransaction(state, kind)).toBeNull();
  const view = target(state);
  expect(continueList(view)).toBe(false);
  expect(view.state).toBe(state);
});

test("a closing fence does not block later lines, and marker-like inline code is not treated as a fence", () => {
  const text = "```\ncode\n```\n- item";
  const view = target(selected(text, text.length, text.length));
  expect(continueList(view)).toBe(true);
  expect(view.state.doc.toString()).toBe(text + "\n- ");
  expect(listTransaction(selected("` ``` `"), "bullet")?.newDoc.toString()).toBe("- ` ``` `");
});

test.each(["```\n\n```", "```\n", "~~~\n\n~~~"])("blank fenced lines cannot receive initial list markers (case %#)", text => {
  const position = text.indexOf("\n") + 1;
  const state = selected(text, position, position);
  expect(listTransaction(state, "bullet")).toBeNull();
  expect(listTransaction(state, "numbered")).toBeNull();
});

test("unsupported views and selections stay untouched and Enter falls through during composition or away from line end", () => {
  const state = selected("- item", 6, 6);
  const multi = state.update({ selection: EditorSelection.create([EditorSelection.cursor(1), EditorSelection.cursor(6)]) }).state;
  const readonly = state.update({ effects: StateEffect.appendConfig.of(EditorState.readOnly.of(true)) }).state;
  const noneditable = state.update({ effects: StateEffect.appendConfig.of(EditorView.editable.of(false)) }).state;
  for (const unsupported of [multi, readonly, noneditable, toggleColumnSelection(state).state]) {
    for (const kind of ["bullet", "numbered"] as const) expect(listTransaction(unsupported, kind)).toBeNull();
    const view = target(unsupported);
    expect(continueList(view)).toBe(false);
    expect(view.state).toBe(unsupported);
  }
  for (const initial of [selected("- item", 3, 3), selected("- item"), selected("ordinary", 8, 8)]) {
    const view = target(initial);
    expect(continueList(view)).toBe(false);
    expect(view.state).toBe(initial);
  }
  const composing = target(state);
  composing.compositionStarted = true;
  expect(continueList(composing)).toBe(false);
  expect(composing.state).toBe(state);
});

test("shared commands work in untitled and saved notes and synchronize workspace guards and undo", async () => {
  for (const path of [null, "C:\\notes\\plain.txt", "C:\\notes\\note.md"]) {
    const document = { ...makeDocument("hello"), path };
    useDocuments.getState().openMany([document], true);
    for (const [id, marker] of [["format.bulletedList", "- "], ["format.numberedList", "1. "]] as const) {
      expect(commands.enabled(id)).toBe(true);
      expect(deriveMenuState().find(item => item.id === id)?.enabled).toBe(true);
      for (const patch of [{ busy: true }, { restoring: true }]) {
        useUI.setState(patch);
        expect(await commands.run(id)).toBe(false);
        useUI.setState({ busy: false, restoring: false });
      }
      useCompare.setState({ active: true });
      expect(await commands.run(id)).toBe(false);
      useCompare.setState({ active: false });
      useDocuments.getState().patch(document.id, { pending: true });
      expect(await commands.run(id)).toBe(false);
      useDocuments.getState().patch(document.id, { pending: false });
      await commands.run(id);
      expect(useDocuments.getState().document?.state.doc.toString()).toBe(marker + "hello");
      expect(useDocuments.getState().document?.isDirty).toBe(true);
      await commands.run("edit.undo");
      expect(useDocuments.getState().document?.isDirty).toBe(false);
      expect(useDocuments.getState().document?.state.doc.toString()).toBe("hello");
    }
  }
  useDocuments.getState().openMany([], true);
  expect(commands.enabled("format.bulletedList")).toBe(false);
  expect(commands.enabled("format.numberedList")).toBe(false);
});

test("literal list controls still work when rich formatting is disabled for a large note", () => {
  const text = "item\n".repeat(210_000);
  const state = selected(text, text.length, text.length);
  for (const kind of ["bullet", "numbered"] as const) {
    expect(listTransaction(state, kind)?.newDoc.toString()).toBe(text + (kind === "bullet" ? "- " : "1. "));
  }
});

test.each([
  ["bullet", "dash", "- ", "- "], ["bullet", "circle", "\u25cb ", "\u25cb "], ["bullet", "check", "\u2713 ", "\u2713 "],
  ["numbered", "numbers", "1. ", "2. "], ["numbered", "alphabet", "a. ", "b. "], ["numbered", "roman", "i. ", "ii. "],
] satisfies [ListKind, ListStyle, string, string][])("%s style %s applies, toggles, continues and exits with one-step undo", (kind, style, first, second) => {
  const original = "  alpha\n\n\tbeta";
  const initial = selected(original);
  const transaction = listTransaction(initial, kind, style)!;
  expect(transaction.newDoc.toString()).toBe(`  ${first}alpha\n\n\t${second}beta`);
  expect(listTransaction(transaction.state, kind, style)?.newDoc.toString()).toBe(original);
  const view = target(transaction.state.update({ selection: EditorSelection.cursor(transaction.newDoc.length) }).state);
  const preference = style === "alphabet" || style === "roman" ? style : "numbers";
  expect(continueList(view, preference)).toBe(true);
  const next = kind === "bullet" ? second : style === "numbers" ? "3. " : style === "alphabet" ? "c. " : "iii. ";
  expect(view.state.doc.toString()).toBe(`  ${first}alpha\n\n\t${second}beta\n\t${next}`);
  expect(continueList(view, preference)).toBe(true);
  expect(view.state.doc.toString()).toBe(`  ${first}alpha\n\n\t${second}beta\n\t`);
  undo(view);
  expect(view.state.doc.toString()).toBe(`  ${first}alpha\n\n\t${second}beta\n\t${next}`);
});

test.each([
  ["z. item", "alphabet", "aa. "], ["az. item", "alphabet", "ba. "], ["zz. item", "alphabet", "aaa. "],
  ["i. item", "alphabet", "j. "], ["i. item", "roman", "ii. "],
  ["iv. item", "roman", "v. "], ["ix. item", "roman", "x. "], ["xxxix. item", "roman", "xl. "],
  ["xcix. item", "roman", "c. "], ["mmmcmxcix. item", "roman", "mmmm. "],
] as const)("continuation handles alphabetic and Roman boundaries for %s (%s)", (text, preference, next) => {
  const view = target(selected(text, text.length, text.length));
  expect(continueList(view, preference)).toBe(true);
  expect(view.state.doc.toString()).toBe(text + "\n" + next);
});

test("choosing a style replaces same-family markers, never toggles off, and preserves selection and undo", () => {
  for (const [kind, style, original, expected] of [
    ["bullet", "circle", "  - one\n\n\t\u2713 two", "  \u25cb one\n\n\t\u25cb two"],
    ["numbered", "roman", "  z. one\n\n\taa. two", "  i. one\n\n\tii. two"],
    ["numbered", "alphabet", "  ix. one\n\n\tx. two", "  a. one\n\n\tb. two"],
  ] satisfies [ListKind, ListStyle, string, string][]) {
    const initial = selected(original, original.length, 2);
    const transaction = listTransaction(initial, kind, style, true, style === "roman" ? "alphabet" : "roman")!;
    expect(transaction.newDoc.toString()).toBe(expected);
    expect(transaction.newSelection.main.anchor).toBeGreaterThan(transaction.newSelection.main.head);
    expect(listTransaction(transaction.state, kind, style, true)?.newDoc.toString()).toBe(expected);
    const view = target(transaction.state);
    undo(view);
    expect(view.state.doc.toString()).toBe(original);
    expect(view.state.selection.eq(initial.selection)).toBe(true);
  }
  const prose = "hello. world";
  expect(continueList(target(selected(prose, prose.length, prose.length)))).toBe(false);
  expect(listTransaction(selected("\u25cb one\nplain"), "bullet", "check", true)).toBeNull();
  expect(listTransaction(selected("```\n\u2713 code\n```"), "bullet", "check", true)).toBeNull();
});

test("shared style choices apply immediately and are remembered by later toolbar/native commands", async () => {
  for (const [id, style, kind, prefix] of [
    ["format.bulletedList", "circle", "bullet", "\u25cb "], ["format.bulletedList", "check", "bullet", "\u2713 "],
    ["format.bulletedList", "dash", "bullet", "- "], ["format.numberedList", "alphabet", "numbered", "a. "],
    ["format.numberedList", "roman", "numbered", "i. "], ["format.numberedList", "numbers", "numbered", "1. "],
  ] as const) {
    useDocuments.getState().openMany([makeDocument("one")], true);
    expect(await commands.run(id, style)).toBe(true);
    expect(useDocuments.getState().document?.state.doc.toString()).toBe(prefix + "one");
    expect(useListStyles.getState()[kind]).toBe(style);
    useDocuments.getState().openMany([makeDocument("two")], true);
    await commands.run(id);
    expect(useDocuments.getState().document?.state.doc.toString()).toBe(prefix + "two");
    await commands.run(id);
    expect(useDocuments.getState().document?.state.doc.toString()).toBe("two");
  }
  await expect(commands.run("format.bulletedList", "roman")).rejects.toThrow("supported style");
  expect(useDocuments.getState().document?.state.doc.toString()).toBe("two");
  useUI.setState({ busy: true });
  expect(await commands.run("format.bulletedList", "circle")).toBe(false);
  expect(useListStyles.getState().bullet).toBe("dash");
});
