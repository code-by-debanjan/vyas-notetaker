import { create } from "zustand";

export const fontSteps = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72];
export type Preferences = { wordWrap: boolean; fontSize: number; theme: "system" | "light" | "dark"; draftCaching: boolean; englishAutocorrect: boolean; syntaxHighlighting: boolean };
export const useSettings = create<Preferences & { settingsLoaded: boolean; toggleWrap: () => void; stepFont: (direction: number) => void; resetFont: () => void }>(set => ({
  wordWrap: false, fontSize: 14, theme: "light", draftCaching: true, englishAutocorrect: true, syntaxHighlighting: true, settingsLoaded: false,
  toggleWrap: () => set(state => ({ wordWrap: !state.wordWrap })),
  stepFont: direction => set(state => ({ fontSize: fontSteps[Math.max(0, Math.min(fontSteps.length - 1, fontSteps.indexOf(state.fontSize) + direction))] })),
  resetFont: () => set({ fontSize: 14 }),
}));