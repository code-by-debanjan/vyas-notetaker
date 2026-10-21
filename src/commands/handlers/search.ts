import { EditorSelection } from "@codemirror/state";
import { commands } from "../registry";
import { useDocuments } from "../../state/documents";
import { useSearch } from "../../state/search";
import { navigateMatch } from "../../search/controller";
import { nextIndex } from "../../search/searchEngine";
import { runSearch } from "../../search/runSearch";
import { replaceMatches } from "../../search/replace";

let transient: ReturnType<typeof runSearch> | undefined;
async function findTransient(backward: boolean) {
  transient?.cancel();
  const document = useDocuments.getState().document;
  if (!document) return;
  const selection = document.state.selection.main;
  const range = selection.empty ? document.state.wordAt(selection.head) : selection;
  if (!range) return;
  const term = document.state.sliceDoc(range.from, range.to);
  if (!term) return;
  const options = { ...useSearch.getState().options, mode: "normal" as const };
  const request = runSearch(document.state.doc.toString(), term, options);
  transient = request;
  const matches = await request.promise;
  if (transient !== request || useDocuments.getState().document?.state !== document.state) return;
  const index = nextIndex(matches, backward ? range.from : range.to, backward, options.wrap);
  if (index >= 0) useDocuments.getState().updateState(document.state.update({ selection: EditorSelection.single(matches[index].from, matches[index].to), scrollIntoView: true }).state);
}
export function setupSearchCommands() {
  const hasDocument = () => !!useDocuments.getState().document;
  const hasResults = () => hasDocument() && !useSearch.getState().busy && useSearch.getState().matches.length > 0;
  commands.register("search.find", { enabled: hasDocument, run: () => useSearch.setState({ panel: "find", open: false }) });
  commands.register("search.replace", { enabled: hasDocument, run: () => useSearch.setState({ panel: "replace", open: false }) });
  commands.register("search.replaceOne", { enabled: hasResults, run: () => {
    const document = useDocuments.getState().document!;
    const state = useSearch.getState(); const selection = document.state.selection.main;
    const match = state.matches.find(match => match.from === selection.from && match.to === selection.to);
    if (!match) { navigateMatch(state.options.backward); return; }
    useDocuments.getState().updateState(replaceMatches(document.state, [match], state.replacement, state.options));
  } });
  commands.register("search.replaceAll", { enabled: hasResults, run: () => {
    const state = useSearch.getState();
    useDocuments.getState().updateState(replaceMatches(useDocuments.getState().document!.state, state.matches, state.replacement, state.options));
  } });
  for (const [id, backward] of [["search.selectNext", false], ["search.selectPrevious", true], ["search.volatileNext", false], ["search.volatilePrevious", true]] as const) {
    commands.register(id, { enabled: hasDocument, run: () => findTransient(backward) });
  }
}