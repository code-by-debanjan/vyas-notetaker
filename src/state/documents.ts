import { create } from "zustand";

export const useDocuments = create<{ text: string; isDirty: boolean; update: (text: string) => void; reset: () => void; markSaved: () => void }>(set => ({
  text: "", isDirty: false,
  update: text => set({ text, isDirty: true }),
  reset: () => set({ text: "", isDirty: false }),
  markSaved: () => set({ isDirty: false }),
}));