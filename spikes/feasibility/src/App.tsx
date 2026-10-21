import { useEffect, useRef, useState } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { listen } from "@tauri-apps/api/event";
import { isTauri } from "@tauri-apps/api/core";
import "./spike.css";

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [events, setEvents] = useState(0);
  const [result, setResult] = useState("");
  useEffect(() => {
    const editor = new EditorView({ parent: host.current!, state: EditorState.create({
      doc: "Scenario 0: type here; test clipboard, select all and undo shortcuts.",
      extensions: [history(), keymap.of([...defaultKeymap, ...historyKeymap])],
    }) });
    view.current = editor;
    const subscription = isTauri() ? listen("spike://command", () => setEvents(count => count + 1)) : Promise.resolve(() => {});
    return () => { editor.destroy(); void subscription.then(unlisten => unlisten()); };
  }, []);
  function longLine(wrap: boolean) {
    const start = performance.now();
    view.current!.setState(EditorState.create({ doc: "x".repeat(5 * 1024 * 1024),
      extensions: [history(), keymap.of(historyKeymap), ...(wrap ? [EditorView.lineWrapping] : [])],
    }));
    requestAnimationFrame(() => {
      const duration = performance.now() - start;
      setResult(`5 MiB, wrap ${wrap ? "on" : "off"}: ${duration.toFixed(1)} ms to next frame`);
      console.info("S6", { wrap, duration });
    });
  }
  return <main>
    <h1>Vyas feasibility lab</h1>
    <p>Native test command events: <output>{events}</output></p>
    <button onClick={() => longLine(false)}>S6: 5 MiB, no wrap</button>
    <button onClick={() => longLine(true)}>S6: 5 MiB, wrap</button>
    <button onClick={() => window.print()}>S2 / S5: Print</button>
    <output>{result}</output>
    <div ref={host} className="editor" />
  </main>;
}
