import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { platform } from "@tauri-apps/plugin-os";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { getName, getVersion } from "@tauri-apps/api/app";
import appConfig from "../../src-tauri/tauri.conf.json";
import type { Preferences } from "../state/settings";
import type { Diff } from "../state/compare";

export const native = isTauri();
export const isMac = native ? platform() === "macos" : navigator.platform.startsWith("Mac");
export const isWindows = native ? platform() === "windows" : navigator.platform.startsWith("Win");
export type MenuPatch = { id: string; enabled?: boolean; checked?: boolean };
export const setMenuState = (patch: MenuPatch[]) => native
  ? invoke<void>("set_menu_state", { patch }) : Promise.resolve();
export const onMenuCommand = (run: (id: string) => void) => native
  ? listen<string>("menu://command", event => run(event.payload))
  : Promise.resolve(() => {});

export type FileMetadata = { path: string; encoding: string; bom: boolean; eol: "LF" | "CRLF" | "CR"; hadErrors: boolean };
function requireNative() {
  if (!native) throw new Error("File and clipboard operations are available in the desktop app only.");
}
export function encodePacket(metadata: FileMetadata, text: string): Uint8Array {
  const encoder = new TextEncoder();
  const header = encoder.encode(JSON.stringify(metadata));
  const content = encoder.encode(text);
  const result = new Uint8Array(4 + header.length + content.length);
  new DataView(result.buffer).setUint32(0, header.length, true);
  result.set(header, 4); result.set(content, 4 + header.length);
  return result;
}
export function decodePacket(bytes: ArrayBuffer): { metadata: FileMetadata; text: string } {
  if (bytes.byteLength < 4) throw new Error("Invalid file response.");
  const size = new DataView(bytes).getUint32(0, true);
  if (size > 65536 || size + 4 > bytes.byteLength) throw new Error("Invalid file metadata size.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const metadata = JSON.parse(decoder.decode(bytes.slice(4, size + 4))) as FileMetadata;
  if (typeof metadata.path !== "string" || typeof metadata.encoding !== "string" ||
    typeof metadata.bom !== "boolean" || typeof metadata.hadErrors !== "boolean" || !["LF", "CRLF", "CR"].includes(metadata.eol)) {
    throw new Error("Invalid file metadata.");
  }
  return { metadata, text: decoder.decode(bytes.slice(size + 4)) };
}
export async function chooseFilePath(save: boolean, suggested?: string) {
  requireNative();
  return invoke<string | null>("choose_file_path", { save, suggested });
}
export async function readFile(path: string, encoding?: string, bom?: boolean) {
  requireNative();
  return decodePacket(await invoke<ArrayBuffer>("read_file", { path, encoding, bom }));
}
export async function writeFile(metadata: FileMetadata, text: string) {
  requireNative();
  return invoke<void>("write_file", encodePacket(metadata, text));
}
export async function readClipboard() { requireNative(); return (await readText()) ?? ""; }
export async function writeClipboard(text: string) { requireNative(); await writeText(text); }
export const onWindowFocus = (refresh: () => void) => native
  ? getCurrentWindow().onFocusChanged(event => { if (event.payload) refresh(); })
  : Promise.resolve(() => {});
export const onCloseRequested = (request: (kind: "window" | "quit") => void) => native
  ? listen<"window" | "quit">("app://close-requested", event => request(event.payload)) : Promise.resolve(() => {});
export async function completeClose(quit = true) { requireNative(); await invoke<void>("complete_close", { quit }); }
export async function fileAction(path: string, action: "rename" | "trash" | "reveal" | "openDefault", name?: string) {
  requireNative(); return invoke<string | null>("file_action", { path, action, name });
}
export async function printCurrentView() {
  if (native && isMac) await invoke<void>("print_webview");
  else window.print();
}
export async function checkEncoding(metadata: FileMetadata, text: string) {
  requireNative(); return invoke<string>("check_encoding", encodePacket(metadata, text));
}
export const loadSettings = () => native ? invoke<Preferences>("load_settings") : Promise.resolve(null);
export const saveSettings = (settings: Preferences) => native ? invoke<void>("save_settings", { settings }) : Promise.resolve();
export async function compareTexts(left: string, right: string) {
  requireNative(); const encoder = new TextEncoder(); const first = encoder.encode(left); const second = encoder.encode(right);
  const packet = new Uint8Array(4 + first.length + second.length);
  new DataView(packet.buffer).setUint32(0, first.length, true); packet.set(first, 4); packet.set(second, first.length + 4);
  return invoke<Diff>("compare_texts", packet);
}
export type Session = { version: 1; tabs: { path: string; encoding: string; bom?: boolean; missing?: boolean }[] };
export const loadSession = () => { requireNative(); return invoke<Session | null>("load_session"); };
export const saveSession = (session: Session) => { requireNative(); return invoke<boolean>("save_session", { session }); };
export type RecoveryTab = { id: string; path: string | null; name: string; encoding: string; bom: boolean; eol: "LF" | "CRLF" | "CR"; isDirty: boolean; anchor: number; head: number; top: number; left: number; hasDraft: boolean; draftLength?: number; missing?: boolean; savedFormat?: { encoding: string; bom: boolean; eol: "LF" | "CRLF" | "CR" } };
export type WorkspaceSnapshot = { version: 1; activeId: string | null; draftCaching: boolean; tabs: RecoveryTab[] };
export const loadWorkspace = () => native ? invoke<WorkspaceSnapshot | null>("load_workspace") : Promise.resolve(null);
export const persistWorkspace = (packet: Uint8Array) => native ? invoke<void>("persist_workspace", packet) : Promise.resolve();
export async function readDraft(id: string) { requireNative(); return new TextDecoder("utf-8", { fatal: true }).decode(await invoke<ArrayBuffer>("read_draft", { id })); }
export const takePendingFiles = () => native ? invoke<string[]>("take_pending_files") : Promise.resolve([]);
export const onOpenFiles = (receive: () => void) => native ? listen("app://open-files", receive) : Promise.resolve(() => {});
export const setWindowTheme = (theme: "light" | "dark" | null) => native ? getCurrentWindow().setTheme(theme) : Promise.resolve();
export async function appInformation() {
  const [name, version] = native ? await Promise.all([getName(), getVersion()]) : [appConfig.productName, appConfig.version];
  return { name, version, copyright: appConfig.bundle.copyright };
}