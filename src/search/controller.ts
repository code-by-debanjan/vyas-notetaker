import { EditorSelection } from "@codemirror/state";
import { useDocuments } from "../state/documents";
import { useSearch } from "../state/search";
import { nextIndex } from "./searchEngine";
import { runSearch } from "./runSearch";

export function installSearch() {
  let pending: ReturnType<typeof runSearch> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  function schedule() {
    clearTimeout(timer); pending?.cancel();
    const request = ++generation;
    const { term, options } = useSearch.getState();
    const document = useDocuments.getState().document;
    useSearch.setState({ matches: [], active: -1, error: "", busy: !!term && !!document });
    if (!term || !document) return;
    timer = setTimeout(() => {
      try {
        pending = runSearch(document.state.doc.toString(), term, options);
        void pending.promise.then(matches => {
          if (request === generation) useSearch.setState({ matches, busy: false });
        }).catch(error => {
          if (request === generation) useSearch.setState({ error: String(error.message ?? error), matches: [], busy: false });
        });
      } catch (error) { useSearch.setState({ error: String(error), busy: false }); }
    }, 60);
  }
  const search = useSearch.subscribe((state, previous) => { if (state.term !== previous.term || state.options !== previous.options) schedule(); });
  const documents = useDocuments.subscribe((state, previous) => {
    if (state.activeId !== previous.activeId || state.document?.state.doc !== previous.document?.state.doc) schedule();
  });
  schedule();
  return () => { ++generation; clearTimeout(timer); pending?.cancel(); search(); documents(); };
}
export function navigateMatch(backward: boolean) {
  const document = useDocuments.getState().document;
  const { matches, options } = useSearch.getState();
  if (!document) return;
  const selection = document.state.selection.main;
  const position = backward ? selection.from : selection.to + (selection.empty && matches.some(match => match.from === selection.from && match.from === match.to) ? 1 : 0);
  const index = nextIndex(matches, position, backward, options.wrap);
  if (index < 0) return;
  const term = useSearch.getState().term;
  if (term) useSearch.setState(state => ({ history: [term, ...state.history.filter(item => item !== term)].slice(0, 20) }));
  useSearch.setState({ active: index });
  const match = matches[index];
  useDocuments.getState().updateState(document.state.update({ selection: EditorSelection.single(match.from, match.to), scrollIntoView: true }).state);
}
export function closeSearch() {
  useSearch.setState({ open: false, panel: null });
  document.querySelector<HTMLElement>(".cm-content")?.focus();
}