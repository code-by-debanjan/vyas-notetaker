import { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, gutter, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { commands } from "../commands/registry";
import { useCompare, type Hunk } from "../state/compare";
import { hasLongLine } from "../editor/state";
import { useSettings } from "../state/settings";

class Marker extends GutterMarker {
  constructor(readonly text: string) { super(); }
  toDOM() { const element = document.createElement("span"); element.textContent = this.text; return element; }
}
function diffExtensions(hunks: Hunk[], side: "old" | "new", current: number) {
  const locate = (line: number) => hunks.findIndex(hunk => line >= (side === "old" ? hunk.oldStart : hunk.newStart) && line < (side === "old" ? hunk.oldStart + hunk.oldLen : hunk.newStart + hunk.newLen));
  const decorate = (view: EditorView) => {
    const ranges = [];
    for (const range of view.visibleRanges) for (let position = view.state.doc.lineAt(range.from).from; position <= range.to;) {
      const line = view.state.doc.lineAt(position); const index = locate(line.number - 1);
      if (index >= 0) ranges.push(Decoration.line({ class: `diff-line ${hunks[index].tag}${index === current ? " diff-current" : ""}` }).range(line.from));
      if (line.to === view.state.doc.length) break; position = line.to + 1;
    }
    return Decoration.set(ranges, true);
  };
  return [gutter({ class: "diff-gutter", lineMarker(view, line) {
    const index = locate(view.state.doc.lineAt(line.from).number - 1);
    return index < 0 ? null : new Marker(hunks[index].tag === "modified" ? "~" : side === "old" ? "-" : "+");
  } }), ViewPlugin.fromClass(class {
    decorations;
    constructor(view: EditorView) { this.decorations = decorate(view); }
    update(update: ViewUpdate) { if (update.viewportChanged || update.docChanged) this.decorations = decorate(update.view); }
  }, { decorations: instance => instance.decorations })];
}
export function CompareView() {
  const state = useCompare();
  const left = useRef<HTMLDivElement>(null); const right = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!state.result || !state.left || !state.right) return;
    const make = (text: string, parent: HTMLElement, side: "old" | "new") => new EditorView({ parent, state: EditorState.create({ doc: text,
      extensions: [useSettings.getState().wordWrap && !hasLongLine(text) ? EditorView.lineWrapping : [],
        EditorState.readOnly.of(true), EditorView.editable.of(false), ...diffExtensions(state.result!.hunks, side, state.current),
        EditorView.theme({ "&": { height: "100%", fontSize: "var(--editor-size, 14px)", backgroundColor: "var(--bg)", color: "var(--text)" }, ".cm-scroller": { overflow: "auto", fontFamily: "var(--editor-font)" }, ".cm-content": { padding: "12px", lineHeight: "1.5" } }),
        EditorView.contentAttributes.of({ "aria-label": `${side === "old" ? "Left" : "Right"} comparison, read only` }),
      ] }) });
    const first = make(state.left.text, left.current!, "old"); const second = make(state.right.text, right.current!, "new");
    const synchronize = (source: EditorView, target: EditorView) => {
      const available = source.scrollDOM.scrollHeight - source.scrollDOM.clientHeight;
      const top = available > 0 ? source.scrollDOM.scrollTop / available * (target.scrollDOM.scrollHeight - target.scrollDOM.clientHeight) : 0;
      if (Math.abs(target.scrollDOM.scrollTop - top) > 1) target.scrollDOM.scrollTop = top;
    };
    const scrollFirst = () => synchronize(first, second); const scrollSecond = () => synchronize(second, first);
    first.scrollDOM.addEventListener("scroll", scrollFirst); second.scrollDOM.addEventListener("scroll", scrollSecond);
    const hunk = state.result.hunks[state.current];
    if (hunk) {
      first.dispatch({ effects: EditorView.scrollIntoView(first.state.doc.line(Math.min(first.state.doc.lines, hunk.oldStart + 1)).from, { y: "center" }) });
      second.dispatch({ effects: EditorView.scrollIntoView(second.state.doc.line(Math.min(second.state.doc.lines, hunk.newStart + 1)).from, { y: "center" }) });
    }
    return () => { first.destroy(); second.destroy(); };
  }, [state.result, state.left, state.right, state.current]);
  return <section className="compare-workspace" aria-label="File comparison">
    <header><span>{state.result ? `${state.result.additions} additions, ${state.result.deletions} deletions, ${state.result.modifications} modifications` : "Comparing..."}</span>
      <output aria-live="polite">{state.result?.hunks.length ? `Change ${state.current + 1} of ${state.result.hunks.length}` : ""}</output>
      <button aria-label="Previous change" title="Previous change" disabled={!commands.enabled("compare.previous")} onClick={() => { void commands.run("compare.previous"); }}><ArrowUp size={16} /></button>
      <button aria-label="Next change" title="Next change" disabled={!commands.enabled("compare.next")} onClick={() => { void commands.run("compare.next"); }}><ArrowDown size={16} /></button>
      <button aria-label="Close comparison" title="Close comparison" onClick={() => { void commands.run("compare.close"); }}><X size={16} /></button>
    </header>
    <div className="compare-names"><bdi>{state.left?.name}</bdi><bdi>{state.right?.name}</bdi></div>
    <div className="compare-panes"><div ref={left} /><div ref={right} /></div>
  </section>;
}