import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function licenseTexts(directory, explicit) {
  const candidates = readdirSync(directory).filter(name => /^(licen[sc]e|copying|notice)(?:[.-].*)?$/i.test(name));
  if (explicit) candidates.push(explicit);
  const texts = [];
  for (const name of [...new Set(candidates)].sort()) {
    const path = resolve(directory, name); if (!existsSync(path) || !statSync(path).isFile()) continue;
    const location = relative(realpathSync(directory), realpathSync(path));
    if (location.startsWith("..") || isAbsolute(location) || statSync(path).size > 256 * 1024) continue;
    texts.push(`### ${name}\n\n\`\`\`text\n${readFileSync(path, "utf8").trim()}\n\`\`\``);
  }
  return texts;
}
export function generateNotices() {
  const packages = [];
  const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"));
  for (const [location, entry] of Object.entries(lock.packages)) {
    if (!location.startsWith("node_modules/") || entry.dev || !existsSync(join(root, location, "package.json"))) continue;
    const directory = resolve(root, location);
    if (relative(join(root, "node_modules"), directory).startsWith("..")) throw new Error("Unexpected dependency path.");
    const metadata = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
    packages.push({ name: metadata.name, version: metadata.version, license: typeof metadata.license === "string" ? metadata.license : metadata.license?.type ?? "UNKNOWN",
      ecosystem: "npm", source: `https://www.npmjs.com/package/${metadata.name}/v/${metadata.version}`, texts: licenseTexts(directory) });
  }
  const cargo = spawnSync("cargo", ["metadata", "--locked", "--format-version", "1", "--manifest-path", join(root, "src-tauri", "Cargo.toml")], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (cargo.status !== 0) throw new Error("Cargo metadata could not be collected. Run cargo check --locked first.");
  for (const metadata of JSON.parse(cargo.stdout).packages) {
    if (metadata.name === "vyas-notetaker") continue;
    packages.push({ name: metadata.name, version: metadata.version, license: metadata.license ?? "UNKNOWN", ecosystem: "Cargo",
      source: `https://crates.io/crates/${metadata.name}/${metadata.version}`, texts: licenseTexts(dirname(metadata.manifest_path), metadata.license_file) });
  }
  packages.sort((first, second) => first.ecosystem.localeCompare(second.ecosystem) || first.name.localeCompare(second.name) || first.version.localeCompare(second.version));
  const sections = packages.map(metadata => `## ${metadata.ecosystem}: ${metadata.name} ${metadata.version}\n\nLicense: ${metadata.license}\n\nSource: ${metadata.source}\n\n${metadata.texts.length ? metadata.texts.join("\n\n") : "License text was not included in the installed package; owner review is required before release."}`);
  const output = join(root, "src-tauri", "resources", "THIRD_PARTY_NOTICES.md");
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, `# Third-Party Notices\n\nGenerated from installed locked dependencies. This inventory is not a legal approval.\nIncludes native target/build dependencies conservatively.\n\n${sections.join("\n\n")}\n`);
  console.info(`Generated notices for ${packages.length} dependencies (${packages.filter(metadata => !metadata.texts.length || metadata.license === "UNKNOWN").length} require license-text review).`);
  return output;
}
if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) generateNotices();