import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export function targets(platform) {
  if (platform === "windows") return { host: "win32", bundles: ["nsis", "msi"], extensions: [".exe", ".msi"] };
  if (platform === "macos") return { host: "darwin", bundles: ["app", "dmg"], extensions: [".dmg"] };
  if (platform === "linux") return { host: "linux", bundles: ["deb", "rpm", "appimage"], extensions: [".deb", ".rpm", ".appimage"] };
  throw new Error("Choose windows, macos or linux.");
}
export function checksum(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function run(program, arguments_) {
  const result = spawnSync(program, arguments_, { cwd: root, stdio: "inherit" });
  if (result.error || result.status !== 0) throw new Error(`${program} failed; packaging stopped.`);
}
function npm(arguments_) {
  if (!process.env.npm_execpath) throw new Error("Invoke packaging through npm run package:windows or package:macos.");
  run(process.execPath, [process.env.npm_execpath, ...arguments_]);
}
function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)]);
}
export function packageApp(platform) {
  const target = targets(platform);
  if (process.platform !== target.host) throw new Error(`Build ${platform} packages on a ${platform} host.`);
  console.info("Local development packaging only. This does not produce an approved signed release.");
  npm(["run", "test:security"]); npm(["run", "test:packaging"]); npm(["test"]);
  run("cargo", ["test", "--locked", "--manifest-path", "src-tauri/Cargo.toml"]);
  npm(["audit", "--audit-level=high"]); run("cargo", ["audit", "--file", "src-tauri/Cargo.lock"]);
  npm(["run", "notices"]);
  const started = Date.now() - 2000;
  npm(["run", "tauri", "--", "build", "--bundles", target.bundles.join(",")]);
  const directory = join(root, "src-tauri", "target", "release", "bundle");
  if (!existsSync(directory)) throw new Error("The bundler produced no artifact directory.");
  const artifacts = files(directory).filter(path => target.extensions.includes(extname(path).toLowerCase()) && statSync(path).mtimeMs >= started);
  if (!artifacts.length) throw new Error("No fresh installer artifacts were produced.");
  const sums = artifacts.sort().map(path => `${checksum(readFileSync(path))}  ${relative(directory, path).replaceAll("\\", "/")}`);
  writeFileSync(join(directory, "SHA256SUMS.txt"), `${sums.join("\n")}\n`);
  console.info(`Created ${artifacts.length} development artifacts and SHA256SUMS.txt. Verify signing and clean-machine install separately.`);
}
if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) packageApp(process.argv[2]);