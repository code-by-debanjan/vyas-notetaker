import baseShortcuts from "../../shared/shortcuts.json";
import encodings from "../../shared/encodings.json";
import { useCompare } from "../state/compare";

export type CommandId = keyof typeof baseShortcuts | `encoding.${"set" | "convert"}.${string}`;
export const shortcuts = { ...baseShortcuts, ...Object.fromEntries(encodings.flatMap(encoding =>
  ["set", "convert"].map(mode => [`encoding.${mode}.${encoding.id}`, { label: `${mode === "set" ? "Set as" : "Convert to"} ${encoding.label}`, win: null, mac: null, secondary: [] }]))),
} as typeof baseShortcuts & Record<`encoding.${"set" | "convert"}.${string}`, { label: string; win: null; mac: null; secondary: string[] }>;
type Handler = { run: (argument?: unknown) => void | Promise<unknown>; enabled?: () => boolean };
const handlers = new Map<CommandId, Handler>();
let guard: (id: CommandId) => boolean = () => true;
export const commands = {
  setGuard(check: (id: CommandId) => boolean) { guard = check; },
  register(id: CommandId, handler: Handler) { handlers.set(id, handler); },
  enabled(id: CommandId) {
    if (!guard(id)) return false;
    if (useCompare.getState().active && (id.startsWith("edit.") || id.startsWith("file.") || id.startsWith("encoding.") || id.startsWith("search."))) return false;
    const handler = handlers.get(id);
    return !!handler && (handler.enabled?.() ?? true);
  },
  async run(id: string, argument?: unknown) {
    if (!Object.prototype.hasOwnProperty.call(shortcuts, id) || !commands.enabled(id as CommandId)) return false;
    await handlers.get(id as CommandId)!.run(argument);
    return true;
  },
};