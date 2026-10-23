import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const config = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url)));
const capability = JSON.parse(readFileSync(new URL("../src-tauri/capabilities/default.json", import.meta.url)));
test("native window, strict release CSP, local main-only capabilities and manual-only release CI", () => {
  assert.equal(config.app.withGlobalTauri, false);
  assert.equal(config.app.security.freezePrototype, true);
  assert.equal(config.app.windows[0].decorations, true);
  assert.match(config.app.security.csp, /script-src 'self';/);
  assert.doesNotMatch(config.app.security.csp, /unsafe-eval|https:/);
  assert.deepEqual(capability.windows, ["main"]);
  assert.equal(capability.remote, undefined);
  assert.ok(capability.permissions.every(permission => !/^(fs|shell|opener):/.test(permission)));
  const workflow = parse(readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8"));
  assert.deepEqual(Object.keys(workflow.on), ["workflow_dispatch"]);
});