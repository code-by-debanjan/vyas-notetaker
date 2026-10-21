import { create } from "zustand";
export type Hunk = { tag: "added" | "removed" | "modified"; oldStart: number; oldLen: number; newStart: number; newLen: number };
export type Diff = { hunks: Hunk[]; additions: number; deletions: number; modifications: number };
export type Source = { name: string; text: string };
export const useCompare = create<{
  picker: boolean; active: boolean; busy: boolean; left: Source | null; right: Source | null; result: Diff | null; current: number; request: number;
}>(() => ({ picker: false, active: false, busy: false, left: null, right: null, result: null, current: 0, request: 0 }));