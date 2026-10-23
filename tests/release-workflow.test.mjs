import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";
import { collectRequired, writeChecksums } from "../scripts/release-assets.mjs";

test("release is manual, versioned and publishes only after both build targets", () => {
  const workflow = parse(readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(workflow.on), ["workflow_dispatch"]);
  assert.equal(workflow.on.workflow_dispatch.inputs.version.required, true);
  assert.equal(workflow.on.workflow_dispatch.inputs.prerelease.default, true);
  assert.deepEqual(workflow.jobs.build.strategy.matrix.include.map(item => item.platform).sort(), ["linux", "windows"]);
  assert.deepEqual(workflow.jobs.publish.needs, ["prepare", "build"]);
  assert.equal(workflow.permissions.contents, "read");
  assert.equal(workflow.jobs.publish.permissions.contents, "write");
});
test("artifact collection requires real installer/symbol outputs and checksums", () => {
  const root = mkdtempSync(join(tmpdir(), "vyas-release-test-")); const output = join(root, "assets");
  const bundle = join(root, "src-tauri", "target", "release", "bundle");
  const wix = join(root, "src-tauri", "target", "release", "wix", "x64");
  try {
    mkdirSync(bundle, { recursive: true }); mkdirSync(wix, { recursive: true });
    writeFileSync(join(bundle, "app_0.1.0_x64.exe"), "installer fixture");
    writeFileSync(join(bundle, "app_0.1.0_x64.msi"), "msi fixture");
    assert.throws(() => collectRequired(root, output, "windows", "0.1.0"), /wixpdb/);
    writeFileSync(join(wix, "output.wixpdb"), "symbol fixture");
    collectRequired(root, output, "windows", "0.1.0");
    assert.equal(writeChecksums(output).length, 3);
    assert.match(readFileSync(join(output, "SHA256SUMS.txt"), "utf8"), /windows_x64\.wixpdb/);
    assert.throws(() => collectRequired(root, output, "linux", "0.1.0"), /\.deb/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});