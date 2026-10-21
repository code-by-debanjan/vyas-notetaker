import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
type Request = { title: string; value: string; resolve: (value: string | null) => void };
const useRequest = create<{ request: Request | null }>(() => ({ request: null }));
export function requestText(title: string, value: string): Promise<string | null> {
  if (useRequest.getState().request) return Promise.resolve(null);
  return new Promise(resolve => useRequest.setState({ request: { title, value, resolve } }));
}
export function TextPrompt() {
  const request = useRequest(state => state.request);
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState("");
  useEffect(() => {
    if (!request) return;
    const previous = document.activeElement as HTMLElement | null;
    setValue(request.value); dialog.current?.showModal();
    return () => { dialog.current?.close(); previous?.focus(); };
  }, [request]);
  if (!request) return null;
  const finish = (value: string | null) => { useRequest.setState({ request: null }); request.resolve(value); };
  return <dialog ref={dialog} aria-labelledby="text-prompt-title" onCancel={event => { event.preventDefault(); finish(null); }}>
    <form onSubmit={event => { event.preventDefault(); finish(value); }}>
      <h2 id="text-prompt-title">{request.title}</h2>
      <input aria-label="File name" autoFocus value={value} onChange={event => setValue(event.target.value)} />
      <footer><button type="button" onClick={() => finish(null)}>Cancel</button><button className="primary" disabled={!value.trim()}>Rename</button></footer>
    </form>
  </dialog>;
}