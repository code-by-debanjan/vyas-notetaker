import { StreamLanguage, type StreamParser } from "@codemirror/language";

type LexicalState = { end: string; kind: "string" | "comment" };
type Rules = { keywords: string; lineComment: RegExp; block?: [string, string]; quotes?: string; quoteEnd?: string; variable?: RegExp; insensitive?: boolean };

// These less-common languages have lexical coloring, not a validating grammar.
function lexical(name: string, rules: Rules) {
  const keywords = new Set(rules.keywords.split(/\s+/));
  return StreamLanguage.define<LexicalState>({
    name,
    startState: () => ({ end: "", kind: "string" }),
    token(stream, state) {
      if (state.end) {
        while (!stream.eol()) {
          if (stream.match(state.end)) {
            if (state.kind === "string" && stream.match(state.end)) continue;
            state.end = "";
            break;
          }
          if (stream.next() === "\\" && state.kind === "string") stream.next();
        }
        return state.kind;
      }
      if (stream.eatSpace()) return null;
      if (stream.match(rules.lineComment)) { stream.skipToEnd(); return "comment"; }
      if (rules.block && stream.match(rules.block[0])) {
        state.end = rules.block[1]; state.kind = "comment"; return "comment";
      }
      const character = stream.peek()!;
      if ((rules.quotes ?? "\"'").includes(character)) {
        stream.next(); state.end = rules.quoteEnd ?? character; state.kind = "string"; return "string";
      }
      if (rules.variable && stream.match(rules.variable)) return "variableName";
      if (stream.match(/^(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/)) return "number";
      const word = stream.match(/^[$@#]?[a-zA-Z_][\w?!.-]*/);
      if (word && typeof word !== "boolean") {
        const text = rules.insensitive ? word[0].toLowerCase() : word[0];
        if (keywords.has(text)) return "keyword";
        if (/^(?:true|false|null|nil|none)$/i.test(text)) return "atom";
        return null;
      }
      stream.next();
      return /[+*/%=<>!&|^~:-]/.test(character) ? "operator" : null;
    },
  });
}
const basic = "if then else elseif endif end select case for to step next while wend repeat until function endfunction sub endsub return dim const global local as and or not true false";
const cWords = "if else for while do switch case break continue return function const var new class public private protected static void int string float boolean null true false";
export const lexicalModes = {
  spice: lexical("Spice", { keywords: "model subckt ends end param include lib tran ac dc op print plot measure", lineComment: /^[*;]/, quotes: '"', insensitive: true }),
  resource: lexical("Windows Resource", { keywords: "#include #define dialog dialogex caption style exstyle font begin end menu menuex menuitem popup stringtable versioninfo block value icon bitmap cursor control pushbutton ltext edittext", lineComment: /^\/\//, block: ["/*", "*/"], insensitive: true }),
  ada: lexical("Ada", { keywords: "with use procedure function is begin end if then else elsif loop for while return type subtype record package body private constant declare exception when others range array of access in out null case exit and or not mod", lineComment: /^--/, quotes: '"' }),
  autoit: lexical("AutoIt", { keywords: `${basic} func endfunc local global redim byref include #include #cs #ce`, lineComment: /^;/, insensitive: true }),
  baan: lexical("BaanC", { keywords: `${cWords} domain table extern long select selectdo endselect endif endfor endwhile dll`, lineComment: /^\|/, block: ["/*", "*/"] }),
  batch: lexical("Batch", { keywords: "echo @echo rem if else for in do set setlocal endlocal call goto exit not exist defined equ neq lss leq gtr geq pause shift cd pushd popd", lineComment: /^(?:@?rem(?:\s|$)|::)/i, variable: /^(?:%[A-Za-z_][\w()]*%|%~?[A-Za-z]*\d|%%[A-Za-z]|%\*|![A-Za-z_][\w()]*!)/, insensitive: true, quotes: '"' }),
  csound: lexical("Csound", { keywords: "instr endin opcode endop if then else elseif endif goto igoto kgoto while do od until in xin xout out outs oscili oscil poscil vco2 line linseg adsr init sr kr ksmps nchnls 0dbfs", lineComment: /^;/, block: ["/*", "*/"], quotes: '"' }),
  escript: lexical("ESCRIPT", { keywords: `${basic} program endprogram endfor endwhile export include use foreach endforeach exit`, lineComment: /^\/\//, block: ["/*", "*/"], insensitive: true }),
  freebasic: lexical("FreeBasic", { keywords: `${basic} declare print integer double single string type endtype namespace endnamespace`, lineComment: /^(?:'|rem(?:\s|$))/i, block: ["/'", "'/"], quotes: '"', insensitive: true }),
  inno: lexical("Inno Setup", { keywords: "begin end procedure function var const if then else case of for to do while repeat until result string integer boolean true false #define #include", lineComment: /^(?:;|\/\/)/, block: ["{", "}"], insensitive: true }),
  mmix: lexical("MMIXAL", { keywords: "loc greg is byte wyde tetra octa add addu sub subu mul mulu div divu lda ldb ldw ldt ldo stb stw stt sto jmp pushj pop trap bz bn bp set setl get put", lineComment: /^(?:%|\/\/)/, insensitive: true }),
  postscript: lexical("PostScript", { keywords: "def bind exch dup pop moveto lineto stroke fill newpath closepath show showpage setfont findfont scalefont if ifelse for forall repeat loop exit begin end dict add sub mul div", lineComment: /^%/, quotes: "(", quoteEnd: ")" }),
  prolog: lexical("Visual Prolog", { keywords: "class end implement interface predicates clauses facts domains goal if then else elseif foreach do true fail procedure function and or not", lineComment: /^%/, block: ["/*", "*/"], insensitive: true }),
  actionscript: lexical("ActionScript", { keywords: `${cWords} package import extends implements interface override dynamic native final get set namespace internal`, lineComment: /^\/\//, block: ["/*", "*/"] }),
  avisynth: lexical("AviSynth", { keywords: "function return global if else true false try catch assert import avISource avisource directshowsource trim splice subtitle converttoyv12 blankclip", lineComment: /^#/, block: ["/*", "*/"], insensitive: true }),
  blitzbasic: lexical("BlitzBasic", { keywords: `${basic} type endtype field new delete each include print graphics flip renderworld entity`, lineComment: /^;/, quotes: '"', insensitive: true }),
  gui4cli: lexical("Gui4Cli", { keywords: "window title button text listview checkbox radiobutton event endevent if else endif while endwhile for next return function endfunction command set global local", lineComment: /^\/\//, block: ["/*", "*/"], insensitive: true }),
  hollywood: lexical("Hollywood", { keywords: "function endfunction local global if then else elseif endif for to step next while wend repeat until switch case endswitch return break continue @include @display", lineComment: /^;/, block: ["/*", "*/"], insensitive: true }),
  kixtart: lexical("KiXtart", { keywords: `${basic} endif endselect endfunction loop each in dim redim gosub goto exit quit shell run use get set`, lineComment: /^;/, insensitive: true }),
  nim: lexical("Nim", { keywords: "proc func method iterator template macro converter var let const type object ref ptr distinct enum tuple if elif else when case of for while in return yield result import from include export discard defer block break continue try except finally raise and or not div mod", lineComment: /^#(?!\[)/, block: ["#[", "]#"], quotes: "\"'" }),
  oscript: lexical("OScript", { keywords: `${cWords} end endif elseif endfor endwhile object dynamic boolean integer real list assoc undefined script inherits override`, lineComment: /^\/\//, block: ["/*", "*/"], insensitive: true }),
  purebasic: lexical("PureBasic", { keywords: `${basic} procedure procedurereturn endprocedure protected define declare structure endstructure module endmodule newlist newmap printn`, lineComment: /^;/, quotes: '"', insensitive: true }),
  gdscript: lexical("GDScript", { keywords: "extends class class_name func static var const signal enum if elif else for while in return pass break continue match when await yield preload load self super and or not is as assert setget tool onready export", lineComment: /^#/, quotes: "\"'" }),
  rebol: lexical("REBOL", { keywords: "rebol red func function does has use context object make if either unless while until loop repeat foreach forall for return exit break continue do reduce compose print probe append insert remove copy select find parse set get word true false none", lineComment: /^;/, quotes: '"', insensitive: true }),
};

export function embeddedScript<State>(name: string, parser: StreamParser<State>) {
  return StreamLanguage.define({
    name,
    startState: (indent: number) => ({ script: false, inner: parser.startState?.(indent) }),
    copyState: state => ({ ...state, inner: state.inner === undefined ? undefined : parser.copyState ? parser.copyState(state.inner) : Object.assign({}, state.inner) }),
    token(stream, state) {
      if (!state.script) {
        if (stream.match("<%")) { state.script = true; return "meta"; }
        while (!stream.eol() && !stream.match("<%", false)) stream.next();
        return null;
      }
      if (stream.match("%>")) { state.script = false; return "meta"; }
      if (state.inner === undefined) throw new Error(`${name} could not initialize its script tokenizer.`);
      return parser.token(stream, state.inner);
    },
  });
}
