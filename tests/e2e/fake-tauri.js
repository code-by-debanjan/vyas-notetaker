// In-memory stand-in for the Rust backend. Injected with page.addInitScript before the app boots,
// so the real frontend code runs unchanged against a predictable "native" layer.
(() => {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const fake = {
    files: new Map(),
    granted: new Set(),
    dialogQueue: [],
    calls: [],
    listeners: new Map(),
    callbacks: new Map(),
    nextId: 1,
    settings: null,
    workspace: null,
    drafts: new Map(),
    clipboard: "",
    closed: null,
    failNext: new Map(),
    pending: [],
  };
  window.__FAKE__ = fake;
  fake.writeDisk = (path, text) => { fake.files.set(path, text); };
  fake.queueDialog = (...paths) => { fake.dialogQueue.push(...paths); };
  fake.openFromOs = (...paths) => { for (const path of paths) { fake.granted.add(path); fake.pending.push(path); } fake.emit("app://open-files", null); };
  fake.emit = (event, payload) => {
    for (const [id, name] of fake.listeners) {
      if (name === event) fake.callbacks.get(id)?.({ event, id, payload });
    }
  };
  fake.callsTo = cmd => fake.calls.filter(call => call.cmd === cmd);

  const packet = (metadata, text) => {
    const header = encoder.encode(JSON.stringify(metadata));
    const content = encoder.encode(text);
    const result = new Uint8Array(4 + header.length + content.length);
    new DataView(result.buffer).setUint32(0, header.length, true);
    result.set(header, 4); result.set(content, 4 + header.length);
    return result.buffer;
  };
  const unpack = bytes => {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const size = new DataView(view.buffer, view.byteOffset, view.byteLength).getUint32(0, true);
    return { metadata: JSON.parse(decoder.decode(view.slice(4, 4 + size))), text: decoder.decode(view.slice(4 + size)) };
  };
  const eolOf = text => /\r\n/.test(text) ? "CRLF" : /\r/.test(text) ? "CR" : "LF";
  const fail = (code, message) => { throw { kind: code, message }; };

  const handlers = {
    "set_menu_state": () => null,
    "choose_file_path": () => {
      const path = fake.dialogQueue.length ? fake.dialogQueue.shift() : null;
      if (path) fake.granted.add(path);
      return path;
    },
    "read_file": ({ path }) => {
      if (!fake.granted.has(path)) fail("invalid", "Choose this file in the native Open dialog first.");
      if (!fake.files.has(path)) fail("io", "The file could not be found.");
      const raw = fake.files.get(path);
      const metadata = { path, encoding: "utf-8", bom: false, eol: eolOf(raw), hadErrors: false };
      return packet(metadata, raw.replace(/\r\n?/g, "\n"));
    },
    "write_file": body => {
      const { metadata, text } = unpack(body);
      if (!fake.granted.has(metadata.path)) fail("invalid", "Choose a save location in the native dialog first.");
      const separator = metadata.eol === "CRLF" ? "\r\n" : metadata.eol === "CR" ? "\r" : "\n";
      fake.files.set(metadata.path, text.replace(/\r\n?/g, "\n").replace(/\n/g, separator));
      return null;
    },
    "check_encoding": body => unpack(body).metadata.encoding,
    "file_action": ({ path, action, name }) => {
      if (action === "rename") {
        const destination = path.replace(/[^\\/]+$/, name);
        fake.files.set(destination, fake.files.get(path)); fake.files.delete(path);
        fake.granted.add(destination); return destination;
      }
      if (action === "trash") { fake.files.delete(path); return path; }
      return null;
    },
    "load_settings": async () => { if (fake.settingsGate) await fake.settingsGate; return fake.settings; },
    "save_settings": ({ settings }) => { fake.settings = settings; return null; },
    "compare_texts": () => ({ hunks: [] }),
    "load_session": () => null,
    "save_session": () => false,
    "persist_workspace": body => {
      const view = body instanceof Uint8Array ? body : new Uint8Array(body);
      const size = new DataView(view.buffer, view.byteOffset, view.byteLength).getUint32(0, true);
      const workspace = JSON.parse(decoder.decode(view.slice(4, 4 + size)));
      let offset = 4 + size;
      for (const tab of workspace.tabs) {
        if (tab.draftLength !== undefined) { fake.drafts.set(tab.id, decoder.decode(view.slice(offset, offset + tab.draftLength))); offset += tab.draftLength; }
        tab.hasDraft = workspace.draftCaching && tab.isDirty && (tab.draftLength !== undefined || (tab.hasDraft && fake.drafts.has(tab.id)));
        delete tab.draftLength;
      }
      for (const id of [...fake.drafts.keys()]) if (!workspace.tabs.some(tab => tab.id === id && tab.hasDraft)) fake.drafts.delete(id);
      fake.workspace = workspace;
      return null;
    },
    "load_workspace": () => {
      for (const tab of fake.workspace?.tabs ?? []) if (tab.path) fake.granted.add(tab.path);
      return fake.workspace;
    },
    "read_draft": ({ id }) => encoder.encode(fake.drafts.get(id) ?? "").buffer,
    "take_pending_files": () => fake.pending.splice(0),
    "complete_close": ({ quit }) => { fake.closed = quit ? "quit" : "window"; return null; },
    "print_webview": () => null,
    "plugin:event|listen": ({ event, handler }) => { fake.listeners.set(handler, event); return handler; },
    "plugin:event|unlisten": () => null,
    "plugin:clipboard-manager|read_text": () => fake.clipboard,
    "plugin:clipboard-manager|write_text": ({ text }) => { fake.clipboard = text; return null; },
    "plugin:app|name": () => "Vyas Notetaker",
    "plugin:app|version": () => "1.0.0",
  };

  window.isTauri = true;
  window.__TAURI_OS_PLUGIN_INTERNALS__ = { platform: "windows", eol: "\r\n", version: "10.0", family: "windows", os_type: "windows", arch: "x86_64", exe_extension: "exe" };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: (_event, id) => { fake.listeners.delete(id); } };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    plugins: {},
    transformCallback(callback) { const id = fake.nextId++; fake.callbacks.set(id, callback); return id; },
    unregisterCallback(id) { fake.callbacks.delete(id); },
    convertFileSrc: path => path,
    async invoke(cmd, args) {
      fake.calls.push({ cmd, args: args instanceof Uint8Array ? "<binary>" : args });
      if (fake.failNext.has(cmd)) { const error = fake.failNext.get(cmd); fake.failNext.delete(cmd); throw error; }
      const handler = handlers[cmd];
      return handler ? handler(args ?? {}) : null;
    },
  };
})();
