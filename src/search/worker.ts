import { findMatches, type SearchOptions } from "./searchEngine";
self.onmessage = (event: MessageEvent<{ text: string; term: string; options: SearchOptions }>) => {
  try { self.postMessage({ matches: findMatches(event.data.text, event.data.term, event.data.options) }); }
  catch (error) { self.postMessage({ error: error instanceof Error ? error.message : "Search failed." }); }
};