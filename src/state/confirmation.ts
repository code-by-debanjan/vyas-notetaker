import { create } from "zustand";
export type Decision = "save" | "discard" | "cancel";
type Prompt = { name: string; resolve: (decision: Decision) => void };
export const useConfirmation = create<{ prompt: Prompt | null }>(() => ({ prompt: null }));
export function requestUnsaved(name: string): Promise<Decision> {
  if (useConfirmation.getState().prompt) return Promise.resolve("cancel");
  return new Promise(resolve => useConfirmation.setState({ prompt: { name, resolve } }));
}
export function resolveUnsaved(decision: Decision) {
  const prompt = useConfirmation.getState().prompt;
  useConfirmation.setState({ prompt: null });
  prompt?.resolve(decision);
}