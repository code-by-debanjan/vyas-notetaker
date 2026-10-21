import { useEffect, useRef } from "react";
import { EditorView } from "@codemirror/view";
import { useDocuments } from "../state/documents";
import { useSettings } from "../state/settings";
import { hasLongLine, wrapCompartment } from "./state";

export function EditorHost() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = new EditorView({ parent: host.current!, state: useDocuments.getState().document.state,
      dispatchTransactions(transactions, editor) {
        editor.update(transactions);
        useDocuments.getState().updateState(editor.state);
      },
    });
    const unsubscribe = useDocuments.subscribe(store => {
      if (view.state !== store.document.state) view.setState(store.document.state);
    });
    const settings = useSettings.subscribe(store => {
      view.dispatch({ effects: wrapCompartment.reconfigure(store.wordWrap && !hasLongLine(view.state.doc.toString()) ? EditorView.lineWrapping : []) });
    });
    view.focus();
    return () => { unsubscribe(); settings(); view.destroy(); };
  }, []);
  return <div ref={host} className="editor-host" />;
}