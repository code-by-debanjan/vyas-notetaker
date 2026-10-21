import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { platform } from "@tauri-apps/plugin-os";

export const native = isTauri();
export const isMac = native ? platform() === "macos" : navigator.platform.startsWith("Mac");
export type MenuPatch = { id: string; enabled?: boolean; checked?: boolean };
export const setMenuState = (patch: MenuPatch[]) => native
  ? invoke<void>("set_menu_state", { patch }) : Promise.resolve();
export const onMenuCommand = (run: (id: string) => void) => native
  ? listen<string>("menu://command", event => run(event.payload))
  : Promise.resolve(() => {});