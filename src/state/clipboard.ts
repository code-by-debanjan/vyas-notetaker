import { create } from "zustand";
import { native, readClipboard } from "../platform/ipc";

export const useClipboard = create<{ hasText: boolean }>(() => ({ hasText: false }));
let request = 0;
export async function refreshClipboard() {
  if (!native) return;
  const current = ++request;
  try {
    const text = await readClipboard();
    if (current === request) useClipboard.setState({ hasText: text.length > 0 });
  } catch {
    if (current === request) useClipboard.setState({ hasText: false });
  }
}