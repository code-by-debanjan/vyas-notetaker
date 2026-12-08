import { create } from "zustand";
import type { BulletListStyle, ListStyle, NumberedListStyle } from "../editor/lists";

export const useListStyles = create<{ bullet: BulletListStyle; numbered: NumberedListStyle }>(() => ({
  bullet: "dash", numbered: "numbers",
}));

export function rememberListStyle(style: ListStyle) {
  if (style === "dash" || style === "circle" || style === "check") useListStyles.setState({ bullet: style });
  else useListStyles.setState({ numbered: style });
}
