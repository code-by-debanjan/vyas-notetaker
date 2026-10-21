import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { checksum, targets } from "../scripts/package.mjs";
test("packaging is host-specific, checksummed, hardened and has no CI", () => {
  assert.deepEqual(targets("windows").bundles, ["nsis", "msi"]);
  assert.deepEqual(targets("macos").bundles, ["app", "dmg"]);
  assert.throws(() => targets("linux"));
  assert.equal(checksum(Buffer.from("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const mac = JSON.parse(readFileSync(new URL("../src-tauri/tauri.macos.conf.json", import.meta.url)));
  const windows = JSON.parse(readFileSync(new URL("../src-tauri/tauri.windows.conf.json", import.meta.url)));
  assert.equal(mac.bundle.macOS.hardenedRuntime, true);
  assert.equal(windows.bundle.windows.webviewInstallMode.type, "downloadBootstrapper");
  assert.equal(existsSync(new URL("../.github/workflows", import.meta.url)), false);
});