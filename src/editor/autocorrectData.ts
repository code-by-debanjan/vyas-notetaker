let corrections: ReadonlyMap<string, string> | null = null;

export function validateCorrections(data: unknown): ReadonlyMap<string, string> {
  if (!data || typeof data !== "object" || !("version" in data) || data.version !== 1
    || !("language" in data) || data.language !== "en" || !("license" in data) || data.license !== "MIT"
    || !("corrections" in data) || !data.corrections || typeof data.corrections !== "object" || Array.isArray(data.corrections)) {
    throw new Error("The bundled English correction data has an unsupported format.");
  }
  const entries = Object.entries(data.corrections);
  if (!entries.length || entries.length > 4096 || entries.some(([typo, correction]) =>
    !/^[a-z]{2,32}$/.test(typo) || typeof correction !== "string" || !/^[a-z]{2,32}$/.test(correction) || typo === correction)) {
    throw new Error("The bundled English correction data contains an invalid entry.");
  }
  return new Map(entries);
}
export async function readCorrections(load: () => Promise<unknown> = () => import("../../shared/english-autocorrect.json").then(module => module.default)) {
  try { return validateCorrections(await load()); }
  catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`English autocorrect is unavailable: ${reason} Your text is unchanged. Disable English autocorrect in Preferences or reinstall Vyas to restore its bundled data.`);
  }
}
export async function initializeAutocorrect() {
  if (!corrections) corrections = await readCorrections();
}
export function englishCorrections() { return corrections; }
