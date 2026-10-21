import { create } from "zustand";
import { defaultOptions, type Match, type SearchOptions } from "../search/searchEngine";
export const useSearch = create<{
  term: string; options: SearchOptions; matches: Match[]; active: number;
  open: boolean; panel: "find" | "replace" | null; replacement: string;
  busy: boolean; error: string; history: string[];
}>(() => ({ term: "", options: defaultOptions, matches: [], active: -1, open: false, panel: null, replacement: "", busy: false, error: "", history: [] }));