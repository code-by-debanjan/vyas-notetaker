import { printCurrentView } from "./ipc";
let cleanup: (() => void) | undefined;
export async function printDocument(text: string, wrap: boolean) {
  cleanup?.();
  const output = document.createElement("pre");
  output.className = "print-document";
  output.dataset.wrap = String(wrap);
  output.textContent = text;
  document.body.append(output);
  cleanup = () => { output.remove(); window.removeEventListener("afterprint", finished); cleanup = undefined; };
  const finished = () => cleanup?.();
  window.addEventListener("afterprint", finished, { once: true });
  try { await printCurrentView(); } catch (error) { cleanup?.(); throw error; }
}