import { create } from "zustand";

export type FileError = { message: string; code: string };
export const useUI = create<{ busy: boolean; restoring: boolean; about: boolean; notice: string; preferences: "theme" | "shortcuts" | null; error: FileError | null }>(() => ({ busy: false, restoring: false, about: false, notice: "", preferences: null, error: null }));
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
export function announceSaved() {
  announceNotice("Saved", 1500);
}
export function announceNotice(message: string, duration = 5000) {
  clearTimeout(noticeTimer); useUI.setState({ notice: message });
  noticeTimer = setTimeout(() => useUI.setState({ notice: "" }), duration);
}
export function reportError(error: unknown) {
  const message = typeof error === "object" && error && "message" in error ? String(error.message) : String(error);
  const code = typeof error === "object" && error && "code" in error ? String(error.code) : "operation";
  useUI.setState({ error: { message, code } });
}