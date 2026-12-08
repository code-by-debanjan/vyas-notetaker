import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { EditorSelection, EditorState } from "@codemirror/state";
import { ensureSyntaxTree, highlightingFor, language } from "@codemirror/language";
import { highlightTree } from "@lezer/highlight";
import { redo, undo, undoDepth } from "@codemirror/commands";
import postcss from "postcss";
import Color from "colorjs.io";
import { fileTypes } from "../src/platform/fileTypes";
import { createEditorState, MAX_FORMATTING_LENGTH, wrapCompartment } from "../src/editor/state";
import { boldBoundaryTransaction, boldTransaction, hasBoldFormatting } from "../src/editor/bold";
import { listTransaction } from "../src/editor/lists";
import { loadProgrammingLanguages, programmingFileTypes, programmingLanguage, reconfigureSyntax, syntaxConfiguration, syntaxStatus } from "../src/editor/syntax";
import { makeDocument, refreshDocumentLanguages, useDocuments } from "../src/state/documents";
import { useSettings } from "../src/state/settings";
import { markdownTree } from "../src/editor/language";
import { EditorView } from "@codemirror/view";
import { syntaxSamples as samples } from "./syntax-samples";

beforeAll(async () => { await loadProgrammingLanguages(); });
beforeEach(() => {
  useSettings.setState({ ...useSettings.getInitialState(), settingsLoaded: true }, true);
  useDocuments.getState().reset();
});
function stateFor(text: string, path: string | null, enabled = true) {
  return reconfigureSyntax(createEditorState(text), path, enabled);
}
function tokens(state: EditorState) {
  if (!state.facet(language)) return [];
  const tree = ensureSyntaxTree(state, state.doc.length, 1000);
  expect(tree, "the entire representative snippet must parse").not.toBeNull();
  const result: { text: string; className: string; from: number; to: number }[] = [];
  highlightTree(tree!, { style: tags => highlightingFor(state, tags) }, (from, to, className) => {
    if (className.includes("syntax-")) result.push({ text: state.sliceDoc(from, to), className, from, to });
  });
  return result;
}
const excluded = new Set([
  "All types", "Normal text file", "Motorola S-Record", "Intel HEX",
  "MSDOS style/ASCII art", "Tektronix extended HEX",
]);
for (const fileType of fileTypes) test(`file-dialog coverage: ${fileType.name}`, () => {
  expect(!!programmingFileTypes[fileType.name], "every listed format must be deliberately included or excluded").toBe(!excluded.has(fileType.name));
  for (const extension of fileType.extensions) {
    const path = `C:\\code\\example.${extension.toUpperCase()}`;
    const definition = programmingLanguage(path);
    if (excluded.has(fileType.name)) {
      expect(definition).toBeNull();
      expect(tokens(stateFor("const value = 1;", path))).toEqual([]);
      continue;
    }
    const mode = definition!.mode;
    const [sample, token] = samples[mode];
    const state = stateFor(sample, path);
    expect(tokens(state).some(part => part.text.includes(token)), `expected a colored ${token} token in ${extension}`).toBe(true);
    expect(state.doc.toString()).toBe(sample);
  }
});
test.each([
  [null, null], ["C:\\code\\file.unknown", null], ["C:\\code\\file.m", "MATLAB"],
  ["C:\\code\\file.mm", "Objective-C"], ["C:\\code\\CMakeLists.TXT", "CMake"],
  ["C:\\code\\Makefile", "Makefile"], ["C:\\code\\GNUmakefile", "Makefile"],
  ["C:\\code\\file.pyw", "Python"], ["C:\\code\\file.tsx", "TypeScript (TSX)"], ["C:\\code\\file.vbs", "VBScript"],
  ["C:\\code\\run-app.ps1", "PowerShell"], ["C:\\code\\module.psm1", "PowerShell"],
  ["C:\\code\\run.cmd", "Batch / CMD"], ["C:\\code\\run.bat", "Batch / CMD"],
  ["C:\\code\\run.bash", "Shell / Bash / Zsh"], ["C:\\code\\.bashrc", "Shell / Bash / Zsh"],
  ["C:\\code\\.bash_profile", "Shell / Bash / Zsh"], ["C:\\code\\.zshrc", "Shell / Bash / Zsh"],
])("resolves %s without content guessing", (path, name) => {
  expect(programmingLanguage(path)?.name ?? null).toBe(name);
});
test("script dialog filters and actual run-app.ps1 tokens are covered, including variables", () => {
  for (const [extension, label] of [["ps1", "PowerShell"], ["psm1", "PowerShell"], ["sh", "Bash"], ["bash", "Bash"], ["cmd", "CMD"], ["bat", "CMD"]]) {
    expect(fileTypes.find(type => type.extensions.includes(extension))?.name).toContain(label);
  }
  const text = readFileSync(new URL("../powershell-scripts/run-app.ps1", import.meta.url), "utf8");
  const state = stateFor(text, "C:\\code\\run-app.ps1");
  const parts = tokens(state);
  expect(parts.some(part => part.text.includes("$root") && part.className === "syntax-variable")).toBe(true);
  expect(parts.some(part => part.text.includes("ErrorActionPreference") && part.className === "syntax-function")).toBe(true);
  expect(parts.some(part => part.text.includes("Set-StrictMode") && ["syntax-variable", "syntax-function"].includes(part.className))).toBe(true);
  expect(parts.some(part => part.className === "syntax-keyword")).toBe(true);
  expect(parts.some(part => part.className === "syntax-string")).toBe(true);
  expect(tokens(stateFor("echo %PATH% !name! %~dp0", "C:\\code\\run.cmd")).filter(part => part.className === "syntax-variable").map(part => part.text))
    .toEqual(["%PATH%", "!name!", "%~dp0"]);
});
test("structured data distinguishes property keys and retains multiline CSV field styling", () => {
  for (const extension of ["json", "json5"]) {
    const parts = tokens(stateFor('{"key":"value"}', `C:\\code\\data.${extension}`));
    expect(parts.some(part => part.text.includes("key") && part.className.includes("syntax-variable"))).toBe(true);
    expect(parts.some(part => part.text.includes("value") && part.className.includes("syntax-string"))).toBe(true);
  }
  const parts = tokens(stateFor('name,value\n"hello,\nworld ""quoted""",2', "C:\\code\\data.csv"));
  expect(parts.some(part => part.text.includes('world ""quoted"""') && part.className === "syntax-string")).toBe(true);
  expect(parts.some(part => part.text === "2" && part.className === "syntax-number")).toBe(true);
});
test("turning coloring off and back on preserves text, selection, history and Markdown-based editing", () => {
  let state = stateFor("hello", "C:\\code\\example.js");
  state = state.update({ selection: EditorSelection.single(0, 5) }).state;
  const bold = boldTransaction(state)!;
  expect(bold).not.toBeNull();
  state = bold.state;
  expect(hasBoldFormatting(state)).toBe(true);
  expect(boldTransaction(state)).not.toBeNull();
  expect(markdownTree(state, state.doc.length)?.toString()).toContain("StrongEmphasis");
  const selection = state.selection, depth = undoDepth(state);
  state = reconfigureSyntax(state, "C:\\code\\example.js", false);
  expect(tokens(state)).toEqual([]);
  expect(state.doc.toString()).toBe("**hello**");
  expect(state.selection.eq(selection)).toBe(true);
  expect(undoDepth(state)).toBe(depth);
  expect(boldTransaction(state)).not.toBeNull();
  state = reconfigureSyntax(state, "C:\\code\\example.js", true);
  expect(state.selection.eq(selection)).toBe(true);
  expect(undo({ state, dispatch: tr => { state = tr.state; } })).toBe(true);
  expect(state.doc.toString()).toBe("hello");
  expect(redo({ state, dispatch: tr => { state = tr.state; } })).toBe(true);
  state = state.update({ selection: EditorSelection.cursor(2) }).state;
  expect(boldBoundaryTransaction(state, true)?.state.doc.toString()).toBe("hello");
  const fenced = stateFor("```\nitem\n```", "C:\\code\\example.py");
  expect(listTransaction(fenced.update({ selection: EditorSelection.cursor(6) }).state, "bullet")).toBeNull();
});
test("language and preference changes reconfigure every document without dirtying text or discarding history", () => {
  const document = { ...makeDocument("const value = 1;"), path: "C:\\code\\one.js", name: "one.js" };
  useDocuments.getState().add(document);
  const id = document.id;
  let held = useDocuments.getState().document!;
  useDocuments.getState().updateState(held.state.update({ changes: { from: held.state.doc.length, insert: "\n" } }).state);
  held = useDocuments.getState().document!;
  const selection = held.state.selection, depth = undoDepth(held.state), savedDoc = held.savedDoc;
  useDocuments.getState().add({ ...makeDocument("def demo(): pass"), path: "C:\\code\\two.py" });
  useSettings.setState({ syntaxHighlighting: false });
  for (const document of useDocuments.getState().documents) expect(document.state.facet(syntaxConfiguration).enabled).toBe(false);
  useDocuments.getState().activate(id);
  useSettings.setState({ syntaxHighlighting: true });
  for (const path of ["C:\\code\\one.tsx", "C:\\code\\one.txt", "C:\\code\\one.py", "C:\\code\\one.js"]) {
    useDocuments.getState().patch(id, { path });
    const next = useDocuments.getState().document!;
    expect(next.state.facet(syntaxConfiguration).language?.name ?? "Plain text").toBe(programmingLanguage(path)?.name ?? "Plain text");
    expect(next.isDirty).toBe(true);
    expect(next.savedDoc).toBe(savedDoc);
    expect(next.state.selection.eq(selection)).toBe(true);
    expect(undoDepth(next.state)).toBe(depth);
  }
  useDocuments.getState().saved(id, "C:\\code\\saved.rb", held.state.doc);
  expect(syntaxStatus(useDocuments.getState().document!.state)).toBe("Ruby");
  expect(useDocuments.getState().document!.isDirty).toBe(false);
  refreshDocumentLanguages();
  expect(useDocuments.getState().document!.isDirty).toBe(false);
});
test("coloring pauses at the actual size/line limits and resumes after shrinking, retaining wrap protection", () => {
  for (const text of ["x\n".repeat(MAX_FORMATTING_LENGTH / 2), "x".repeat(20_001)]) {
    let state = stateFor(text, "C:\\code\\large.py");
    expect(state.facet(syntaxConfiguration).paused).toBe(true);
    expect(syntaxStatus(state)).toContain("paused");
    expect(tokens(state)).toEqual([]);
    state = state.update({ changes: { from: 0, to: state.doc.length, insert: "return 1" } }).state;
    expect(state.facet(syntaxConfiguration).paused).toBe(false);
    expect(tokens(state).some(part => part.text === "return")).toBe(true);
  }
  let state = reconfigureSyntax(createEditorState("x".repeat(20_000), true), "C:\\code\\large.py", true);
  expect(state.facet(syntaxConfiguration).paused).toBe(false);
  expect(wrapCompartment.get(state)).toBe(EditorView.lineWrapping);
  state = state.update({ changes: { from: state.doc.length, insert: "x" } }).state;
  expect(state.facet(syntaxConfiguration).paused).toBe(true);
  expect(wrapCompartment.get(state)).not.toBe(EditorView.lineWrapping);
});
test("custom lexical modes retain comment/string state and embedded scripts remain editable across updates", () => {
  const nim = stateFor('#[ if\nreturn\n]#\nlet value = "if"', "C:\\code\\sample.nim");
  expect(tokens(nim).some(part => part.text.includes("return") && part.className === "syntax-comment")).toBe(true);
  expect(tokens(nim).some(part => part.text.includes("if") && part.className === "syntax-string")).toBe(true);
  for (const path of ["C:\\code\\sample.asp", "C:\\code\\sample.jsp"]) {
    let state = stateFor('<p>plain</p><% if (true) {\n"hello";\n} %><p>plain</p>', path);
    tokens(state);
    state = state.update({ changes: { from: 30, insert: "x" } }).state;
    expect(tokens(state).every(part => !part.text.includes("<p>"))).toBe(true);
    expect(state.facet(language)).not.toBeNull();
  }
  expect(tokens(stateFor("all: main.c", "C:\\code\\Makefile"))).toContainEqual({
    text: "all", className: "syntax-function", from: 0, to: 3,
  });
});

test("a five-MiB code document avoids language parsing and remains editable within the state-only budget", () => {
  const text = "pass\n".repeat(Math.ceil(5 * 1024 * 1024 / 5));
  const start = performance.now();
  let state = stateFor(text, "C:\\code\\large.py");
  expect(state.facet(syntaxConfiguration).paused).toBe(true);
  expect(state.facet(language)).toBeNull();
  state = state.update({ changes: { from: 0, insert: "#" } }).state;
  expect(state.doc.length).toBe(text.length + 1);
  expect(state.facet(syntaxConfiguration).paused).toBe(true);
  expect(performance.now() - start).toBeLessThan(5000);
});
const css = postcss.parse(readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8"));
function palette(selector: string) {
  const values: Record<string, string> = {};
  css.walkRules(rule => { if (rule.selector === selector) rule.walkDecls(declaration => { if (declaration.prop.startsWith("--")) values[declaration.prop] = declaration.value; }); });
  return values;
}
test.each(["light", "dark", "system-dark"])("%s syntax colors contrast with the editor, search and selection backgrounds", theme => {
  const colors = { ...palette(":root"), ...(theme === "light" ? {} : palette(theme === "dark" ? ':root[data-theme="dark"]' : ":root:not([data-theme])")) };
  for (const [name, value] of Object.entries(colors).filter(([name]) => name.startsWith("--syntax-"))) {
    for (const background of ["--bg", "--selection", "--match", "--match-active"]) {
      const top = new Color(colors[background]).to("srgb"), bottom = new Color(colors["--bg"]).to("srgb");
      const composite = new Color("srgb", top.coords.map((coordinate, index) => Number(coordinate) * top.alpha + Number(bottom.coords[index]) * (1 - top.alpha)));
      expect(new Color(value).contrast(composite, "WCAG21"), `${name} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  }
});
