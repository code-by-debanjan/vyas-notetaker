import { useEffect, useState } from "react";
import { commands } from "./commands/registry";
import { setupCommands } from "./commands/setup";
import { onMenuCommand } from "./platform/ipc";
import { syncMenus } from "./state/menuSync";
import { EditorHost } from "./editor/EditorHost";

setupCommands();
export default function App() {
  const [error, setError] = useState("");
  useEffect(() => {
    const report = (reason: unknown) => setError(String(reason));
    const unsubscribe = syncMenus(report);
    const listener = onMenuCommand(id => { void commands.run(id).catch(report); });
    return () => { unsubscribe(); void listener.then(stop => stop()); };
  }, []);
  return <main className="workspace" aria-label="Vyas Notetaker workspace">
    {error && <p role="alert">{error}</p>}
    <EditorHost />
  </main>;
}