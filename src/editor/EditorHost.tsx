import { useEffect, useRef } from "react";
import { EditorView } from "@codemirror/view";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { hasLongLine, wrapCompartment } from "./state";
import { useSearch } from "../state/search";
import { refreshHighlights } from "./searchHighlights";

export function EditorHost() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let activeId = useDocuments.getState().document!.id;
    const view = new EditorView({ parent: host.current!, state: useDocuments.getState().document!.state,
      dispatchTransactions(transactions, editor) {
        editor.update(transactions);
        useDocuments.getState().updateState(editor.state);
      },
    });
    const unsubscribe = useDocuments.subscribe(store => {
      const document = store.document;
      if (!document || view.state === document.state) return;
      const switched = activeId !== document.id;
      const scroll = !switched ? { top: view.scrollDOM.scrollTop, left: view.scrollDOM.scrollLeft } : document.scroll;
      activeId = document.id;
      view.setState(document.state);
      const wrap = useSettings.getState().wordWrap && !hasLongLine(view.state.doc.toString());
      if (view.lineWrapping !== wrap) view.dispatch({ effects: wrapCompartment.reconfigure(wrap ? EditorView.lineWrapping : []) });
      view.scrollDOM.scrollTop = scroll.top;
      view.scrollDOM.scrollLeft = scroll.left;
      if (!switched) view.dispatch({ effects: EditorView.scrollIntoView(document.state.selection.main.head) });
    });
    const settings = useSettings.subscribe(store => {
      view.dispatch({ effects: wrapCompartment.reconfigure(store.wordWrap && !hasLongLine(view.state.doc.toString()) ? EditorView.lineWrapping : []) });
    });
    const search = useSearch.subscribe((state, previous) => {
      if (state.matches !== previous.matches || state.active !== previous.active) view.dispatch({ effects: refreshHighlights.of() });
    });
    const scroll = () => useDocuments.getState().setScroll(activeId, view.scrollDOM.scrollTop, view.scrollDOM.scrollLeft);
    view.scrollDOM.addEventListener("scroll", scroll, { passive: true });
    view.scrollDOM.scrollTop = useDocuments.getState().document!.scroll.top;
    view.scrollDOM.scrollLeft = useDocuments.getState().document!.scroll.left;
    view.focus();
    return () => { unsubscribe(); settings(); search(); view.scrollDOM.removeEventListener("scroll", scroll); view.destroy(); };
  }, []);
  return <div ref={host} className="editor-host" />;
}