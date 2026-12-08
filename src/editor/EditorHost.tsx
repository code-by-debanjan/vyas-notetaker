import { useEffect, useRef } from "react";
import { EditorView } from "@codemirror/view";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { fontSizeCompartment, hasLongLine, wrapCompartment } from "./state";
import { useSearch } from "../state/search";
import { refreshHighlights } from "./searchHighlights";

export function EditorHost() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const fontSizeEffect = (size: number) => fontSizeCompartment.reconfigure(EditorView.theme({ "&": { fontSize: `${size}px` } }));
    let activeId = useDocuments.getState().document!.id;
    const view = new EditorView({ parent: host.current!, state: useDocuments.getState().document!.state,
      dispatchTransactions(transactions, editor) {
        // Store listeners can run before this view has synced, so a transaction may be built on a stale
        // state (another tab, or a state a command already replaced). Writing it back would clobber the store.
        const held = useDocuments.getState().documents.find(document => document.id === activeId);
        if (!held || editor.state !== held.state) { sync(); return; }
        editor.update(transactions);
        useDocuments.getState().updateState(editor.state, activeId);
      },
    });
    const sync = () => {
      const document = useDocuments.getState().document;
      if (!document || view.state === document.state) return;
      const switched = activeId !== document.id;
      const scroll = !switched ? { top: view.scrollDOM.scrollTop, left: view.scrollDOM.scrollLeft } : document.scroll;
      activeId = document.id;
      view.setState(document.state);
      view.dispatch({ effects: fontSizeEffect(useSettings.getState().fontSize) });
      const wrap = useSettings.getState().wordWrap && !hasLongLine(view.state.doc.toString());
      if (view.lineWrapping !== wrap) view.dispatch({ effects: wrapCompartment.reconfigure(wrap ? EditorView.lineWrapping : []) });
      view.scrollDOM.scrollTop = scroll.top;
      view.scrollDOM.scrollLeft = scroll.left;
      if (!switched) view.dispatch({ effects: EditorView.scrollIntoView(document.state.selection.main.head) });
    };
    const unsubscribe = useDocuments.subscribe(sync);
    const settings = useSettings.subscribe((store, previous) => {
      sync();
      view.dispatch({ effects: wrapCompartment.reconfigure(store.wordWrap && !hasLongLine(view.state.doc.toString()) ? EditorView.lineWrapping : []) });
      if (store.fontSize !== previous.fontSize) view.dispatch({ effects: fontSizeEffect(store.fontSize) });
    });
    const search = useSearch.subscribe((state, previous) => {
      if (state.matches !== previous.matches || state.active !== previous.active) { sync(); view.dispatch({ effects: refreshHighlights.of() }); }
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