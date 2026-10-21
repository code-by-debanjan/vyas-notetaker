import { useEffect, useRef } from "react";
import { ArrowDown, ArrowUp, CaseSensitive, X } from "lucide-react";
import { commands } from "../commands/registry";
import { useSearch } from "../state/search";
import { reportError } from "../state/ui";

export function FindBar() {
  const state = useSearch();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (state.open) input.current?.focus(); }, [state.open]);
  if (!state.open) return null;
  return <div className="find-bar" role="search" aria-label="Incremental search" onKeyDown={event => {
    if (event.key === "Escape") { event.preventDefault(); void commands.run("search.close"); }
    if (event.key === "Enter") { event.preventDefault(); void commands.run(event.shiftKey ? "search.previous" : "search.next"); }
  }}>
    <input ref={input} aria-label="Find text" aria-invalid={!!state.error || (!!state.term && !state.busy && !state.matches.length)} value={state.term}
      onChange={event => { void commands.run("search.query", event.target.value).catch(reportError); }} />
    <output aria-live="polite">{state.error || (state.busy ? "Searching..." : state.matches.length ? `${state.active + 1} of ${state.matches.length}${state.matches.length === 20000 ? "+" : ""}` : state.term ? "No results" : "")}</output>
    <button aria-label="Previous match" title="Previous match (Shift+F3)" onClick={() => { void commands.run("search.previous"); }}><ArrowUp size={16} /></button>
    <button aria-label="Next match" title="Next match (F3)" onClick={() => { void commands.run("search.next"); }}><ArrowDown size={16} /></button>
    <button aria-label="Match case" title="Match case" aria-pressed={state.options.matchCase} onClick={() => { void commands.run("search.case"); }}><CaseSensitive size={16} /></button>
    <button aria-label="Close search" title="Close (Escape)" onClick={() => { void commands.run("search.close"); }}><X size={16} /></button>
  </div>;
}