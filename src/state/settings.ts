import { create } from "zustand";

export const useSettings = create<{ wordWrap: boolean; toggleWrap: () => void }>(set => ({
  wordWrap: false,
  toggleWrap: () => set(state => ({ wordWrap: !state.wordWrap })),
}));