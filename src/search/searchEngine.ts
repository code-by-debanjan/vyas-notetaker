export type SearchOptions = { mode: "normal" | "extended" | "regex"; matchCase: boolean; wholeWord: boolean; backward: boolean; wrap: boolean; dotAll: boolean };
export type Match = { from: number; to: number; groups: string[]; named?: Record<string, string> };
export const defaultOptions: SearchOptions = { mode: "normal", matchCase: false, wholeWord: false, backward: false, wrap: true, dotAll: false };
export const MAX_MATCHES = 20_000;
export function extendedLiteral(value: string) {
  let result = "";
  for (let index = 0; index < value.length; index++) {
    const character = value[index];
    if (character !== "\\" || index + 1 === value.length) { result += character; continue; }
    const escaped = value[++index];
    if (escaped === "x") {
      const hex = value.slice(index + 1, index + 3);
      if (!/^[\da-f]{2}$/i.test(hex)) throw new Error("Extended search needs two hexadecimal digits after \\x.");
      result += String.fromCharCode(parseInt(hex, 16)); index += 2;
    } else result += ({ n: "\n", r: "\r", t: "\t", "0": "\0", "\\": "\\" } as Record<string, string>)[escaped] ?? `\\${escaped}`;
  }
  return result;
}
export function findMatches(text: string, term: string, options: SearchOptions): Match[] {
  if (!term) return [];
  const literal = options.mode === "extended" ? extendedLiteral(term) : term;
  const source = options.mode === "regex" ? term : literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(source, `gm${options.matchCase ? "" : "i"}${options.mode === "regex" && options.dotAll ? "s" : ""}`);
  const matches: Match[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) && matches.length < MAX_MATCHES) {
    const from = match.index; const to = from + match[0].length;
    const boundary = !options.wholeWord || (!/[\p{L}\p{N}_]$/u.test(text.slice(Math.max(0, from - 2), from)) && !/^[\p{L}\p{N}_]/u.test(text.slice(to, to + 2)));
    if (boundary) matches.push({ from, to, groups: Array.from(match), named: match.groups });
    if (!match[0].length) pattern.lastIndex++;
  }
  return matches;
}
export function nextIndex(matches: Match[], position: number, backward: boolean, wrap: boolean) {
  if (!matches.length) return -1;
  if (backward) {
    for (let index = matches.length - 1; index >= 0; index--) if (matches[index].to <= position) return index;
    return wrap ? matches.length - 1 : -1;
  }
  const index = matches.findIndex(match => match.from >= position);
  return index >= 0 ? index : wrap ? 0 : -1;
}