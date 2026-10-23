import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { checksum } from "./package.mjs";
import { validateVersion } from "./release-version.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export function files(directory) {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(directory, entry.name)) : entry.isFile() ? [join(directory, entry.name)] : []);
}
function run(program, arguments_, cwd = root) {
  const result = spawnSync(program, arguments_, { cwd, stdio: "inherit" });
  if (result.error || result.status !== 0) throw new Error(`${program} failed while collecting release artifacts.`);
}
export function collectRequired(project, output, platform, version) {
  validateVersion(version);
  const extensions = platform === "windows" ? [".exe", ".msi"] : platform === "linux" ? [".deb", ".rpm", ".appimage"] : null;
  if (!extensions) throw new Error("Unsupported release platform.");
  const versionPattern = new RegExp(`(^|[_-])${version.replaceAll(".", "\\.")}(?=[_.-]|$)`);
  const bundled = files(join(project, "src-tauri", "target", "release", "bundle")).filter(path => versionPattern.test(basename(path)));
  const selected = extensions.map(extension => {
    const matches = bundled.filter(path => extname(path).toLowerCase() === extension);
    if (matches.length !== 1) throw new Error(`Expected exactly one ${extension} installer for ${version}; got ${matches.length}.`);
    return matches[0];
  });
  const symbols = platform === "windows" ? files(join(project, "src-tauri", "target", "release", "wix")).filter(path => extname(path).toLowerCase() === ".wixpdb") : [];
  if (platform === "windows" && symbols.length !== 1) throw new Error("A genuine WiX .wixpdb symbol database is required.");
  if (symbols.length && !statSync(symbols[0]).size) throw new Error("The WiX symbol database is empty.");
  mkdirSync(output, { recursive: true });
  for (const path of selected) {
    if (!statSync(path).size) throw new Error(`Empty release artifact: ${basename(path)}`);
    cpSync(path, join(output, basename(path)));
  }
  if (symbols.length) cpSync(symbols[0], join(output, `vyas-notetaker_${version}_windows_x64.wixpdb`));
  return selected;
}
export function writeChecksums(output) {
  const artifacts = readdirSync(output).filter(name => !name.startsWith("SHA256") && statSync(join(output, name)).isFile()).sort();
  const lines = artifacts.map(name => `${checksum(readFileSync(join(output, name)))}  ${name}`);
  writeFileSync(join(output, "SHA256SUMS.txt"), `${lines.join("\n")}\n`);
  return artifacts;
}
export function collect(platform, version) {
  validateVersion(version);
  if ((platform === "windows" ? "win32" : platform === "linux" ? "linux" : "unsupported") !== process.platform) throw new Error("Collect packages on their build host.");
  const output = join(root, "release-assets");
  collectRequired(root, output, platform, version);
  const temporary = mkdtempSync(join(tmpdir(), "vyas-portable-"));
  try {
    const name = `vyas-notetaker_${version}_${platform}_x64`;
    const staging = join(temporary, name); mkdirSync(staging);
    const binary = platform === "windows" ? "vyas-notetaker.exe" : "vyas-notetaker";
    cpSync(join(root, "src-tauri", "target", "release", binary), join(staging, binary));
    cpSync(join(root, "src-tauri", "resources"), join(staging, "resources"), { recursive: true });
    cpSync(join(root, "LICENSE"), join(staging, "LICENSE"));
    writeFileSync(join(staging, "README.txt"), platform === "windows" ? "Unsigned portable Windows build. Requires a current Microsoft WebView2 runtime.\n" : "Linux portable binary. Requires compatible GTK/WebKitGTK 4.1 libraries. Use the AppImage or system package when appropriate.\n");
    if (platform === "windows") {
      const binaryDirectory = join(root, "src-tauri", "target", "release");
      for (const entry of readdirSync(binaryDirectory, { withFileTypes: true }).filter(entry => entry.isFile() && extname(entry.name).toLowerCase() === ".dll")) cpSync(join(binaryDirectory, entry.name), join(staging, entry.name));
      run(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-a", "-c", "-f", join(output, `${name}.zip`), "-C", temporary, name]);
    } else run("tar", ["-czf", join(output, `${name}.tar.gz`), "-C", temporary, name]);
    writeChecksums(output);
  } finally { rmSync(temporary, { recursive: true, force: true }); }
}
export function sourceArchives(version, sha) {
  validateVersion(version);
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error("Source archives require an exact commit SHA.");
  const output = join(root, "release-assets"); mkdirSync(output, { recursive: true });
  for (const [format, extension] of [["zip", "zip"], ["tar.gz", "tar.gz"]]) run("git", ["archive", `--format=${format}`, `--prefix=vyas-notetaker-${version}/`, "--output", join(output, `vyas-notetaker_${version}_source.${extension}`), sha]);
  writeChecksums(output);
}
if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  if (process.argv[2] === "collect") collect(process.argv[3], process.argv[4]);
  else if (process.argv[2] === "sources") sourceArchives(process.argv[3], process.argv[4]);
  else throw new Error("Choose collect or sources.");
}