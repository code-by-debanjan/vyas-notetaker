import { HighlightStyle, syntaxHighlighting, type Language } from "@codemirror/language";
import { Compartment, Facet, Prec, type EditorState } from "@codemirror/state";
import { tags } from "@lezer/highlight";
import { fileTypes } from "../platform/fileTypes";
import { documentLanguage, formattingCompartment } from "./language";

type Mode = keyof typeof import("./programmingModes").programmingModes;
type Definition = { name: string; mode: Mode };
export const programmingFileTypes: Readonly<Record<string, Definition>> = {
  "Ada file": { name: "Ada", mode: "ada" },
  "AutoIt": { name: "AutoIt", mode: "autoit" },
  "BaanC file": { name: "BaanC", mode: "baan" },
  "Batch / CMD script": { name: "Batch / CMD", mode: "batch" },
  "C source file": { name: "C", mode: "c" },
  "CMake file": { name: "CMake", mode: "cmake" },
  "Csound file": { name: "Csound", mode: "csound" },
  "C++ source file": { name: "C++", mode: "cpp" },
  "ESCRIPT file": { name: "ESCRIPT", mode: "escript" },
  "Fortran free form": { name: "Fortran", mode: "fortran" },
  "FreeBasic file": { name: "FreeBasic", mode: "freebasic" },
  "Haskell": { name: "Haskell", mode: "haskell" },
  "Inno Setup script": { name: "Inno Setup", mode: "inno" },
  "Java source file": { name: "Java", mode: "java" },
  "JavaServer Pages": { name: "JavaServer Pages", mode: "jsp" },
  "Lisp": { name: "Lisp", mode: "lisp" },
  "Lua source file": { name: "Lua", mode: "lua" },
  "MATLAB": { name: "MATLAB", mode: "matlab" },
  "MMIXAL file": { name: "MMIXAL", mode: "mmix" },
  "NSIS script": { name: "NSIS", mode: "nsis" },
  "Objective-C source": { name: "Objective-C", mode: "objectiveC" },
  "Perl source file": { name: "Perl", mode: "perl" },
  "PostScript file": { name: "PostScript", mode: "postscript" },
  "Python file": { name: "Python", mode: "python" },
  "R programming language": { name: "R", mode: "r" },
  "Ruby file": { name: "Ruby", mode: "ruby" },
  "Scheme file": { name: "Scheme", mode: "scheme" },
  "Tcl file": { name: "Tcl", mode: "tcl" },
  "Verilog file": { name: "Verilog", mode: "verilog" },
  "Visual Prolog file": { name: "Visual Prolog", mode: "prolog" },
  "Flash ActionScript file": { name: "ActionScript", mode: "actionscript" },
  "Assembly language source": { name: "Assembly", mode: "assembly" },
  "Active Server Pages script": { name: "Active Server Pages", mode: "asp" },
  "AviSynth scripts": { name: "AviSynth", mode: "avisynth" },
  "Shell / Bash / Zsh script": { name: "Shell / Bash / Zsh", mode: "shell" },
  "BlitzBasic file": { name: "BlitzBasic", mode: "blitzbasic" },
  "CAML": { name: "OCaml", mode: "ocaml" },
  "COBOL": { name: "COBOL", mode: "cobol" },
  "CoffeeScript": { name: "CoffeeScript", mode: "coffee" },
  "C# source file": { name: "C#", mode: "csharp" },
  "D programming language": { name: "D", mode: "d" },
  "Erlang file": { name: "Erlang", mode: "erlang" },
  "Forth file": { name: "Forth", mode: "forth" },
  "Fortran fixed form": { name: "Fortran", mode: "fortran" },
  "Gui4Cli file": { name: "Gui4Cli", mode: "gui4cli" },
  "Hollywood script": { name: "Hollywood", mode: "hollywood" },
  "JavaScript file": { name: "JavaScript", mode: "javascript" },
  "KiXtart file": { name: "KiXtart", mode: "kixtart" },
  "Makefile": { name: "Makefile", mode: "make" },
  "Transact-SQL": { name: "Transact-SQL", mode: "tsql" },
  "Nim file": { name: "Nim", mode: "nim" },
  "OScript source": { name: "OScript", mode: "oscript" },
  "Pascal source": { name: "Pascal", mode: "pascal" },
  "PHP file": { name: "PHP", mode: "php" },
  "PowerShell script": { name: "PowerShell", mode: "powershell" },
  "PureBasic file": { name: "PureBasic", mode: "purebasic" },
  "GDScript file": { name: "GDScript", mode: "gdscript" },
  "REBOL file": { name: "REBOL", mode: "rebol" },
  "Rust file": { name: "Rust", mode: "rust" },
  "Smalltalk file": { name: "Smalltalk", mode: "smalltalk" },
  "SQL file": { name: "SQL", mode: "sql" },
  "Swift file": { name: "Swift", mode: "swift" },
  "Visual Basic file": { name: "Visual Basic", mode: "vb" },
  "TypeScript file": { name: "TypeScript", mode: "typescript" },
  "VHDL file": { name: "VHDL", mode: "vhdl" },
  "ASN.1 file": { name: "ASN.1", mode: "asn1" },
  "CSS file": { name: "CSS", mode: "css" },
  "Diff file": { name: "Diff", mode: "diff" },
  "HTML file": { name: "HTML", mode: "html" },
  "Markdown file": { name: "Markdown", mode: "markdown" },
  "JSON file": { name: "JSON", mode: "json" },
  "JSON5 file": { name: "JSON5", mode: "json5" },
  "extended crontab": { name: "Crontab", mode: "crontab" },
  "Properties file": { name: "Properties", mode: "properties" },
  "Registry file": { name: "Windows Registry", mode: "properties" },
  "Spice file": { name: "Spice", mode: "spice" },
  "TeX file": { name: "TeX", mode: "tex" },
  "LaTeX file": { name: "LaTeX", mode: "tex" },
  "txt2tags file": { name: "txt2tags", mode: "txt2tags" },
  "YAML file": { name: "YAML", mode: "yaml" },
  "MS ini file": { name: "INI", mode: "properties" },
  "Windows Resource file": { name: "Windows Resource", mode: "resource" },
  "XML file": { name: "XML", mode: "xml" },
  "CSV file": { name: "CSV / TSV", mode: "csv" },
};
const extensions = new Map<string, Definition>();
for (const fileType of fileTypes) {
  const definition = programmingFileTypes[fileType.name];
  if (definition) for (const extension of fileType.extensions) {
    if (!extensions.has(extension)) extensions.set(extension, definition);
  }
}
const tsx: Definition = { name: "TypeScript (TSX)", mode: "tsx" };
const vbscript: Definition = { name: "VBScript", mode: "vbscript" };
export function programmingLanguage(path: string | null): Definition | null {
  if (!path) return null;
  const name = path.split(/[\\/]/).pop()!.toLowerCase();
  if (name === "makefile" || name === "gnumakefile") return programmingFileTypes.Makefile;
  if (name === "cmakelists.txt") return programmingFileTypes["CMake file"];
  const extension = /\.([^.]+)$/.exec(name)?.[1];
  if (extension === "m") return programmingFileTypes.MATLAB;
  if (extension === "tsx") return tsx;
  if (extension === "vbs") return vbscript;
  return extension ? extensions.get(extension) ?? null : null;
}

export const codeHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.tagName], class: "syntax-keyword" },
  { tag: [tags.string, tags.regexp, tags.character, tags.url, tags.link, tags.inserted], class: "syntax-string" },
  { tag: tags.comment, class: "syntax-comment" },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], class: "syntax-number" },
  { tag: [tags.typeName, tags.className, tags.namespace], class: "syntax-type" },
  { tag: [tags.function(tags.variableName), tags.definition(tags.variableName), tags.standard(tags.variableName)], class: "syntax-function" },
  { tag: [tags.meta, tags.processingInstruction, tags.heading, tags.quote, tags.deleted, tags.changed], class: "syntax-meta" },
  { tag: tags.operator, class: "syntax-operator" },
  { tag: [tags.variableName, tags.propertyName, tags.attributeName, tags.labelName], class: "syntax-variable" },
]);
type LoadStatus = "idle" | "loading" | "ready" | "failed";
let modes: Readonly<Record<Mode, Language>> | null = null;
let loading: Promise<void> | null = null;
let status: LoadStatus = "idle";
export function loadProgrammingLanguages() {
  if (!loading) {
    status = "loading";
    loading = import("./programmingModes").then(module => {
      modes = module.programmingModes;
      status = "ready";
    }).catch(error => {
      status = "failed";
      throw new Error(`Syntax highlighting is unavailable. Files remain editable without coloring. Disable Syntax highlighting in Preferences or reinstall Vyas to restore its bundled languages. ${error instanceof Error ? error.message : String(error)}`);
    });
  }
  return loading;
}
type Configuration = { language: Definition | null; enabled: boolean; paused: boolean; status: LoadStatus };
export const syntaxConfiguration = Facet.define<Configuration, Configuration>({
  combine: values => values[0] ?? { language: null, enabled: true, paused: false, status: "idle" },
});
export const syntaxCompartment = new Compartment();
function configurationEffects(state: EditorState, config: Configuration) {
  const previous = state.facet(syntaxConfiguration);
  if (previous.language === config.language && previous.enabled === config.enabled && previous.paused === config.paused && previous.status === config.status) return [];
  const language = config.language && config.enabled && !config.paused && modes?.[config.language.mode];
  return [syntaxCompartment.reconfigure([
    syntaxConfiguration.of(config),
    ...(language ? [Prec.high(language), syntaxHighlighting(codeHighlightStyle)] : []),
  ])];
}
export function syntaxSafetyEffects(state: EditorState, paused: boolean) {
  return configurationEffects(state, { ...state.facet(syntaxConfiguration), paused });
}
export function reconfigureSyntax(state: EditorState, path: string | null, enabled: boolean) {
  const effects = configurationEffects(state, {
    language: programmingLanguage(path), enabled, paused: formattingCompartment.get(state) !== documentLanguage, status,
  });
  return effects.length ? state.update({ effects }).state : state;
}
export function syntaxStatus(state: EditorState) {
  const config = state.facet(syntaxConfiguration);
  if (!config.language) return "Plain text";
  if (!config.enabled) return `${config.language.name} (coloring off)`;
  if (config.paused) return `${config.language.name} (highlighting paused)`;
  if (config.status !== "ready") return config.status === "failed" ? "Plain text (highlighting unavailable)" : `${config.language.name} (loading highlighting)`;
  return config.language.name;
}
