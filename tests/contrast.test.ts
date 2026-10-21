import { readFileSync } from "node:fs";
import postcss from "postcss";
import Color from "colorjs.io";
import { expect, test } from "vitest";
const css = postcss.parse(readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8"));
function tokens(selector: string) {
  const result: Record<string, string> = {};
  css.walkRules(rule => { if (rule.selector === selector) rule.walkDecls(declaration => { if (declaration.prop.startsWith("--")) result[declaration.prop] = declaration.value; }); });
  return result;
}
function composite(foreground: string, background: string) {
  const top = new Color(foreground).to("srgb"); const bottom = new Color(background).to("srgb");
  return new Color("srgb", top.coords.map((coordinate, index) => Number(coordinate) * top.alpha + Number(bottom.coords[index]) * (1 - top.alpha)));
}
for (const theme of ["light", "dark"] as const) test(`${theme} text, meaningful boundaries and highlight tints meet WCAG ratios`, () => {
  const palette = { ...tokens(":root"), ...(theme === "dark" ? tokens(':root[data-theme="dark"]') : {}) };
  for (const background of ["--bg", "--surface", "--surface-raised", "--surface-hover", "--surface-pressed"]) {
    for (const foreground of ["--text", "--text-muted"]) expect(new Color(palette[foreground]).contrast(palette[background], "WCAG21"), `${foreground} on ${background}`).toBeGreaterThanOrEqual(4.5);
  }
  for (const background of ["--bg", "--surface", "--surface-raised"]) {
    expect(new Color(palette["--border"]).contrast(palette[background], "WCAG21"), `boundary on ${background}`).toBeGreaterThanOrEqual(3);
    expect(new Color(palette["--accent"]).contrast(palette[background], "WCAG21"), `focus on ${background}`).toBeGreaterThanOrEqual(3);
  }
  expect(new Color(palette["--accent-contrast"]).contrast(palette["--accent"], "WCAG21")).toBeGreaterThanOrEqual(4.5);
  expect(new Color(palette["--danger"]).contrast(palette["--surface-raised"], "WCAG21")).toBeGreaterThanOrEqual(4.5);
  for (const overlay of ["--selection", "--match", "--match-active", "--diff-added", "--diff-removed", "--diff-modified"]) {
    expect(new Color(palette["--text"]).contrast(composite(palette[overlay], palette["--bg"]), "WCAG21"), `text on ${overlay}`).toBeGreaterThanOrEqual(4.5);
  }
});