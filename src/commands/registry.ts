import shortcuts from "../../shared/shortcuts.json";

export type CommandId = keyof typeof shortcuts;
type Handler = { run: (argument?: unknown) => void | Promise<unknown>; enabled?: () => boolean };
const handlers = new Map<CommandId, Handler>();
export const commands = {
  register(id: CommandId, handler: Handler) { handlers.set(id, handler); },
  enabled(id: CommandId) {
    const handler = handlers.get(id);
    return !!handler && (handler.enabled?.() ?? true);
  },
  async run(id: string, argument?: unknown) {
    if (!Object.prototype.hasOwnProperty.call(shortcuts, id) || !commands.enabled(id as CommandId)) return false;
    await handlers.get(id as CommandId)!.run(argument);
    return true;
  },
};
export { shortcuts };