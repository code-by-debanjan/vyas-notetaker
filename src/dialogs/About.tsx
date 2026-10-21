import { useEffect, useRef, useState } from "react";
import icon from "../../src-tauri/icons/128x128.png";
import { appInformation } from "../platform/ipc";
import { commands } from "../commands/registry";
import { reportError, useUI } from "../state/ui";
export function About() {
  const open = useUI(state => state.about);
  const [information, setInformation] = useState<Awaited<ReturnType<typeof appInformation>> | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    let disposed = false;
    dialog.current?.showModal();
    void appInformation().then(value => { if (!disposed) setInformation(value); }).catch(reportError);
    return () => { disposed = true; dialog.current?.close(); if (previous?.isConnected) previous.focus(); };
  }, [open]);
  if (!open) return null;
  return <dialog className="about-dialog" ref={dialog} aria-labelledby="about-title" onCancel={event => { event.preventDefault(); void commands.run("about.close"); }}
    onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); void commands.run("about.close"); } }}>
    <img src={icon} width={64} height={64} alt="" />
    <h2 id="about-title">{information?.name ?? "Vyas Notetaker"}</h2>
    <p>{information ? `Version ${information.version}` : "Loading..."}</p>
    <p>{information?.copyright}</p>
    <footer><button autoFocus onClick={() => { void commands.run("about.close"); }}>Close</button></footer>
  </dialog>;
}