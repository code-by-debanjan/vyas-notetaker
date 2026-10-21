import { useEffect, useRef } from "react";
import { EditorView } from "@codemirror/view";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { hasLongLine, wrapCompartment } from "./state";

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
      const scroll = activeId === document.id ? { top: view.scrollDOM.scrollTop, left: view.scrollDOM.scrollLeft } : document.scroll;
      activeId = document.id;
      view.setState(document.state);
      const wrap = useSettings.getState().wordWrap && !hasLongLine(view.state.doc.toString());
      if (view.lineWrapping !== wrap) view.dispatch({ effects: wrapCompartment.reconfigure(wrap ? EditorView.lineWrapping : []) });
      view.scrollDOM.scrollTop = scroll.top;
      view.scrollDOM.scrollLeft = scroll.left;
    });
    const settings = useSettings.subscribe(store => {
      view.dispatch({ effects: wrapCompartment.reconfigure(store.wordWrap && !hasLongLine(view.state.doc.toString()) ? EditorView.lineWrapping : []) });
    });
    const scroll = () => useDocuments.getState().setScroll(activeId, view.scrollDOM.scrollTop, view.scrollDOM.scrollLeft);
    view.scrollDOM.addEventListener("scroll", scroll, { passive: true });
    view.focus();
    return () => { unsubscribe(); settings(); view.scrollDOM.removeEventListener("scroll", scroll); view.destroy(); };
  }, []);
  return <div ref={host} className="editor-host" />;
}