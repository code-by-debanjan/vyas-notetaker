import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { commands } from "../commands/registry";
import { useSearch } from "../state/search";
import { reportError } from "../state/ui";
import type { SearchOptions } from "./searchEngine";
let remembered = { x: 24, y: 96 };
export function FindReplaceDialog() {
  const state = useSearch();
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [position, setPosition] = useState(remembered);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  useEffect(() => { if (state.panel) input.current?.focus(); }, [state.panel]);
  useEffect(() => {
    if (!state.panel) return;
    const clamp = () => setPosition(current => ({
      x: Math.max(12, Math.min(current.x, innerWidth - Math.min(540, innerWidth - 24) - 12)),
      y: Math.max(12, Math.min(current.y, innerHeight - Math.min(panel.current?.scrollHeight ?? 300, innerHeight - 24) - 12)),
    }));
    clamp(); window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, [state.panel]);
  if (!state.panel) return null;
  const option = (key: keyof SearchOptions, value: boolean | SearchOptions["mode"]) => useSearch.setState({ options: { ...state.options, [key]: value } });
  return <section ref={panel} className="find-replace" role="dialog" aria-modal="false" aria-label="Find and Replace"
    style={{ left: position.x, top: position.y }} onKeyDown={event => {
      if (event.key === "Escape") { event.preventDefault(); void commands.run("search.close"); }
      if (event.key === "Enter") { event.preventDefault(); void commands.run(event.shiftKey ? "search.previous" : "search.next"); }
    }}>
    <header onPointerDown={event => {
      if ((event.target as HTMLElement).closest("button")) return;
      drag.current = { x: event.clientX, y: event.clientY, left: position.x, top: position.y }; event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerMove={event => {
      if (!drag.current) return;
      const bounds = event.currentTarget.parentElement!.getBoundingClientRect();
      const next = { x: Math.max(0, Math.min(innerWidth - bounds.width, drag.current.left + event.clientX - drag.current.x)), y: Math.max(0, Math.min(innerHeight - bounds.height, drag.current.top + event.clientY - drag.current.y)) };
      remembered = next; setPosition(next);
    }} onPointerUp={() => { drag.current = null; }}>
      <div role="tablist" aria-label="Search mode">
        <button role="tab" aria-selected={state.panel === "find"} onClick={() => { void commands.run("search.find"); }}>Find</button>
        <button role="tab" aria-selected={state.panel === "replace"} onClick={() => { void commands.run("search.replace"); }}>Replace</button>
      </div>
      <button className="icon-button" aria-label="Close Find and Replace" title="Close (Escape)" onClick={() => { void commands.run("search.close"); }}><X size={16} /></button>
    </header>
    <div className="search-fields">
      <label>Find<input ref={input} value={state.term} aria-invalid={!!state.error} onChange={event => { void commands.run("search.query", event.target.value); }} /></label>
      {state.panel === "replace" && <label>Replace with<input value={state.replacement} onChange={event => useSearch.setState({ replacement: event.target.value })} /></label>}
    </div>
    <div className="search-options">
      {([["backward", "Backward direction"], ["wholeWord", "Match whole word only"], ["matchCase", "Match case"], ["wrap", "Wrap around"]] as const).map(([key, label]) =>
        <label key={key}><input type="checkbox" checked={state.options[key]} onChange={event => option(key, event.target.checked)} />{label}</label>)}
    </div>
    <fieldset><legend>Search Mode</legend>
      {(["normal", "extended", "regex"] as const).map(mode => <label key={mode}><input type="radio" name="search-mode" checked={state.options.mode === mode} onChange={() => option("mode", mode)} />{mode === "regex" ? "Regular expression" : mode === "extended" ? "Extended" : "Normal"}</label>)}
      <label className="dot-all"><input type="checkbox" checked={state.options.dotAll} disabled={state.options.mode !== "regex"} onChange={event => option("dotAll", event.target.checked)} />. matches newline</label>
    </fieldset>
    <output aria-live="polite" className={state.error ? "search-error" : ""}>{state.error || (state.busy ? "Searching..." : `${state.matches.length}${state.matches.length === 20000 ? "+" : ""} matches`)}</output>
    <footer>
      <button disabled={!commands.enabled("search.next")} onClick={() => { void commands.run("search.next"); }}>Find Next</button>
      {state.panel === "replace" && <><button disabled={!commands.enabled("search.replaceOne")} onClick={() => { void commands.run("search.replaceOne").catch(reportError); }}>Replace</button>
        <button disabled={!commands.enabled("search.replaceAll")} onClick={() => { void commands.run("search.replaceAll").catch(reportError); }}>Replace All</button></>}
      <button onClick={() => { void commands.run("search.close"); }}>Close</button>
    </footer>
  </section>;
}