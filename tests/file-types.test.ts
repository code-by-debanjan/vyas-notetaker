import { expect, test } from "vitest";
import { fileTypes } from "../src/platform/fileTypes";
test("Appendix A filters are complete, unique and All types stays first", () => {
  expect(fileTypes[0]).toEqual({ name: "All types", extensions: ["*"] });
  expect(fileTypes).toHaveLength(90);
  expect(new Set(fileTypes.map(filter => filter.name)).size).toBe(fileTypes.length);
  expect(fileTypes.find(filter => filter.name === "CSV file")?.extensions).toEqual(["csv", "tsv"]);
  expect(fileTypes.filter(filter => filter.extensions.includes("tex"))).toHaveLength(2);
  for (const filter of fileTypes.slice(1)) for (const extension of filter.extensions) expect(extension).toMatch(/^[a-z0-9_]+$/);
});