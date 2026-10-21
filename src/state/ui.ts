import { create } from "zustand";

export type FileError = { message: string; code: string };
export const useUI = create<{ busy: boolean; restoring: boolean; about: boolean; preferences: "theme" | "shortcuts" | null; error: FileError | null }>(() => ({ busy: false, restoring: false, about: false, preferences: null, error: null }));
export function reportError(error: unknown) {
  const message = typeof error === "object" && error && "message" in error ? String(error.message) : String(error);
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "operation";
  useUI.setState({ error: { message, code } });
}