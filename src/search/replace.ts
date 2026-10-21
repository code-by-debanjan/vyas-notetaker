import { isolateHistory } from "@codemirror/commands";
import type { EditorState } from "@codemirror/state";
import { extendedLiteral, MAX_MATCHES, type Match, type SearchOptions } from "./searchEngine";
export function replacementText(match: Match, text: string, replacement: string, mode: SearchOptions["mode"]) {
  if (mode === "extended") return extendedLiteral(replacement);
  if (mode !== "regex") return replacement;
  return replacement.replace(/\$(\$|&|`|'|<[^>]+>|\d{1,2})/g, (token, group: string) => {
    if (group === "$") return "$";
    if (group === "&") return match.groups[0];
    if (group === "`") return text.slice(0, match.from);
    if (group === "'") return text.slice(match.to);
    if (group.startsWith("<")) return match.named ? match.named[group.slice(1, -1)] ?? "" : token;
    const index = Number(group);
    if (index > 0 && index < match.groups.length) return match.groups[index] ?? "";
    if (group.length === 2 && Number(group[0]) > 0 && Number(group[0]) < match.groups.length) return (match.groups[Number(group[0])] ?? "") + group[1];
    return token;
  });
}
export function replaceMatches(state: EditorState, matches: Match[], replacement: string, options: SearchOptions) {
  if (matches.length >= MAX_MATCHES) throw new Error("Too many matches to replace safely. Narrow the search first.");
  const text = state.doc.toString();
  for (const match of matches) if (match.to > text.length || text.slice(match.from, match.to) !== match.groups[0]) throw new Error("Search results changed. Search again before replacing.");
  return state.update({ changes: matches.map(match => ({ from: match.from, to: match.to, insert: replacementText(match, text, replacement, options.mode) })),
    annotations: isolateHistory.of("full"), userEvent: "input.replace", scrollIntoView: true }).state;
}