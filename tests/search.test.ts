import { expect, test, vi } from "vitest";
import { defaultOptions, extendedLiteral, findMatches, nextIndex } from "../src/search/searchEngine";
import { runSearch } from "../src/search/runSearch";
test("normal literal, case, Unicode words and extended escapes", () => {
  expect(findMatches("a.b A.B", "a.b", defaultOptions)).toHaveLength(2);
  expect(findMatches("a.b A.B", "a.b", { ...defaultOptions, matchCase: true })).toHaveLength(1);
  expect(findMatches("cat cats cat", "cat", { ...defaultOptions, wholeWord: true })).toHaveLength(2);
  expect(extendedLiteral("a\\n\\t\\x41\\0")).toBe("a\n\tA\0");
  expect(() => extendedLiteral("\\xGG")).toThrow();
  expect(findMatches("a\nb", "a\\nb", { ...defaultOptions, mode: "extended" })).toHaveLength(1);
});
test("regex supports captures, lookarounds, dotAll and zero-length matches", () => {
  expect(findMatches("ab ab", "(?<=a)(b)", { ...defaultOptions, mode: "regex" })[0].groups).toEqual(["b", "b"]);
  expect(findMatches("a\nb", "a.b", { ...defaultOptions, mode: "regex", dotAll: true })).toHaveLength(1);
  expect(findMatches("ab", "(?=.)", { ...defaultOptions, mode: "regex" })).toHaveLength(2);
  expect(() => findMatches("x", "[", { ...defaultOptions, mode: "regex" })).toThrow();
});
test("navigation respects direction and wrap boundaries", () => {
  const matches = findMatches("a a", "a", defaultOptions);
  expect(nextIndex(matches, 3, false, false)).toBe(-1);
  expect(nextIndex(matches, 3, false, true)).toBe(0);
  expect(nextIndex(matches, 0, true, true)).toBe(1);
});
test("worker timeout terminates an unresponsive search", async () => {
  vi.useFakeTimers(); const terminate = vi.fn();
  const worker = { terminate, postMessage: vi.fn(), onmessage: null, onerror: null } as unknown as Worker;
  const search = runSearch("a".repeat(1000), "(a+)+$", { ...defaultOptions, mode: "regex" }, () => worker);
  const rejected = expect(search.promise).rejects.toThrow("timed out");
  await vi.advanceTimersByTimeAsync(1001); await rejected;
  expect(terminate).toHaveBeenCalled(); vi.useRealTimers();
});