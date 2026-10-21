import { useEffect, useState } from "react";
import { commands } from "./commands/registry";
import { setupCommands } from "./commands/setup";
import { onMenuCommand } from "./platform/ipc";
import { syncMenus } from "./state/menuSync";
import { useDocuments } from "./state/documents";
import { useSettings } from "./state/settings";

setupCommands();
export default function App() {
  const text = useDocuments(state => state.text);
  const wordWrap = useSettings(state => state.wordWrap);
  const [error, setError] = useState("");
  useEffect(() => {
    const report = (reason: unknown) => setError(String(reason));
    const unsubscribe = syncMenus(report);
    const listener = onMenuCommand(id => { void commands.run(id).catch(report); });
    return () => { unsubscribe(); void listener.then(stop => stop()); };
  }, []);
  return <main className="workspace" aria-label="Vyas Notetaker workspace">
    {error && <p role="alert">{error}</p>}
    <textarea aria-label="Document" value={text} wrap={wordWrap ? "soft" : "off"}
      style={{ width: "100%", height: "100%", border: 0, background: "var(--bg)", color: "var(--text)" }}
      onChange={event => useDocuments.getState().update(event.target.value)} />
  </main>;
}