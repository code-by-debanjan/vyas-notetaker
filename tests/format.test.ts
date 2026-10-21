import { expect, test } from "vitest";
import { fontSteps, useSettings } from "../src/state/settings";
test("font steps clamp, reset to 14 and wrap stays app-wide", () => {
  useSettings.setState({ fontSize: 14, wordWrap: false });
  useSettings.getState().stepFont(1); expect(useSettings.getState().fontSize).toBe(16);
  for (let index = 0; index < 30; index++) useSettings.getState().stepFont(1);
  expect(useSettings.getState().fontSize).toBe(fontSteps.at(-1));
  for (let index = 0; index < 30; index++) useSettings.getState().stepFont(-1);
  expect(useSettings.getState().fontSize).toBe(8);
  useSettings.getState().resetFont(); expect(useSettings.getState().fontSize).toBe(14);
  useSettings.getState().toggleWrap(); expect(useSettings.getState().wordWrap).toBe(true);
});