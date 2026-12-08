import { javascriptLanguage, typescriptLanguage, tsxLanguage } from "@codemirror/lang-javascript";
import { phpLanguage } from "@codemirror/lang-php";
import { markdownLanguage } from "@codemirror/lang-markdown";
import { StreamLanguage } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { c, cpp, java, csharp, objectiveCpp } from "@codemirror/legacy-modes/mode/clike";
import { cmake } from "@codemirror/legacy-modes/mode/cmake";
import { cobol } from "@codemirror/legacy-modes/mode/cobol";
import { coffeeScript } from "@codemirror/legacy-modes/mode/coffeescript";
import { commonLisp } from "@codemirror/legacy-modes/mode/commonlisp";
import { d } from "@codemirror/legacy-modes/mode/d";
import { erlang } from "@codemirror/legacy-modes/mode/erlang";
import { forth } from "@codemirror/legacy-modes/mode/forth";
import { fortran } from "@codemirror/legacy-modes/mode/fortran";
import { gas } from "@codemirror/legacy-modes/mode/gas";
import { haskell } from "@codemirror/legacy-modes/mode/haskell";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { oCaml } from "@codemirror/legacy-modes/mode/mllike";
import { nsis } from "@codemirror/legacy-modes/mode/nsis";
import { octave } from "@codemirror/legacy-modes/mode/octave";
import { pascal } from "@codemirror/legacy-modes/mode/pascal";
import { perl } from "@codemirror/legacy-modes/mode/perl";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { python } from "@codemirror/legacy-modes/mode/python";
import { r } from "@codemirror/legacy-modes/mode/r";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { rust } from "@codemirror/legacy-modes/mode/rust";
import { scheme } from "@codemirror/legacy-modes/mode/scheme";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { smalltalk } from "@codemirror/legacy-modes/mode/smalltalk";
import { standardSQL, msSQL } from "@codemirror/legacy-modes/mode/sql";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { tcl } from "@codemirror/legacy-modes/mode/tcl";
import { vb } from "@codemirror/legacy-modes/mode/vb";
import { vbScript } from "@codemirror/legacy-modes/mode/vbscript";
import { verilog } from "@codemirror/legacy-modes/mode/verilog";
import { vhdl } from "@codemirror/legacy-modes/mode/vhdl";
import { asn1 } from "@codemirror/legacy-modes/mode/asn1";
import { css } from "@codemirror/legacy-modes/mode/css";
import { diff } from "@codemirror/legacy-modes/mode/diff";
import { html, xml } from "@codemirror/legacy-modes/mode/xml";
import { json } from "@codemirror/legacy-modes/mode/javascript";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { stex } from "@codemirror/legacy-modes/mode/stex";
import { yaml } from "@codemirror/legacy-modes/mode/yaml";
import { embeddedScript, lexicalModes } from "./programmingLexers";

const jsonLanguage = StreamLanguage.define({ ...json, tokenTable: { property: tags.propertyName } });

export const programmingModes = {
  ...lexicalModes,
  markdown: markdownLanguage, css: StreamLanguage.define(css), html: StreamLanguage.define(html), xml: StreamLanguage.define(xml),
  json: jsonLanguage, json5: jsonLanguage, yaml: StreamLanguage.define(yaml),
  properties: StreamLanguage.define(properties), asn1: StreamLanguage.define(asn1({})),
  crontab: StreamLanguage.define(shell),
  tex: StreamLanguage.define(stex), diff: StreamLanguage.define(diff),
  txt2tags: StreamLanguage.define({
    name: "txt2tags",
    token(stream) {
      if (stream.sol() && stream.match(/^={1,5}.+={1,5}\s*$/)) return "header";
      if (stream.match(/^(?:https?:\/\/|www\.)\S+/)) return "link";
      if (stream.sol() && stream.match(/^%/)) { stream.skipToEnd(); return "comment"; }
      if (stream.match(/^\*\*[^*]+\*\*/)) return "strong";
      if (stream.match(/^\/\/[^/]+\/\//)) return "emphasis";
      stream.next(); return null;
    },
  }),
  csv: StreamLanguage.define({
    name: "CSV / TSV",
    startState: () => ({ quoted: false }),
    token(stream, state) {
      if (state.quoted) {
        while (!stream.eol()) if (stream.next() === '"' && !stream.eat('"')) { state.quoted = false; break; }
        return "string";
      }
      if (stream.eat('"')) { state.quoted = true; return "string"; }
      if (stream.match(/^[,\t]/)) return null;
      if (stream.match(/^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?=[,\t]|$)/)) return "number";
      stream.eatWhile(/[^,\t"]/); return "string";
    },
  }),
  javascript: javascriptLanguage, typescript: typescriptLanguage, tsx: tsxLanguage,
  php: phpLanguage,
  c: StreamLanguage.define(c), cpp: StreamLanguage.define(cpp), java: StreamLanguage.define(java),
  csharp: StreamLanguage.define(csharp), objectiveC: StreamLanguage.define(objectiveCpp),
  cmake: StreamLanguage.define(cmake), cobol: StreamLanguage.define(cobol),
  coffee: StreamLanguage.define(coffeeScript), lisp: StreamLanguage.define(commonLisp),
  d: StreamLanguage.define(d), erlang: StreamLanguage.define(erlang), forth: StreamLanguage.define(forth),
  fortran: StreamLanguage.define(fortran), assembly: StreamLanguage.define(gas),
  haskell: StreamLanguage.define(haskell), lua: StreamLanguage.define(lua), ocaml: StreamLanguage.define(oCaml),
  nsis: StreamLanguage.define(nsis), matlab: StreamLanguage.define(octave), pascal: StreamLanguage.define(pascal),
  perl: StreamLanguage.define(perl), powershell: StreamLanguage.define(powerShell), python: StreamLanguage.define(python),
  r: StreamLanguage.define(r), ruby: StreamLanguage.define(ruby), rust: StreamLanguage.define(rust),
  scheme: StreamLanguage.define(scheme), shell: StreamLanguage.define(shell), smalltalk: StreamLanguage.define(smalltalk),
  sql: StreamLanguage.define(standardSQL), tsql: StreamLanguage.define(msSQL), swift: StreamLanguage.define(swift),
  tcl: StreamLanguage.define(tcl), vb: StreamLanguage.define(vb), vbscript: StreamLanguage.define(vbScript),
  verilog: StreamLanguage.define(verilog), vhdl: StreamLanguage.define(vhdl),
  jsp: embeddedScript("JavaServer Pages", java), asp: embeddedScript("Active Server Pages", vbScript),
  make: StreamLanguage.define({
    name: "Makefile",
    token(stream) {
      if (stream.eatSpace()) return null;
      if (stream.match("#")) { stream.skipToEnd(); return "comment"; }
      if (stream.match(/^\$(?:\([^)]*\)|\{[^}]*\}|[@<^?*])/)) return "variableName";
      if (stream.match(/^(?:include|-include|sinclude|ifdef|ifndef|ifeq|ifneq|else|endif|define|endef|override|export|unexport|private|vpath)\b/)) return "keyword";
      if (stream.match(/^[\w./%-]+(?=\s*:)/)) return "def";
      if (stream.match(/^[+:?]?=/)) return "operator";
      stream.next(); return null;
    },
  }),
};
