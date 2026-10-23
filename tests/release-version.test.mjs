import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "smol-toml";
import { validateVersion, updateCargoVersion, setReleaseVersion } from "../scripts/release-version.mjs";

test("release versions reject shell input and respect MSI limits", () => {
  for (const version of ["0.1.0", "1.2.3", "255.255.65535"]) assert.equal(validateVersion(version), version);
  for (const version of ["", "v1.0.0", "1.0.0-beta", "01.2.3", "256.0.0", "1.256.0", "1.2.65536", "1.0.0\nrun", "$(whoami)"]) assert.throws(() => validateVersion(version));
});
test("Cargo synchronization preserves dependency versions and unrelated formatting", () => {
  const manifest = '# package metadata\n[package]\nname = "vyas-notetaker"\nversion = "0.1.0" # app\n\n[dependencies]\nserde = "1"\n';
  const updated = updateCargoVersion(manifest, "vyas-notetaker", "1.2.3");
  assert.match(updated, /version = "1.2.3" # app/); assert.match(updated, /serde = "1"/);
  const lock = 'version = 4\n\n[[package]]\nname = "other"\nversion = "9.0.0"\n\n[[package]]\nname = "vyas-notetaker"\nversion = "0.1.0"\n';
  const result = updateCargoVersion(lock, "vyas-notetaker", "1.2.3", true);
  assert.match(result, /version = 4/); assert.match(result, /version = "9.0.0"/); assert.match(result, /version = "1.2.3"/);
});
test("release version synchronizes all five source/lock files", () => {
  const temporary = mkdtempSync(join(tmpdir(), "vyas-version-test-"));
  try {
    for (const relative of ["package.json", "package-lock.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock", "src-tauri/tauri.conf.json"]) {
      cpSync(fileURLToPath(new URL(`../${relative}`, import.meta.url)), join(temporary, relative), { recursive: true });
    }
    setReleaseVersion(temporary, "1.2.3");
    for (const relative of ["package.json", "package-lock.json", "src-tauri/tauri.conf.json"]) assert.equal(JSON.parse(readFileSync(join(temporary, relative), "utf8")).version, "1.2.3");
    assert.equal(JSON.parse(readFileSync(join(temporary, "package-lock.json"), "utf8")).packages[""].version, "1.2.3");
    assert.equal(parse(readFileSync(join(temporary, "src-tauri/Cargo.toml"), "utf8")).package.version, "1.2.3");
    assert.equal(parse(readFileSync(join(temporary, "src-tauri/Cargo.lock"), "utf8")).package.find(item => item.name === "vyas-notetaker").version, "1.2.3");
  } finally { rmSync(temporary, { recursive: true, force: true }); }
});