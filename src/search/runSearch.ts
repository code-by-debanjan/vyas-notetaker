import type { Match, SearchOptions } from "./searchEngine";
export function runSearch(text: string, term: string, options: SearchOptions, createWorker = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })) {
  const worker = createWorker();
  let stop = () => {};
  const promise = new Promise<Match[]>((resolve, reject) => {
    const timer = setTimeout(() => { worker.terminate(); reject(new Error("Search timed out. Simplify the expression.")); }, 1000);
    stop = () => { clearTimeout(timer); worker.terminate(); resolve([]); };
    worker.onmessage = (event: MessageEvent<{ matches?: Match[]; error?: string }>) => {
      clearTimeout(timer); worker.terminate();
      if (event.data.error) reject(new Error(event.data.error)); else resolve(event.data.matches ?? []);
    };
    worker.onerror = () => { clearTimeout(timer); worker.terminate(); reject(new Error("The search worker could not run.")); };
    worker.postMessage({ text, term, options });
  });
  return { promise, cancel: () => stop() };
}