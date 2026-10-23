import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "smol-toml";

export function validateVersion(version) {
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)) throw new Error("Version must be major.minor.patch, without v or prerelease suffixes.");
  const [major, minor, patch] = version.split(".").map(Number);
  if (major > 255 || minor > 255 || patch > 65535) throw new Error("MSI requires major/minor <= 255 and patch <= 65535.");
  return version;
}
export function updateCargoVersion(source, name, version, lock = false) {
  const parsed = parse(source);
  const packages = lock ? parsed.package : [parsed.package];
  if (!Array.isArray(packages) || packages.filter(item => item?.name === name).length !== 1) throw new Error("Expected exactly one root Cargo package.");
  let changed = 0;
  const output = source.split(/(?=^\[)/m).map(section => {
    if (!(lock ? /^\[\[package\]\]/ : /^\[package\]/).test(section)) return section;
    const entry = parse(section).package;
    if ((lock ? entry[0] : entry).name !== name) return section;
    if (!/^version\s*=\s*("[^"]*"|'[^']*')/m.test(section)) throw new Error("The Cargo package has no explicit version.");
    changed++;
    return section.replace(/^version\s*=\s*("[^"]*"|'[^']*')/m, `version = "${version}"`);
  }).join("");
  if (changed !== 1) throw new Error("Could not locate the root Cargo version.");
  const verified = parse(output).package;
  if ((lock ? verified.find(item => item.name === name) : verified).version !== version) throw new Error("Cargo version verification failed.");
  return output;
}
export function setReleaseVersion(root, version) {
  validateVersion(version);
  const edits = new Map();
  for (const relative of ["package.json", "package-lock.json", "src-tauri/tauri.conf.json"]) {
    const path = join(root, relative);
    const document = JSON.parse(readFileSync(path, "utf8"));
    document.version = version;
    if (relative === "package-lock.json") document.packages[""].version = version;
    edits.set(path, `${JSON.stringify(document, null, 2)}\n`);
  }
  for (const relative of ["src-tauri/Cargo.toml", "src-tauri/Cargo.lock"]) {
    const path = join(root, relative);
    edits.set(path, updateCargoVersion(readFileSync(path, "utf8"), "vyas-notetaker", version, relative.endsWith(".lock")));
  }
  for (const [path, content] of edits) writeFileSync(path, content);
}
if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  const version = validateVersion(process.argv[2] ?? "");
  setReleaseVersion(resolve(dirname(fileURLToPath(import.meta.url)), ".."), version);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\ntag=v${version}\n`);
  console.info(`Synchronized app, npm and Cargo versions to ${version}.`);
}