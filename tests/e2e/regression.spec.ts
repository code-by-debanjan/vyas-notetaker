import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test as base, expect, type Page } from "@playwright/test";
import { syntaxFileTypes, syntaxSamples } from "../syntax-samples";

const fakeBackend = readFileSync(fileURLToPath(new URL("./fake-tauri.js", import.meta.url)), "utf8");
const shortcuts = JSON.parse(readFileSync(fileURLToPath(new URL("../../shared/shortcuts.json", import.meta.url)), "utf8")) as Record<string, unknown>;
const fileTypes = JSON.parse(readFileSync(fileURLToPath(new URL("../../shared/file-types.json", import.meta.url)), "utf8")) as { name: string; extensions: string[] }[];

type Seed = { files?: Record<string, string>; workspace?: unknown; drafts?: Record<string, string>; settings?: unknown; delaySettings?: boolean };
declare global { interface Window { __FAKE__: any } }

class App {
  constructor(readonly page: Page) {}
  async boot(seed: Seed = {}) {
    // Match Tauri's freezePrototype setting before any application modules load.
    await this.page.addInitScript(() => { Object.freeze(Object.prototype); });
    await this.page.addInitScript({ content: fakeBackend });
    await this.page.addInitScript(seed => {
      const fake = window.__FAKE__;
      for (const [path, text] of Object.entries(seed.files ?? {})) fake.files.set(path, text);
      fake.workspace = seed.workspace ?? null;
      fake.settings = seed.settings ?? null;
      if (seed.delaySettings) fake.settingsGate = new Promise(resolve => { fake.releaseSettings = resolve; });
      for (const [id, text] of Object.entries(seed.drafts ?? {})) fake.drafts.set(id, text);
    }, seed);
    await this.page.goto("/");
    await expect(this.page.getByText("Loading document...")).toHaveCount(0);
    await expect(this.page.locator(".cm-content")).toBeVisible();
  }
  get tablist() { return this.page.getByRole("tablist", { name: "Open documents" }); }
  tab(name: string) { return this.tablist.getByRole("tab").filter({ has: this.page.locator(".tab-name", { hasText: new RegExp(`^${name.replace(/[.]/g, "\\.")}$`) }) }); }
  async tabNames() { return this.tablist.locator(".tab-name").allTextContents(); }
  async expectClean(name: string) { await expect(this.tab(name)).toHaveAttribute("aria-label", name); }
  async expectDirty(name: string) { await expect(this.tab(name)).toHaveAttribute("aria-label", `${name}, unsaved changes`); }
  async expectActive(name: string) { await expect(this.tab(name)).toHaveAttribute("aria-selected", "true"); }
  editorText() {
    return this.page.evaluate(() => [...document.querySelectorAll(".cm-content .cm-line")].map(line => line.textContent).join("\n"));
  }
  async expectText(text: string) { await expect.poll(() => this.editorText()).toBe(text); }
  async expectBold(text: string) {
    await expect(this.page.locator(".cm-line span").filter({ hasText: text }).first()).toHaveCSS("font-weight", "700");
  }
  button(label: string) { return this.page.getByRole("toolbar", { name: "Document commands" }).getByRole("button", { name: label, exact: true }); }
  async menu(id: string) { await this.page.evaluate(id => window.__FAKE__.emit("menu://command", id), id); }
  async type(text: string) {
    await this.page.locator(".cm-content").click();
    await this.page.keyboard.press("Control+End");
    await this.page.keyboard.type(text);
  }
  async writeDisk(path: string, text: string) { await this.page.evaluate(([path, text]) => window.__FAKE__.writeDisk(path, text), [path, text]); }
  async queueDialog(...paths: (string | null)[]) { await this.page.evaluate(paths => window.__FAKE__.queueDialog(...paths), paths); }
  disk(path: string) { return this.page.evaluate(path => window.__FAKE__.files.get(path) ?? null, path); }
  calls(cmd: string) { return this.page.evaluate(cmd => window.__FAKE__.callsTo(cmd).length, cmd); }
  async open(path: string, text?: string) {
    if (text !== undefined) await this.writeDisk(path, text);
    await this.queueDialog(path);
    await this.button("Open...").click();
    await this.expectActive(path.split(/[\\/]/).pop()!);
  }
  get errorDialog() { return this.page.getByRole("dialog", { name: "File operation failed" }); }
  get unsavedDialog() { return this.page.getByRole("dialog", { name: "Save changes?" }); }
}

const test = base.extend<{ app: App }>({
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await use(new App(page));
    expect(errors, "uncaught page errors").toEqual([]);
  },
});

test.describe("Issue 1: opening files", () => {
  test("opens a file with its own content and a clean tab", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\alpha.txt", "alpha line 1\nalpha line 2");
    await app.expectText("alpha line 1\nalpha line 2");
    await app.expectClean("alpha.txt");
    expect(await app.tabNames()).toEqual(["Untitled-1", "alpha.txt"]);
  });
  test("opening several files keeps every file's content", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\one.txt", "first");
    await app.open("C:\\notes\\two.txt", "second");
    await app.open("C:\\notes\\three.txt", "third");
    for (const [name, text] of [["one.txt", "first"], ["two.txt", "second"], ["three.txt", "third"]]) {
      await app.tab(name).click(); await app.expectText(text); await app.expectClean(name);
    }
  });
  test("re-opening an already open file focuses its tab", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\alpha.txt", "alpha");
    await app.tab("Untitled-1").click();
    await app.open("C:\\notes\\alpha.txt");
    expect(await app.tabNames()).toEqual(["Untitled-1", "alpha.txt"]);
    await app.expectText("alpha");
  });
  test("cancelling the Open dialog changes nothing", async ({ app }) => {
    await app.boot();
    await app.queueDialog(null);
    await app.button("Open...").click();
    await expect.poll(() => app.calls("choose_file_path")).toBe(1);
    expect(await app.tabNames()).toEqual(["Untitled-1"]);
  });
  test("Open from the native menu and CRLF files", async ({ app }) => {
    await app.boot();
    await app.writeDisk("C:\\notes\\win.txt", "a\r\nb");
    await app.queueDialog("C:\\notes\\win.txt");
    await app.menu("file.open");
    await app.expectActive("win.txt");
    await app.expectText("a\nb");
    await expect(app.page.locator(".status-bar")).toContainText("CRLF");
  });
  test("opens files passed by the OS (file association)", async ({ app }) => {
    await app.boot();
    await app.page.evaluate(() => { window.__FAKE__.writeDisk("C:\\os\\assoc.txt", "from explorer"); window.__FAKE__.openFromOs("C:\\os\\assoc.txt"); });
    await app.expectActive("assoc.txt");
    await app.expectText("from explorer");
  });
  test("a read failure shows an error and the app stays usable", async ({ app }) => {
    await app.boot();
    await app.queueDialog("C:\\notes\\missing.txt");
    await app.button("Open...").click();
    await expect(app.errorDialog).toBeVisible();
    await app.errorDialog.getByRole("button", { name: "Close" }).click();
    await app.open("C:\\notes\\ok.txt", "ok");
    await app.expectText("ok");
  });
});

test.describe("Issue 2: saving files", () => {
  test("Save works for an empty untitled document and disables after saving", async ({ app }) => {
    await app.boot();
    const saveMenuEnabled = () => app.page.evaluate(() => window.__FAKE__.callsTo("set_menu_state")
      .flatMap((call: { args: { patch: { id: string; enabled?: boolean }[] } }) => call.args.patch)
      .filter((item: { id: string }) => item.id === "file.save").at(-1)?.enabled);
    await expect(app.button("Save")).toBeEnabled();
    await expect.poll(saveMenuEnabled).toBe(true);

    await app.queueDialog(null);
    await app.page.keyboard.press("Control+s");
    await expect.poll(() => app.calls("choose_file_path")).toBe(1);
    await expect(app.button("Save")).toBeEnabled();
    await app.expectClean("Untitled-1");
    expect(await app.calls("write_file")).toBe(0);

    await app.queueDialog("C:\\notes\\empty.txt");
    await app.button("Save").click();
    await expect.poll(() => app.disk("C:\\notes\\empty.txt")).toBe("");
    await app.expectClean("empty.txt");
    await expect(app.button("Save")).toBeDisabled();
    await expect.poll(saveMenuEnabled).toBe(false);

    await app.menu("file.new");
    await app.expectActive("Untitled-2");
    await expect(app.button("Save")).toBeEnabled();
    await expect.poll(saveMenuEnabled).toBe(true);
  });
  test("Save writes an edited file to disk and clears the dirty marker", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\alpha.txt", "alpha");
    await app.type(" edited");
    await app.expectDirty("alpha.txt");
    await app.button("Save").click();
    await expect.poll(() => app.disk("C:\\notes\\alpha.txt")).toBe("alpha edited");
    await app.expectClean("alpha.txt");
    await expect(app.page.locator(".save-notice")).toHaveText("Saved");
  });
  test("Ctrl+S saves the active file", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\alpha.txt", "alpha");
    await app.type("!");
    await app.menu("file.save");
    await expect.poll(() => app.disk("C:\\notes\\alpha.txt")).toBe("alpha!");
  });
  test("saving an untitled document asks for a path and renames the tab", async ({ app }) => {
    await app.boot();
    await app.type("brand new");
    await app.queueDialog("C:\\notes\\new.txt");
    await app.button("Save").click();
    await expect.poll(() => app.disk("C:\\notes\\new.txt")).toBe("brand new");
    await app.expectClean("new.txt");
  });
  test("Save As writes to a new path, keeps the original", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\alpha.txt", "alpha");
    await app.type(" v2");
    await app.queueDialog("C:\\notes\\alpha-v2.txt");
    await app.menu("file.saveAs");
    await expect.poll(() => app.disk("C:\\notes\\alpha-v2.txt")).toBe("alpha v2");
    expect(await app.disk("C:\\notes\\alpha.txt")).toBe("alpha");
    await app.expectClean("alpha-v2.txt");
  });
  test("cancelling the Save dialog keeps the document dirty", async ({ app }) => {
    await app.boot();
    await app.type("draft");
    await app.queueDialog(null);
    await app.button("Save").click();
    await expect.poll(() => app.calls("choose_file_path")).toBe(1);
    await app.expectDirty("Untitled-1");
    expect(await app.calls("write_file")).toBe(0);
  });
  test("Save All saves each dirty tab with its own content", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.type("1");
    await app.open("C:\\notes\\b.txt", "B");
    await app.type("2");
    await app.tab("Untitled-1").click();
    await app.menu("file.saveAll");
    await expect.poll(() => app.disk("C:\\notes\\a.txt")).toBe("A1");
    await expect.poll(() => app.disk("C:\\notes\\b.txt")).toBe("B2");
    await app.expectClean("a.txt"); await app.expectClean("b.txt");
  });
  test("Save a Copy writes elsewhere without changing the tab", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.type("+");
    await app.queueDialog("C:\\backup\\a-copy.txt");
    await app.menu("file.saveCopy");
    await expect.poll(() => app.disk("C:\\backup\\a-copy.txt")).toBe("A+");
    expect(await app.disk("C:\\notes\\a.txt")).toBe("A");
    await app.expectDirty("a.txt");
  });
  test("a write failure reports an error and keeps the document dirty", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.type("x");
    await app.page.evaluate(() => window.__FAKE__.failNext.set("write_file", { kind: "permission", message: "The file is read-only." }));
    await app.button("Save").click();
    await expect(app.errorDialog).toContainText("The file is read-only.");
    await app.errorDialog.getByRole("button", { name: "Close" }).click();
    await app.expectDirty("a.txt");
  });
  test("saving over a path open in another tab is refused", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.tab("Untitled-1").click();
    await app.type("other");
    await app.queueDialog("C:\\notes\\a.txt");
    await app.button("Save").click();
    await expect(app.errorDialog).toContainText("already open in another tab");
    expect(await app.disk("C:\\notes\\a.txt")).toBe("A");
  });
});

test.describe("Issue 3: every tab keeps its own text", () => {
  test("double-clicking empty tab-bar space opens one blank tab and preserves the original", async ({ app }) => {
    await app.boot();
    await app.type("keep this draft");
    const emptySpace = app.tablist.locator(".tab-drop-end");
    await emptySpace.click();
    await expect(app.tablist.getByRole("tab")).toHaveCount(1);
    await emptySpace.dblclick();
    await expect(app.tablist.getByRole("tab")).toHaveCount(2);
    await app.expectActive("Untitled-2");
    await app.expectClean("Untitled-2");
    await app.expectText("");
    await app.type("new draft");
    await app.tab("Untitled-1").click();
    await app.expectText("keep this draft");
    await app.expectDirty("Untitled-1");
    await app.tab("Untitled-2").click();
    await app.expectText("new draft");
  });
  test("tab controls keep their double-click behavior and empty space works with no tabs", async ({ app }) => {
    await app.boot();
    await app.tab("Untitled-1").locator(".tab-name").dblclick();
    await expect(app.tablist.getByRole("tab")).toHaveCount(1);
    await app.page.getByRole("button", { name: "New Tab", exact: true }).dblclick();
    await expect(app.tablist.getByRole("tab")).toHaveCount(3);
    await app.tab("Untitled-3").getByRole("button").dblclick();
    await expect(app.tablist.getByRole("tab")).toHaveCount(2);
    for (const name of await app.tabNames()) await app.tab(name).getByRole("button").click();
    await expect(app.tablist.getByRole("tab")).toHaveCount(0);
    await app.page.locator(".tab-bar").dblclick({ position: { x: 50, y: 5 } });
    await expect(app.tablist.getByRole("tab")).toHaveCount(1);
    await app.expectText("");
  });
  test("typing in several tabs never leaks into other tabs", async ({ app }) => {
    await app.boot();
    await app.type("one");
    await app.page.getByRole("button", { name: "New Tab" }).click();
    await app.expectText("");
    await app.type("two");
    await app.button("New").click();
    await app.expectText("");
    await app.type("three");
    for (const [name, text] of [["Untitled-1", "one"], ["Untitled-2", "two"], ["Untitled-3", "three"], ["Untitled-1", "one"]]) {
      await app.tab(name).click(); await app.expectText(text);
    }
  });
  test("switching tabs does not mark untouched documents dirty", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.open("C:\\notes\\b.txt", "B");
    await app.tab("a.txt").click(); await app.tab("b.txt").click(); await app.tab("Untitled-1").click();
    await app.expectClean("a.txt"); await app.expectClean("b.txt"); await app.expectClean("Untitled-1");
    await app.tab("a.txt").click(); await app.expectText("A");
  });
  test("keyboard and menu tab navigation shows the right content", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.open("C:\\notes\\b.txt", "B");
    await app.page.locator(".cm-content").click();
    await app.page.keyboard.press("Control+Tab");
    await app.expectActive("Untitled-1"); await app.expectText("");
    await app.page.keyboard.press("Control+Tab");
    await app.expectActive("a.txt"); await app.expectText("A");
    await app.menu("tab.previous");
    await app.expectActive("Untitled-1");
    await app.menu("tab.previous");
    await app.expectActive("b.txt"); await app.expectText("B");
  });
  test("tab switching with the Find panel open keeps contents intact", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "apple apple");
    await app.open("C:\\notes\\b.txt", "banana");
    await app.button("Find...").click();
    await app.page.getByRole("dialog", { name: "Find and Replace" }).getByLabel("Find", { exact: true }).fill("apple");
    await app.tab("a.txt").click(); await app.expectText("apple apple");
    await expect(app.page.locator(".find-replace output")).toHaveText("2 matches");
    await app.tab("b.txt").click(); await app.expectText("banana");
    await expect(app.page.locator(".find-replace output")).toHaveText("0 matches");
    await app.expectClean("a.txt"); await app.expectClean("b.txt");
  });
  test("undo history is per tab", async ({ app }) => {
    await app.boot();
    await app.type("first");
    await app.button("New").click();
    await app.type("second");
    await app.tab("Untitled-1").click();
    await app.button("Undo").click();
    await app.expectText("");
    await app.tab("Untitled-2").click();
    await app.expectText("second");
  });
  test("closing a tab leaves the others' content untouched", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.open("C:\\notes\\b.txt", "B");
    await app.tab("a.txt").getByRole("button", { name: "Close a.txt" }).click();
    expect(await app.tabNames()).toEqual(["Untitled-1", "b.txt"]);
    await app.expectText("B");
    await app.tab("Untitled-1").click(); await app.expectText("");
  });
  test("restored workspace tabs each hydrate their own content", async ({ app }) => {
    const tab = { encoding: "utf-8", bom: false, eol: "LF", anchor: 0, head: 0, top: 0, left: 0 };
    await app.boot({
      files: { "C:\\notes\\disk.txt": "from disk" },
      drafts: { "draft-1": "unsaved draft" },
      workspace: { version: 1, activeId: "file-1", draftCaching: true, tabs: [
        { ...tab, id: "file-1", path: "C:\\notes\\disk.txt", name: "disk.txt", isDirty: false, hasDraft: false },
        { ...tab, id: "draft-1", path: null, name: "Untitled-7", isDirty: true, hasDraft: true },
      ] },
    });
    await app.expectText("from disk");
    await app.tab("Untitled-7").click(); await app.expectText("unsaved draft");
    await app.expectDirty("Untitled-7");
    await app.tab("disk.txt").click(); await app.expectText("from disk");
    await app.expectClean("disk.txt");
  });
});

test.describe("Editing", () => {
  test("undo and redo", async ({ app }) => {
    await app.boot();
    await app.type("hello");
    await app.button("Undo").click(); await app.expectText("");
    await app.button("Redo").click(); await app.expectText("hello");
  });
  test("cut, copy and paste through the system clipboard", async ({ app }) => {
    await app.boot();
    await app.type("copy me");
    await app.page.keyboard.press("Control+a");
    await app.button("Copy").click();
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.clipboard)).toBe("copy me");
    await app.button("Cut").click();
    await app.expectText("");
    await app.button("Paste").click();
    await app.button("Paste").click();
    await app.expectText("copy mecopy me");
  });
  test("select all and delete", async ({ app }) => {
    await app.boot();
    await app.type("remove all");
    await app.menu("edit.selectAll");
    await app.menu("edit.delete");
    await app.expectText("");
  });
  test("insert date/time and copy file path helpers", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "");
    await app.menu("edit.insertShort");
    await expect.poll(() => app.editorText()).not.toBe("");
    await app.menu("edit.copyPath");
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.clipboard)).toBe("C:\\notes\\a.txt");
    await app.menu("edit.copyName");
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.clipboard)).toBe("a.txt");
    await app.menu("edit.copyDirectory");
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.clipboard)).toBe("C:\\notes\\");
  });
});

test.describe("Search", () => {
  test("find counts matches and replace all updates the document", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "project one, project two, project three");
    await app.menu("search.replace");
    const dialog = app.page.getByRole("dialog", { name: "Find and Replace" });
    await dialog.getByLabel("Find", { exact: true }).fill("project");
    await expect(dialog.locator("output")).toHaveText("3 matches");
    await dialog.getByLabel("Replace with").fill("task");
    await dialog.getByRole("button", { name: "Replace All" }).click();
    await app.expectText("task one, task two, task three");
    await app.expectDirty("a.txt");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });
  test("find next selects the next match", async ({ app }) => {
    await app.boot();
    await app.type("cat dog cat");
    await app.button("Find...").click();
    const dialog = app.page.getByRole("dialog", { name: "Find and Replace" });
    await dialog.getByLabel("Find", { exact: true }).fill("cat");
    await expect(dialog.locator("output")).toHaveText("2 matches");
    await dialog.getByRole("button", { name: "Find Next" }).click();
    await expect(app.page.locator(".search-match.current")).toHaveCount(1);
  });
});

test.describe("Closing", () => {
  test("closing a dirty tab asks; Cancel keeps, Don't Save closes", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.type("x");
    await app.menu("file.close");
    await expect(app.unsavedDialog).toBeVisible();
    await app.unsavedDialog.getByRole("button", { name: "Cancel" }).click();
    await app.expectDirty("a.txt");
    await app.menu("file.close");
    await app.unsavedDialog.getByRole("button", { name: "Don't Save" }).click();
    expect(await app.tabNames()).toEqual(["Untitled-1"]);
    expect(await app.disk("C:\\notes\\a.txt")).toBe("A");
  });
  test("closing a dirty tab with Save writes it first", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.type("y");
    await app.menu("file.close");
    await app.unsavedDialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => app.tabNames()).toEqual(["Untitled-1"]);
    expect(await app.disk("C:\\notes\\a.txt")).toBe("Ay");
  });
  test("close others, right, left, unmodified and all", async ({ app }) => {
    await app.boot();
    for (const name of ["a", "b", "c", "d"]) await app.open(`C:\\n\\${name}.txt`, name);
    await app.tab("b.txt").click();
    await app.menu("file.close.right");
    await expect.poll(() => app.tabNames()).toEqual(["Untitled-1", "a.txt", "b.txt"]);
    await app.menu("file.close.left");
    await expect.poll(() => app.tabNames()).toEqual(["b.txt"]);
    await app.open("C:\\n\\e.txt", "e");
    await app.menu("file.close.others");
    await expect.poll(() => app.tabNames()).toEqual(["e.txt"]);
    await app.open("C:\\n\\f.txt", "f");
    await app.type("!");
    await app.menu("file.close.unmodified");
    await expect.poll(() => app.tabNames()).toEqual(["f.txt"]);
    await app.menu("file.close.all");
    await app.unsavedDialog.getByRole("button", { name: "Don't Save" }).click();
    await expect.poll(() => app.tabNames()).toEqual([]);
    await expect(app.page.getByRole("button", { name: "New file" })).toBeVisible();
  });
  test("quit with draft caching disabled asks and then closes", async ({ app }) => {
    await app.boot({ settings: { wordWrap: false, fontSize: 14, theme: "system", draftCaching: false } });
    await app.type("unsaved");
    await app.menu("app.quit");
    await app.unsavedDialog.getByRole("button", { name: "Don't Save" }).click();
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.closed)).toBe("quit");
  });
  for (const kind of ["app.quit", "app.closeWindow"]) test(`${kind} retains open tabs and unsaved text for the next launch`, async ({ app }) => {
    await app.boot();
    await app.type("unsaved scratch");
    await app.open("C:\\notes\\a.txt", "on disk");
    await app.type(" + edit");
    await app.menu("file.new");
    await app.tab("a.txt").click();
    await app.menu(kind);
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.closed)).toBe(kind === "app.quit" ? "quit" : "window");
    await expect(app.unsavedDialog).toHaveCount(0);
    const saved = await app.page.evaluate(() => ({ workspace: window.__FAKE__.workspace, drafts: Object.fromEntries(window.__FAKE__.drafts) }));

    const next = new App(await app.page.context().newPage());
    await next.boot({ files: { "C:\\notes\\a.txt": "on disk" }, workspace: saved.workspace, drafts: saved.drafts });
    expect(await next.tabNames()).toEqual(["Untitled-1", "a.txt", "Untitled-3"]);
    await next.expectActive("a.txt"); await next.expectText("on disk + edit"); await next.expectDirty("a.txt");
    await next.tab("Untitled-1").click(); await next.expectText("unsaved scratch"); await next.expectDirty("Untitled-1");
    await next.tab("Untitled-3").click(); await next.expectText(""); await next.expectClean("Untitled-3");
  });
});

test.describe("File management", () => {
  test("reload from disk picks up external changes", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "old");
    await app.writeDisk("C:\\notes\\a.txt", "new from disk");
    await app.menu("file.reload");
    await app.expectText("new from disk");
    await app.expectClean("a.txt");
  });
  test("rename updates the tab and disk", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.menu("file.rename");
    const prompt = app.page.getByRole("dialog", { name: "Rename file" });
    await prompt.getByLabel("File name").fill("renamed.txt");
    await prompt.getByRole("button", { name: "Rename" }).click();
    await app.expectActive("renamed.txt");
    expect(await app.disk("C:\\notes\\renamed.txt")).toBe("A");
    expect(await app.disk("C:\\notes\\a.txt")).toBeNull();
  });
  test("move to recycle bin removes the tab", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\a.txt", "A");
    await app.menu("file.trash");
    await expect.poll(() => app.tabNames()).toEqual(["Untitled-1"]);
    expect(await app.disk("C:\\notes\\a.txt")).toBeNull();
  });
  test("dirty drafts are persisted for crash recovery", async ({ app }) => {
    await app.boot();
    await app.type("keep me");
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.workspace?.tabs?.[0]?.hasDraft), { timeout: 5000 }).toBe(true);
  });
});

test.describe("Active file path", () => {
  for (const [theme, root] of [["light", "C:\\work\\"], ["dark", "/home/demo/"]] as const) {
    test(`long absolute paths are ellipsized and copy in full in ${theme}`, async ({ app }) => {
      await app.boot({ settings: { theme, fontSize: 14, wordWrap: false, draftCaching: true } });
      const separator = theme === "light" ? "\\" : "/";
      const path = `${root}${Array(16).fill("Shared projects & release drafts").join(separator)}${separator}notes.bash`;
      await app.open(path, "echo ready");
      const display = app.page.locator(".status-file-path");
      await expect(display).toHaveText(path);
      await expect(display).toHaveCSS("text-align", "right");
      await expect(display).toHaveCSS("text-overflow", "ellipsis");
      await expect(display).toHaveCSS("white-space", "nowrap");
      await expect.poll(() => display.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
      await app.page.setViewportSize({ width: 640, height: 700 });
      await expect(display).toBeVisible();
      const bounds = (await display.boundingBox())!;
      expect(bounds.width).toBeGreaterThanOrEqual(100);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(640);
      expect(await app.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(640);
      const dialog = app.page.getByRole("dialog", { name: "Full file path", exact: true });
      await display.click();
      await expect(dialog).toHaveCount(0);
      await display.dblclick();
      const value = dialog.getByRole("textbox", { name: "Absolute file path" });
      await expect(value).toHaveValue(path);
      await expect(value).toHaveAttribute("readonly", "");
      await dialog.getByRole("button", { name: "Copy path", exact: true }).click();
      await expect.poll(() => app.page.evaluate(() => window.__FAKE__.clipboard)).toBe(path);
      await expect(dialog.getByRole("status")).toHaveText("Path copied to clipboard.");
      await dialog.getByRole("button", { name: "Close", exact: true }).click();
      await expect(display).toBeFocused();
      await app.expectText("echo ready");
      await app.expectClean("notes.bash");
      expect(await app.disk(path)).toBe("echo ready");
      await expect(app.button("Paste")).toBeEnabled();
    });
  }
  test("unsaved tabs, Save As, rename and tab changes show the correct current path", async ({ app }) => {
    await app.boot();
    const display = app.page.locator(".status-file-path");
    await expect(display).toHaveText("Not saved yet");
    await expect(display).toBeDisabled();
    await app.type("draft text");
    await app.queueDialog("C:\\notes\\first.txt");
    await app.button("Save").click();
    await expect(display).toHaveText("C:\\notes\\first.txt");
    await app.menu("file.rename");
    const prompt = app.page.getByRole("dialog", { name: "Rename file" });
    await prompt.getByLabel("File name").fill("renamed.txt");
    await prompt.getByRole("button", { name: "Rename", exact: true }).click();
    await expect(display).toHaveText("C:\\notes\\renamed.txt");
    await app.open("C:\\other\\second.txt", "second");
    await expect(display).toHaveText("C:\\other\\second.txt");
    await app.tab("renamed.txt").click();
    await expect(display).toHaveText("C:\\notes\\renamed.txt");
    await app.queueDialog("C:\\notes\\saved-copy.txt");
    await app.menu("file.saveAs");
    await expect(display).toHaveText("C:\\notes\\saved-copy.txt");
    await app.queueDialog("C:\\backup\\copy.txt");
    await app.menu("file.saveCopy");
    expect(await app.disk("C:\\backup\\copy.txt")).toBe("draft text");
    await expect(display).toHaveText("C:\\notes\\saved-copy.txt");
    await app.button("New").click();
    await expect(display).toHaveText("Not saved yet");
    await expect(display).toBeDisabled();
  });
  test("keyboard activation opens the complete path and Escape restores focus", async ({ app }) => {
    await app.boot();
    const path = "C:\\notes\\R\u00e9sum\u00e9 & drafts.txt";
    await app.open(path, "unchanged");
    const display = app.page.locator(".status-file-path");
    const rightGap = await display.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return element.getBoundingClientRect().right - range.getBoundingClientRect().right;
    });
    expect(Math.abs(rightGap)).toBeLessThanOrEqual(1);
    for (const key of ["Enter", "Space"]) {
      await display.focus();
      await display.press(key);
      const dialog = app.page.getByRole("dialog", { name: "Full file path", exact: true });
      await expect(dialog.getByRole("textbox", { name: "Absolute file path" })).toHaveValue(path);
      await app.page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(display).toBeFocused();
    }
    await app.expectClean("R\u00e9sum\u00e9 & drafts.txt");
    expect(await app.disk(path)).toBe("unchanged");
  });
  test("clipboard failure is reported without a false copied message, and retry works", async ({ app }) => {
    await app.boot();
    const path = "C:\\notes\\copy.txt";
    await app.open(path, "notes");
    await app.page.locator(".status-file-path").dblclick();
    const dialog = app.page.getByRole("dialog", { name: "Full file path", exact: true });
    await app.page.evaluate(() => {
      window.__FAKE__.clipboard = "existing clipboard";
      window.__FAKE__.failNext.set("plugin:clipboard-manager|write_text", { kind: "permission", message: "Clipboard access denied." });
    });
    await dialog.getByRole("button", { name: "Copy path", exact: true }).click();
    await expect(app.errorDialog).toContainText("Clipboard access denied.");
    expect(await app.page.evaluate(() => window.__FAKE__.clipboard)).toBe("existing clipboard");
    await app.errorDialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog.getByRole("status")).toBeEmpty();
    await dialog.getByRole("button", { name: "Copy path", exact: true }).click();
    await expect(dialog.getByRole("status")).toHaveText("Path copied to clipboard.");
    expect(await app.page.evaluate(() => window.__FAKE__.clipboard)).toBe(path);
  });
  test("restored saved and untitled tabs retain their path identity", async ({ app }) => {
    const tab = { encoding: "utf-8", bom: false, eol: "LF", anchor: 0, head: 0, top: 0, left: 0 };
    const path = "/home/demo/notes/restored.txt";
    await app.boot({
      files: { [path]: "saved note" },
      drafts: { draft: "unsaved note" },
      workspace: { version: 1, activeId: "saved", draftCaching: true, tabs: [
        { ...tab, id: "saved", path, name: "restored.txt", isDirty: false, hasDraft: false },
        { ...tab, id: "draft", path: null, name: "Untitled-7", isDirty: true, hasDraft: true },
      ] },
    });
    await expect(app.page.locator(".status-file-path")).toHaveText(path);
    await app.tab("Untitled-7").click();
    await expect(app.page.locator(".status-file-path")).toHaveText("Not saved yet");
    await app.tab("restored.txt").click();
    await expect(app.page.locator(".status-file-path")).toHaveText(path);
  });
});

test.describe("Format and preferences", () => {
  test("word wrap toggles line wrapping", async ({ app }) => {
    await app.boot();
    const editor = app.page.locator(".cm-content");
    await expect(editor).not.toHaveClass(/cm-lineWrapping/);
    await app.menu("format.wordWrap");
    await expect(editor).toHaveClass(/cm-lineWrapping/);
    await app.menu("format.wordWrap");
    await expect(editor).not.toHaveClass(/cm-lineWrapping/);
  });
  test("font size zoom in, out and reset", async ({ app }) => {
    await app.boot();
    const size = () => app.page.evaluate(() => document.documentElement.style.getPropertyValue("--editor-size"));
    await app.menu("format.increaseFont"); await expect.poll(size).toBe("16px");
    await app.menu("format.decreaseFont"); await app.menu("format.decreaseFont"); await expect.poll(size).toBe("12px");
    await app.menu("format.resetFont"); await expect.poll(size).toBe("14px");
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.settings?.fontSize)).toBe(14);
  });
  test("Ctrl+wheel adjusts and saves editor font size without changing normal scrolling", async ({ app }) => {
    await app.boot();
    const editor = app.page.locator(".cm-content");
    const size = () => app.page.evaluate(() => document.documentElement.style.getPropertyValue("--editor-size"));
    const wheel = (options: WheelEventInit) => editor.evaluate((element, options) => {
      const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...options });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    }, options);
    expect(await wheel({ deltaY: -100 })).toBe(false);
    expect(await wheel({ deltaY: 0, ctrlKey: true })).toBe(false);
    expect(await wheel({ deltaY: -100, ctrlKey: true, shiftKey: true })).toBe(false);
    await expect.poll(size).toBe("14px");
    await editor.hover();
    await app.page.keyboard.down("Control");
    await app.page.mouse.wheel(0, -100);
    await expect.poll(size).toBe("16px");
    await app.page.mouse.wheel(0, 100);
    await expect.poll(size).toBe("14px");
    await app.page.keyboard.up("Control");
    expect(await wheel({ deltaY: -100, ctrlKey: true })).toBe(true);
    await expect(editor).toHaveCSS("font-size", "16px");
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.settings?.fontSize)).toBe(16);
    const saved = await app.page.evaluate(() => window.__FAKE__.settings);
    await app.page.addInitScript(saved => { window.__FAKE__.settings = saved; }, saved);
    await app.page.reload();
    await expect.poll(size).toBe("16px");
    await expect(app.page.locator(".cm-content")).toHaveCSS("font-size", "16px");
  });
  test("Ctrl+wheel uses the shared font setting in both comparison panes", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\compare.txt", "comparison");
    await app.menu("tools.compare");
    await app.page.getByRole("dialog", { name: "Compare Files" }).getByRole("button", { name: "Compare", exact: true }).click();
    const panes = app.page.locator(".compare-panes .cm-content");
    await expect(panes).toHaveCount(2);
    await panes.first().hover();
    await app.page.keyboard.down("Control");
    await app.page.mouse.wheel(0, -100);
    await app.page.keyboard.up("Control");
    await expect(panes.first()).toHaveCSS("font-size", "16px");
    await expect(panes.last()).toHaveCSS("font-size", "16px");
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.settings?.fontSize)).toBe(16);
  });
  test("preferences theme is applied and saved", async ({ app }) => {
    await app.boot();
    await app.menu("app.preferences");
    const dialog = app.page.getByRole("dialog").filter({ hasText: "Preferences" });
    await dialog.getByRole("radio", { name: "Dark" }).check();
    await expect(app.page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.settings?.theme)).toBe("dark");
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toHaveCount(0);
  });
  test("about dialog opens", async ({ app }) => {
    await app.boot();
    await app.menu("app.about");
    await expect(app.page.getByRole("dialog").filter({ hasText: "1.0.0" })).toBeVisible();
  });
});

test.describe("Programming syntax highlighting", () => {
  test("the actual run-app.ps1, Bash startup scripts and CMD variables have visible colors", async ({ app }) => {
    await app.boot();
    expect(await app.page.evaluate(() => Object.isFrozen(Object.prototype))).toBe(true);
    const text = readFileSync(new URL("../../powershell-scripts/run-app.ps1", import.meta.url), "utf8").replace(/\r\n/g, "\n");
    await app.open("C:\\code\\run-app.ps1", text);
    await expect(app.page.locator(".status-bar")).toContainText("PowerShell");
    const variable = app.page.locator(".cm-content .syntax-variable").filter({ hasText: "$root" }).first();
    await expect(variable).toBeVisible();
    expect(await variable.evaluate(element => getComputedStyle(element).color)).not.toBe(
      await app.page.locator(".cm-content").evaluate(element => getComputedStyle(element).color));
    await app.expectClean("run-app.ps1");
    for (const [file, text, label, token] of [
      [".bashrc", 'if true; then echo "$HOME"; fi', "Shell / Bash / Zsh", "if"],
      ["run.bash", 'if true; then echo "$HOME"; fi', "Shell / Bash / Zsh", "if"],
      ["run.cmd", "echo %PATH%", "Batch / CMD", "%PATH%"],
      ["run.bat", "echo !name!", "Batch / CMD", "!name!"],
      ["module.psm1", "function Example { return 1 }", "PowerShell", "function"],
    ]) {
      await app.open(`C:\\code\\${file}`, text);
      await expect(app.page.locator(".status-bar")).toContainText(label);
      await expect(app.page.locator('.cm-content [class*="syntax-"]').filter({ hasText: token }).first()).toBeVisible();
      await app.expectClean(file);
    }
  });
  for (const theme of ["light", "dark"]) for (const fileType of fileTypes) {
    test(`catalog color matrix: ${fileType.name} (${theme})`, async ({ app }) => {
      await app.boot({ settings: { theme } });
      for (const extension of fileType.extensions) {
        const path = `C:\\code\\matrix.${extension === "*" ? "unknown" : extension.toUpperCase()}`;
        if (!syntaxFileTypes[fileType.name]) {
          await app.open(path, "const value = 1;");
          await expect(app.page.locator(".status-bar")).toContainText("Plain text");
          await expect(app.page.locator('.cm-content [class*="syntax-"]')).toHaveCount(0);
          continue;
        }
        const mode = extension === "m" ? "matlab" : extension === "tsx" ? "tsx" : extension === "vbs" ? "vbscript" : syntaxFileTypes[fileType.name];
        const [text, token] = syntaxSamples[mode];
        await app.open(path, text);
        await expect(app.page.getByText(/^Syntax highlighting is loading/)).toHaveCount(0);
        await expect(app.page.locator(".status-bar")).not.toContainText(/Plain text|coloring off|loading highlighting/);
        const colored = app.page.locator('.cm-content [class*="syntax-"]').filter({ hasText: token }).first();
        await expect(colored, `rendered ${token} token for ${path}`).toBeVisible();
        const colors = await colored.evaluate(element => ({
          foreground: getComputedStyle(element).color,
          ordinary: getComputedStyle(element.closest(".cm-content")!).color,
        }));
        expect(colors.foreground, `${path} must have a visible color, not only a token class`).not.toBe(colors.ordinary);
        await app.expectClean(`matrix.${extension.toUpperCase()}`);
        expect(await app.disk(path)).toBe(text);
      }
    });
  }
  const snippets = [
    ["js", "JavaScript", 'const value = "hello"; // comment'],
    ["tsx", "TypeScript (TSX)", 'const view = <Demo value="hello" />; // comment'],
    ["py", "Python", 'def demo():\n    return "hello" # comment'],
    ["cpp", "C++", 'const char *value = "hello"; // comment'],
    ["php", "PHP", '<?php function demo() { return "hello"; } // comment'],
    ["sql", "SQL", "SELECT 'hello' FROM items; -- comment"],
    ["nim", "Nim", 'let value = "hello" # comment'],
    ["bat", "Batch", '@echo "hello"\nrem comment'],
  ];
  for (const theme of ["light", "dark"]) for (const [extension, name, text] of snippets) {
    test(`${extension} has readable token colors in the ${theme} theme without changing file bytes`, async ({ app }) => {
      await app.boot({ settings: { theme } });
      const path = `C:\\code\\sample.${extension}`;
      await app.open(path, text);
      await expect(app.page.locator(".status-bar")).toContainText(name);
      const editor = app.page.locator(".cm-content");
      await expect(editor.locator('[class*="syntax-"]').first()).toBeVisible();
      await expect(editor.locator(".syntax-string").first()).toBeVisible();
      await expect(editor.locator(".syntax-comment").first()).toBeVisible();
      const colors = await editor.evaluate(element => ({
        text: getComputedStyle(element).color,
        token: getComputedStyle(element.querySelector('[class*="syntax-"]')!).color,
      }));
      expect(colors.token).not.toBe(colors.text);
      await app.expectText(text);
      await app.expectClean(`sample.${extension}`);
      expect(await app.disk(path)).toBe(text);
    });
  }
  test("plain text and dump formats remain uncolored; existing Markdown Bold still works", async ({ app }) => {
    await app.boot();
    for (const extension of ["txt", "log", "srec", "hex", "nfo", "tek", "unknown"]) {
      await app.open(`C:\\notes\\plain.${extension}`, "const value = 1;");
      await expect(app.page.locator(".status-bar")).toContainText("Plain text");
      await expect(app.page.locator('.cm-content [class*="syntax-"]')).toHaveCount(0);
    }
    await app.open("C:\\notes\\formatted.md", "**hello**");
    await app.expectBold("hello");
    await app.expectText("hello");
  });
  test("Save As, rename and tab switching follow file types, including MATLAB and named build files", async ({ app }) => {
    await app.boot();
    await app.type("return 1");
    await expect(app.page.locator(".status-bar")).toContainText("Plain text");
    await app.queueDialog("C:\\code\\saved.PYW");
    await app.button("Save").click();
    await expect(app.page.locator(".status-bar")).toContainText("Python");
    await expect(app.page.locator(".cm-content .syntax-keyword")).toHaveText("return");
    await app.queueDialog("C:\\notes\\saved.txt");
    await app.menu("file.saveAs");
    await app.expectClean("saved.txt");
    await expect(app.page.locator(".status-bar")).toContainText("Plain text");
    await expect(app.page.locator('.cm-content [class*="syntax-"]')).toHaveCount(0);
    await app.menu("file.rename");
    const rename = app.page.getByRole("dialog", { name: "Rename file" });
    await rename.getByLabel("File name").fill("saved.rs");
    await rename.getByRole("button", { name: "Rename", exact: true }).click();
    await expect(app.page.locator(".status-bar")).toContainText("Rust");
    for (const [file, name, text] of [
      ["file.m", "MATLAB", "function y = demo(x)\ny = x;\nend"],
      ["file.mm", "Objective-C", "@interface Demo : NSObject\n@end"],
      ["CMakeLists.txt", "CMake", "if(TRUE)\nendif()"],
      ["Makefile", "Makefile", "include other.mk"],
    ]) {
      await app.open(`C:\\code\\${file}`, text);
      await expect(app.page.locator(".status-bar")).toContainText(name);
      await expect(app.page.locator('.cm-content [class*="syntax-"]').first()).toBeVisible();
      await app.expectClean(file);
    }
    await app.open("C:\\code\\saved.PYW");
    await expect(app.page.locator(".status-bar")).toContainText("Python");
    await app.expectText("return 1");
    await app.expectClean("saved.PYW");
    await app.tab("saved.rs").click();
    await expect(app.page.locator(".status-bar")).toContainText("Rust");
  });
  test("the persistent switch updates inactive documents and does not change dirty state or Undo", async ({ app }) => {
    await app.boot({ settings: { theme: "dark", fontSize: 18 } });
    await app.open("C:\\code\\first.js", "const value = 1;");
    await expect(app.page.locator(".cm-content .syntax-keyword")).toHaveText("const");
    await app.type("\n// changed");
    await app.open("C:\\code\\second.py", "return 1");
    await app.menu("app.preferences");
    const preferences = app.page.getByRole("dialog", { name: "Preferences", exact: true });
    const checkbox = preferences.getByRole("checkbox", { name: "Syntax highlighting", exact: true });
    await expect(checkbox).toBeChecked();
    await checkbox.uncheck();
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.settings?.syntaxHighlighting)).toBe(false);
    await preferences.getByRole("button", { name: "Close", exact: true }).click();
    await app.expectClean("second.py");
    await expect(app.page.locator('.cm-content [class*="syntax-"]')).toHaveCount(0);
    await app.tab("first.js").click();
    await app.expectDirty("first.js");
    await expect(app.page.locator('.cm-content [class*="syntax-"]')).toHaveCount(0);
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+z");
    await app.expectText("const value = 1;");
    const settings = await app.page.evaluate(() => window.__FAKE__.settings);
    const page = await app.page.context().newPage();
    const restarted = new App(page);
    await restarted.boot({ settings });
    await restarted.open("C:\\code\\restarted.py", "return 1");
    await expect(page.locator(".status-bar")).toContainText("Python (coloring off)");
    await expect(page.locator('.cm-content [class*="syntax-"]')).toHaveCount(0);
    await page.close();
    await app.menu("app.preferences");
    await checkbox.check();
    await preferences.getByRole("button", { name: "Close", exact: true }).click();
    await expect(app.page.locator(".cm-content .syntax-keyword")).toHaveText("const");
    await app.tab("second.py").click();
    await expect(app.page.locator(".cm-content .syntax-keyword")).toHaveText("return");
    await app.expectClean("second.py");
  });
  test("restored draft paths select their language without changing draft or disk text", async ({ app }) => {
    await app.boot({
      files: { "C:\\code\\restored.py": "original" },
      workspace: { version: 1, activeId: "code", draftCaching: true, tabs: [{
        id: "code", path: "C:\\code\\restored.py", name: "restored.py", encoding: "utf-8", bom: false, eol: "LF",
        isDirty: true, hasDraft: true, anchor: 0, head: 0, top: 0, left: 0,
      }] }, drafts: { code: "return 1" },
    });
    await expect(app.page.locator(".status-bar")).toContainText("Python");
    await expect(app.page.locator(".cm-content .syntax-keyword")).toHaveText("return");
    await app.expectText("return 1");
    await app.expectDirty("restored.py");
    expect(await app.disk("C:\\code\\restored.py")).toBe("original");
  });
  test("coloring off retains Bold preview, fenced-list protection, autocorrect exclusions and search", async ({ app }) => {
    await app.boot({ settings: { syntaxHighlighting: false } });
    await expect(app.page.getByText(/^English autocorrect is loading\./)).toHaveCount(0);
    await app.open("C:\\notes\\protected.md", "**hello**\n```\n- item\n```");
    await app.expectBold("hello");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+Home");
    await app.page.keyboard.press("ArrowDown");
    await app.page.keyboard.press("ArrowDown");
    await app.page.keyboard.press("End");
    await expect(app.button("Bulleted List")).toBeDisabled();
    await app.page.keyboard.type(" teh ");
    await app.expectText("hello\n```\n- item teh \n```");
    await app.menu("search.incremental");
    await app.page.getByRole("textbox", { name: "Find text", exact: true }).fill("hello");
    await expect(app.page.locator(".search-match")).toContainText("hello");
    await app.expectBold("hello");
  });
  test("Bold remains editable character by character in colored code and Markdown", async ({ app }) => {
    await app.boot();
    for (const extension of ["js", "md"]) {
      await app.open(`C:\\code\\bold.${extension}`, "**hello**");
      await app.expectBold("hello");
      await app.page.locator(".cm-content").focus();
      await app.page.keyboard.press("Control+Home");
      await app.page.keyboard.press("ArrowRight");
      await app.page.keyboard.press("ArrowRight");
      await app.page.keyboard.type("X");
      await app.expectText("hXello");
      await app.expectBold("hXello");
    }
  });
  test("a failed bundled language module is reported and leaves editing and the off switch available", async ({ app }) => {
    await app.page.route("**/src/editor/programmingModes.ts*", route => route.abort());
    await app.boot();
    await app.open("C:\\code\\editable.py", "return 1");
    await expect(app.errorDialog).toContainText("Syntax highlighting is unavailable");
    await app.errorDialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(app.page.locator(".status-bar")).toContainText("Plain text (highlighting unavailable)");
    await app.type("\n# still editable");
    await app.expectText("return 1\n# still editable");
    await app.menu("app.preferences");
    await app.page.getByRole("checkbox", { name: "Syntax highlighting", exact: true }).uncheck();
    await app.page.getByRole("dialog", { name: "Preferences", exact: true }).getByRole("button", { name: "Close", exact: true }).click();
    await expect(app.page.getByRole("alert").filter({ hasText: "Syntax highlighting is unavailable" })).toHaveCount(0);
  });
  test("typing while bundled languages load is retained when coloring becomes ready", async ({ app }) => {
    let release = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    await app.page.route("**/src/editor/programmingModes.ts*", async route => { await gate; await route.continue(); });
    try {
      await app.boot();
      await app.open("C:\\code\\loading.py", "return 1");
      await expect(app.page.getByText(/^Syntax highlighting is loading/)).toBeVisible();
      await app.type("\n# during loading");
      await app.expectText("return 1\n# during loading");
      release();
      await expect(app.page.getByText(/^Syntax highlighting is loading/)).toHaveCount(0);
      await expect(app.page.locator(".cm-content .syntax-keyword")).toHaveText("return");
      await app.expectText("return 1\n# during loading");
      await app.expectDirty("loading.py");
      expect(await app.disk("C:\\code\\loading.py")).toBe("return 1");
    } finally { release(); }
  });
  test("large code files pause coloring with an explicit notice and resume after shrinking", async ({ app }) => {
    await app.boot();
    await app.open("C:\\code\\long.py", "#".repeat(20_001));
    await expect(app.page.locator(".status-bar")).toContainText("Python (highlighting paused)");
    await expect(app.page.getByText(/^Syntax highlighting is paused/)).toBeVisible();
    await expect(app.page.locator('.cm-content [class*="syntax-"]')).toHaveCount(0);
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+a");
    await app.page.keyboard.type("return 1");
    await expect(app.page.locator(".cm-content .syntax-keyword")).toHaveText("return");
    await expect(app.page.getByText(/^Syntax highlighting is paused/)).toHaveCount(0);
  });
});

test.describe("English autocorrect", () => {
  async function ready(app: App, seed: Seed = {}) {
    await app.boot(seed);
    await expect(app.page.getByText(/^English autocorrect is loading\./)).toHaveCount(0);
  }
  test("default-on corrections preserve case and Undo restores the typo without removing its boundary", async ({ app }) => {
    await ready(app);
    await app.type("teh ");
    await app.expectText("the ");
    await app.expectDirty("Untitled-1");
    await app.page.keyboard.press("Control+z");
    await app.expectText("teh ");
    await app.page.keyboard.press("ArrowLeft");
    await app.page.keyboard.press("ArrowRight");
    await app.expectText("teh ");
    await app.type("Teh, TEH! tEh ");
    await app.expectText("teh The, THE! tEh ");
    await app.queueDialog("C:\\notes\\autocorrect.txt");
    await app.button("Save").click();
    await app.expectClean("autocorrect.txt");
    expect(await app.disk("C:\\notes\\autocorrect.txt")).toBe("teh The, THE! tEh ");
  });
  test("addresses, contractions, unknown words and pre-existing or pasted text remain unchanged", async ({ app }) => {
    await ready(app);
    await app.open("C:\\notes\\existing.txt", "teh");
    await app.type(" ");
    await app.expectText("teh ");
    await app.page.locator(".cm-content").evaluate(element => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "teh");
      element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
    });
    await app.page.keyboard.type(" ");
    await app.expectText("teh teh ");
    const literal = "teh.com teh@example.com https://teh.test teh's xyzzy ";
    await app.type(literal);
    await app.expectText("teh teh " + literal);
    await app.type("teh.");
    await app.expectText("teh teh " + literal + "teh.");
    await app.page.keyboard.type(" ");
    await app.expectText("teh teh " + literal + "the. ");
  });
  for (const [prefix, suffix] of [
    ["`code ", "`"], ["`code ", ""], ["```\n", "\n```"],
    ['<span title="a ', '">'], ["<span> ", "</span>"], ["[label](url (", ""],
  ]) {
    test(`Markdown code, HTML and destinations are protected (${JSON.stringify([prefix, suffix])})`, async ({ app }) => {
      await ready(app);
      await app.open("C:\\notes\\protected.md", prefix + suffix);
      const editor = app.page.locator(".cm-content");
      await editor.focus();
      await app.page.keyboard.press("Control+Home");
      for (let index = 0; index < prefix.length; index++) await app.page.keyboard.press("ArrowRight");
      await app.page.keyboard.type("teh ");
      await app.expectText(prefix + "teh " + suffix);
    });
  }
  test("disabled preference is written and survives reloading persisted settings; inactive documents also update", async ({ app }) => {
    await ready(app);
    await app.open("C:\\notes\\inactive.txt", "");
    await app.menu("app.preferences");
    const preferences = app.page.getByRole("dialog", { name: "Preferences", exact: true });
    const checkbox = preferences.getByRole("checkbox", { name: "English autocorrect", exact: true });
    await expect(checkbox).toBeChecked();
    await checkbox.uncheck();
    await expect.poll(() => app.page.evaluate(() => window.__FAKE__.settings?.englishAutocorrect)).toBe(false);
    await preferences.getByRole("button", { name: "Close", exact: true }).click();
    await app.tab("Untitled-1").click();
    await app.type("teh ");
    await app.expectText("teh ");
    await app.tab("inactive.txt").click();
    await app.type("teh ");
    await app.expectText("teh ");
    const settings = await app.page.evaluate(() => window.__FAKE__.settings);
    const page = await app.page.context().newPage();
    const restarted = new App(page);
    await ready(restarted, { settings });
    await restarted.type("teh ");
    await restarted.expectText("teh ");
    await restarted.menu("app.preferences");
    await expect(page.getByRole("checkbox", { name: "English autocorrect", exact: true })).not.toBeChecked();
    await page.close();
    await app.menu("app.preferences");
    await checkbox.check();
    await preferences.getByRole("button", { name: "Close", exact: true }).click();
    await app.type("teh ");
    await app.expectText("teh the ");
  });
  test("legacy settings lacking the preference default to on without losing other choices", async ({ app }) => {
    await ready(app, { settings: { wordWrap: true, fontSize: 18, theme: "dark", draftCaching: false } });
    await app.type("teh ");
    await app.expectText("the ");
    await app.menu("app.preferences");
    await expect(app.page.getByRole("checkbox", { name: "English autocorrect", exact: true })).toBeChecked();
    await expect(app.page.getByRole("radio", { name: "Dark", exact: true })).toBeChecked();
    await expect(app.page.locator("html")).toHaveCSS("--editor-size", "18px");
  });
  test("typing stays unchanged while saved preferences are still loading", async ({ app }) => {
    await app.boot({ delaySettings: true, settings: { wordWrap: false, fontSize: 14, theme: "light", draftCaching: true, englishAutocorrect: false } });
    await expect(app.page.getByText(/^English autocorrect is loading\./)).toBeVisible();
    await app.type("teh ");
    await app.expectText("teh ");
    await app.page.evaluate(() => window.__FAKE__.releaseSettings());
    await app.menu("app.preferences");
    const preferences = app.page.getByRole("dialog", { name: "Preferences", exact: true });
    await expect(preferences.getByRole("checkbox", { name: "English autocorrect", exact: true })).not.toBeChecked();
    await preferences.getByRole("button", { name: "Close", exact: true }).click();
    await app.type("teh ");
    await app.expectText("teh teh ");
  });
  test("Save As and rename update file-type eligibility without rewriting existing text", async ({ app }) => {
    await ready(app);
    await app.open("C:\\notes\\code.py", "");
    await app.type("teh ");
    await app.expectText("teh ");
    await app.queueDialog("C:\\notes\\prose.TXT");
    await app.menu("file.saveAs");
    await app.expectClean("prose.TXT");
    await app.type("teh ");
    await app.expectText("teh the ");
    await app.menu("file.rename");
    const rename = app.page.getByRole("dialog", { name: "Rename file" });
    await rename.getByLabel("File name").fill("code.js");
    await rename.getByRole("button", { name: "Rename", exact: true }).click();
    await app.expectActive("code.js");
    await app.type("teh ");
    await app.expectText("teh the teh ");
  });
  test("restored text is untouched, but newly typed prose remains eligible", async ({ app }) => {
    await ready(app, {
      workspace: { version: 1, activeId: "restored", draftCaching: true, tabs: [{
        id: "restored", path: null, name: "Untitled-1", encoding: "utf-8", bom: false, eol: "LF",
        isDirty: true, hasDraft: true, anchor: 3, head: 3, top: 0, left: 0,
      }] }, drafts: { restored: "teh" },
    });
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.type(" ");
    await app.expectText("teh ");
    await app.page.keyboard.type("teh ");
    await app.expectText("teh the ");
  });
  test("Enter, list continuation and Tab preserve their boundaries when autocorrection is undone", async ({ app }) => {
    await ready(app);
    for (const [prefix, key, boundary] of [["", "Enter", "\n"], ["- ", "Enter", "\n- "], ["", "Tab", "\t"]]) {
      await app.open(`C:\\notes\\boundary-${key}-${prefix.length}.txt`, prefix);
      await app.type("teh");
      await app.page.keyboard.press(key);
      await app.expectText(prefix + "the" + boundary);
      await app.page.keyboard.press("Control+z");
      await app.expectText(prefix + "teh" + boundary);
    }
  });
  test("composition does not change the typed word", async ({ app }) => {
    await ready(app);
    const editor = app.page.locator(".cm-content");
    await editor.focus();
    await editor.dispatchEvent("compositionstart", { data: "" });
    await app.page.keyboard.type("teh ");
    await app.expectText("teh ");
    await editor.dispatchEvent("compositionend", { data: "teh " });
    await app.page.keyboard.press("ArrowLeft");
    await app.expectText("teh ");
  });
  for (const failure of ["missing", "invalid"]) {
    test(`${failure} bundled data reports an actionable error while typing and the off switch remain available`, async ({ app }) => {
      await app.page.route("**/shared/english-autocorrect.json*", route => failure === "missing" ? route.abort()
        : route.fulfill({ contentType: "application/javascript", body: 'export default {version:1,language:"en",license:"MIT",corrections:{teh:42}};' }));
      await app.boot();
      await expect(app.errorDialog).toContainText("English autocorrect is unavailable");
      await expect(app.errorDialog).toContainText("Disable English autocorrect in Preferences or reinstall");
      await app.errorDialog.getByRole("button", { name: "Close", exact: true }).click();
      await app.type("teh ");
      await app.expectText("teh ");
      await app.menu("app.preferences");
      await app.page.getByRole("checkbox", { name: "English autocorrect", exact: true }).uncheck();
      await app.page.getByRole("dialog", { name: "Preferences", exact: true }).getByRole("button", { name: "Close", exact: true }).click();
      await expect(app.page.getByRole("alert").filter({ hasText: "English autocorrect is unavailable" })).toHaveCount(0);
    });
  }
  test("corrections continue without network access after loading the local bundle", async ({ app }) => {
    await ready(app);
    await app.page.context().setOffline(true);
    await app.type("teh recieve ");
    await app.expectText("the receive ");
  });
});

test.describe("Bulleted and numbered lists", () => {
  for (const [label, option, first, second, next] of [
    ["Bulleted List", "Dash (-)", "- ", "- ", "- "],
    ["Bulleted List", "Circle (\u25cb)", "\u25cb ", "\u25cb ", "\u25cb "],
    ["Bulleted List", "Check (\u2713)", "\u2713 ", "\u2713 ", "\u2713 "],
    ["Numbered List", "Numbers (1.)", "1. ", "2. ", "3. "],
    ["Numbered List", "Alphabets (a.)", "a. ", "b. ", "c. "],
    ["Numbered List", "Roman numerals (i.)", "i. ", "ii. ", "iii. "],
  ]) {
    test(`right-click ${label} applies ${option}, continues it and remembers later clicks`, async ({ app }) => {
      await app.boot();
      const original = "  alpha\n\n\tbeta";
      await app.open("C:\\notes\\styles.txt", original);
      const editor = app.page.locator(".cm-content");
      await editor.focus();
      await app.page.keyboard.press("Control+a");
      await app.button(label).click({ button: "right" });
      const menu = app.page.getByRole("menu", { name: `${label} styles` });
      await expect(menu).toBeVisible();
      await menu.getByRole("menuitemradio", { name: option, exact: true }).click();
      await app.expectText(`  ${first}alpha\n\n\t${second}beta`);
      await expect(editor).toBeFocused();
      expect(await app.page.evaluate(() => getSelection()?.toString())).toContain("beta");
      await app.page.keyboard.press("Control+End");
      await app.page.keyboard.press("Enter");
      await app.expectText(`  ${first}alpha\n\n\t${second}beta\n\t${next}`);
      await app.page.keyboard.press("Enter");
      await app.expectText(`  ${first}alpha\n\n\t${second}beta\n\t`);
      await app.page.keyboard.press("Control+z");
      await app.page.keyboard.press("Control+z");
      await app.page.keyboard.press("Control+z");
      await app.expectText(original);
      await app.expectClean("styles.txt");
      await app.button(label).click();
      await app.expectText(`  ${first}alpha\n\n\t${second}beta`);
      await app.queueDialog("C:\\notes\\chosen-style.txt");
      await app.menu("file.saveAs");
      await app.expectClean("chosen-style.txt");
      expect(await app.disk("C:\\notes\\chosen-style.txt")).toBe(`  ${first}alpha\n\n\t${second}beta`);
      await expect(app.page.getByRole("dialog", { name: "Formatting cannot be saved" })).toHaveCount(0);
    });
  }
  test("style menus convert existing lists, support keyboard navigation and dismiss without editing", async ({ app }) => {
    await app.boot();
    await app.page.setViewportSize({ width: 640, height: 400 });
    await app.open("C:\\notes\\convert.txt", "- one\n- two");
    const editor = app.page.locator(".cm-content");
    await editor.focus();
    await app.page.keyboard.press("Control+a");
    await app.button("Bulleted List").click({ button: "right" });
    const menu = app.page.getByRole("menu", { name: "Bulleted List styles" });
    await expect(menu).toBeInViewport({ ratio: 1 });
    await app.button("Bulleted List").click({ button: "right" });
    await app.page.keyboard.press("ArrowDown");
    await app.page.keyboard.press("Enter");
    await app.expectText("\u25cb one\n\u25cb two");
    await expect(editor).toBeFocused();
    await app.button("Bulleted List").click({ button: "right" });
    await menu.getByRole("menuitemradio", { name: "Circle (\u25cb)" }).click();
    await app.expectText("\u25cb one\n\u25cb two");
    await app.button("Bulleted List").focus();
    await app.page.keyboard.press("Shift+F10");
    await expect(menu.getByRole("menuitemradio", { name: "Circle (\u25cb)" })).toBeFocused();
    await app.page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(app.button("Bulleted List")).toBeFocused();
    await app.expectText("\u25cb one\n\u25cb two");
    await app.page.keyboard.press("Shift+F10");
    await app.page.keyboard.press("Tab");
    await expect(menu).toHaveCount(0);
    await expect(app.button("Find...")).toBeFocused();
    await app.button("Bulleted List").click({ button: "right" });
    await app.page.locator(".status-bar").click();
    await expect(menu).toHaveCount(0);
    await app.expectText("\u25cb one\n\u25cb two");
    await app.open("C:\\notes\\roman.txt", "a. one\nb. two");
    await editor.focus();
    await app.page.keyboard.press("Control+a");
    await app.button("Numbered List").click({ button: "right" });
    await app.page.keyboard.press("End");
    await app.page.keyboard.press("Enter");
    await app.expectText("i. one\nii. two");
    await app.menu("edit.undo");
    await app.expectText("a. one\nb. two");
    await app.menu("format.numberedList");
    await app.expectText("i. one\nii. two");
  });
  for (const [label, command, expected] of [
    ["Bulleted List", "format.bulletedList", "  - alpha\n\n\t- beta\nlast"],
    ["Numbered List", "format.numberedList", "  1. alpha\n\n\t2. beta\nlast"],
  ] as const) {
    test(`${label} toolbar and menu share selection-preserving, undoable transformations`, async ({ app }) => {
      await app.boot();
      const original = "  alpha\n\n\tbeta\nlast";
      await app.open("C:\\notes\\list.txt", original);
      const editor = app.page.locator(".cm-content");
      await editor.focus();
      await app.page.keyboard.press("Control+Home");
      for (let index = 0; index < 3; index++) await app.page.keyboard.press("Shift+ArrowDown");
      await expect(app.button(label)).toBeEnabled();
      await app.button(label).click();
      await app.expectText(expected);
      await expect(editor).toBeFocused();
      const selection = await app.page.evaluate(() => getSelection()?.toString());
      expect(selection).toContain("alpha");
      expect(selection).toContain("beta");
      expect(selection).not.toContain("last");
      await app.page.keyboard.press("Control+z");
      await app.expectText(original);
      await app.expectClean("list.txt");
      await app.page.keyboard.press("Control+y");
      await app.expectText(expected);
      await app.menu(command);
      await app.expectText(original);
      await app.expectClean("list.txt");
    });
  }
  for (const [text, continued, exited] of [
    ["  - item", "  - item\n  - ", "  - item\n  "],
    ["3. item", "3. item\n4. ", "3. item\n"],
  ]) {
    test(`Enter continues and exits ${text.trim()} as isolated undo steps`, async ({ app }) => {
      await app.boot();
      await app.open("C:\\notes\\enter.md", text);
      await app.page.locator(".cm-content").focus();
      await app.page.keyboard.press("Control+End");
      await app.page.keyboard.press("Enter");
      await app.expectText(continued);
      await app.page.keyboard.press("Enter");
      await app.expectText(exited);
      await app.page.keyboard.press("Control+z");
      await app.expectText(continued);
      await app.page.keyboard.press("Control+z");
      await app.expectText(text);
      await app.expectClean("enter.md");
    });
  }
  test("mixed selections, fenced code, column mode and comparison disable list controls", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\mixed.txt", "- one\nplain");
    const bullet = app.button("Bulleted List"), numbered = app.button("Numbered List");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+a");
    await expect(bullet).toBeDisabled();
    await expect(numbered).toBeDisabled();
    await app.menu("format.bulletedList");
    await app.menu("format.numberedList");
    await app.expectText("- one\nplain");
    await app.expectClean("mixed.txt");
    await app.open("C:\\notes\\code.md", "```\n- code\n```");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+Home");
    await app.page.keyboard.press("ArrowDown");
    await app.page.keyboard.press("End");
    await expect(bullet).toBeDisabled();
    await expect(numbered).toBeDisabled();
    await app.page.keyboard.press("Enter");
    await app.expectText("```\n- code\n\n```");
    await app.open("C:\\notes\\column.txt", "- item");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+End");
    await app.page.keyboard.press("Alt+Shift+b");
    await expect(bullet).toBeDisabled();
    await expect(numbered).toBeDisabled();
    await app.page.keyboard.press("Alt+Shift+b");
    await app.menu("tools.compare");
    const picker = app.page.getByRole("dialog", { name: "Compare Files" });
    await picker.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(app.page.locator(".status-bar")).toContainText("Comparison");
    await expect(bullet).toBeDisabled();
    await expect(numbered).toBeDisabled();
  });
  test("lists in an unsaved note save and reopen as literal text without a formatting warning", async ({ app }) => {
    await app.boot();
    await expect(app.button("Numbered List")).toBeEnabled();
    await app.button("Numbered List").click();
    await app.expectText("1. ");
    await app.page.keyboard.type("one");
    await app.page.keyboard.press("Enter");
    await app.page.keyboard.type("two");
    await app.expectText("1. one\n2. two");
    await app.queueDialog("C:\\notes\\saved-list.txt");
    await app.button("Save").click();
    await app.expectClean("saved-list.txt");
    expect(await app.disk("C:\\notes\\saved-list.txt")).toBe("1. one\n2. two");
    await expect(app.page.getByRole("dialog", { name: "Formatting cannot be saved" })).toHaveCount(0);
    await app.menu("file.close");
    await app.open("C:\\notes\\saved-list.txt");
    await app.expectText("1. one\n2. two");
    await app.expectClean("saved-list.txt");
  });
  test("Enter in the middle of an item or with a selection keeps normal editing behavior", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\ordinary.txt", "- hello");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+Home");
    for (let index = 0; index < 4; index++) await app.page.keyboard.press("ArrowRight");
    await app.page.keyboard.press("Enter");
    expect(await app.editorText()).toMatch(/^- he\n\s*llo$/);
    await app.page.keyboard.press("Control+z");
    await app.expectText("- hello");
    await app.page.keyboard.press("Control+a");
    await app.page.keyboard.press("Enter");
    await app.expectText("\n");
  });
});

test.describe("Markdown Bold", () => {
  test("Bold and all toolbar actions stay fully visible in narrow desktop windows", async ({ app }) => {
    await app.boot();
    for (const width of [640, 719, 720, 799, 800, 1000, 1099, 1100, 1280]) {
      await app.page.setViewportSize({ width, height: 400 });
      for (const button of ["New", "Open...", "Save", "Cut", "Copy", "Paste", "Undo", "Redo", "Bold", "Bulleted List", "Numbered List", "Find..."]) {
        await expect(app.button(button)).toBeInViewport({ ratio: 1 });
      }
    }
    await app.page.setViewportSize({ width: 640, height: 400 });
    await app.open("C:\\notes\\narrow.md", "hello");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+a");
    await expect(app.button("Bold")).toBeEnabled();
    await app.button("Bold").click();
    await app.expectText("hello");
    await app.expectBold("hello");
  });
  test("toolbar, shortcut and menu share an undoable toggle and preserve the selected text", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\note.MD", "hello");
    const editor = app.page.locator(".cm-content"), bold = app.button("Bold");
    await editor.focus();
    await app.page.keyboard.press("Control+a");
    await expect(bold).toBeEnabled();
    await bold.click();
    await app.expectText("hello");
    await app.expectBold("hello");
    await expect(editor).toBeFocused();
    expect(await app.page.evaluate(() => getSelection()?.toString())).toBe("hello");
    await app.expectDirty("note.MD");
    await bold.click();
    await app.expectText("hello");
    await app.expectClean("note.MD");
    await app.page.keyboard.press("Control+b");
    await app.expectBold("hello");
    await app.menu("format.bold");
    await app.expectText("hello");
    await app.page.keyboard.press("Control+z");
    await app.expectBold("hello");
    await app.page.keyboard.press("Control+z");
    await app.expectText("hello");
    await app.page.keyboard.press("Control+y");
    await app.expectBold("hello");
  });
  test("saved Markdown keeps markers on disk but reopens as searchable bold text in both themes", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\note.markdown", "hello");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+a");
    await app.button("Bold").click();
    await app.button("Save").click();
    await expect.poll(() => app.disk("C:\\notes\\note.markdown")).toBe("**hello**");
    await app.menu("file.close");
    await app.open("C:\\notes\\note.markdown");
    await app.expectText("hello");
    await app.expectClean("note.markdown");
    const strong = app.page.locator(".cm-line span").filter({ hasText: "hello" }).first();
    for (const theme of ["light", "dark"]) {
      await app.menu("app.preferences");
      const dialog = app.page.getByRole("dialog", { name: "Preferences" });
      await dialog.getByRole("radio", { name: theme === "light" ? "Light" : "Dark", exact: true }).check();
      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(strong).toHaveCSS("font-weight", "700");
    }
    await app.menu("search.incremental");
    await app.page.getByRole("textbox", { name: "Find text" }).fill("hello");
    await expect(app.page.locator(".search-match")).toHaveCount(1);
    await app.expectText("hello");
  });
  test("untitled notes display Bold without markers and a cancelled text save leaves the note intact", async ({ app }) => {
    await app.boot();
    await app.type("hello");
    await app.page.keyboard.press("Control+a");
    await expect(app.button("Bold")).toBeEnabled();
    await app.page.keyboard.press("Control+b");
    await app.expectText("hello");
    await app.expectBold("hello");
    await app.queueDialog("C:\\notes\\cancelled.txt");
    await app.button("Save").click();
    const warning = app.page.getByRole("dialog", { name: "Formatting cannot be saved" });
    await expect(warning).toBeVisible();
    await expect(warning).toContainText("literal text");
    await expect(warning.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    expect(await app.calls("write_file")).toBe(0);
    await warning.getByRole("button", { name: "Cancel", exact: true }).click();
    await app.expectActive("Untitled-1");
    await app.expectDirty("Untitled-1");
    expect(await app.disk("C:\\notes\\cancelled.txt")).toBeNull();
    await app.expectBold("hello");
    await app.queueDialog("C:\\notes\\saved.md");
    await app.button("Save").click();
    await app.expectClean("saved.md");
    expect(await app.disk("C:\\notes\\saved.md")).toBe("**hello**");
    await expect(warning).toHaveCount(0);
  });
  test("existing text files support Bold and Save anyway writes literal markers only after confirmation", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\note.txt", "hello");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+a");
    await app.button("Bold").click();
    await app.expectBold("hello");
    await app.expectText("hello");
    await app.button("Save").click();
    const warning = app.page.getByRole("dialog", { name: "Formatting cannot be saved" });
    await expect(warning).toBeVisible();
    expect(await app.disk("C:\\notes\\note.txt")).toBe("hello");
    await app.page.keyboard.press("Escape");
    await expect(warning).toHaveCount(0);
    await app.expectDirty("note.txt");
    await app.button("Save").click();
    await warning.getByRole("button", { name: "Save anyway", exact: true }).click();
    await app.expectClean("note.txt");
    expect(await app.disk("C:\\notes\\note.txt")).toBe("**hello**");
    await app.expectText("hello");
    await app.expectBold("hello");
  });
  for (const name of ["note.rtf", "extensionless"]) {
    test(`Save As ${name} warns and retains literal markers when approved`, async ({ app }) => {
      await app.boot();
      await app.type("hello");
      await app.page.keyboard.press("Control+a");
      await app.button("Bold").click();
      const path = `C:\\notes\\${name}`;
      await app.queueDialog(path);
      await app.menu("file.saveAs");
      const warning = app.page.getByRole("dialog", { name: "Formatting cannot be saved" });
      await expect(warning).toBeVisible();
      expect(await app.disk(path)).toBeNull();
      await warning.getByRole("button", { name: "Save anyway", exact: true }).click();
      await app.expectClean(name);
      expect(await app.disk(path)).toBe("**hello**");
    });
  }
  test("Save Copy warns without rebinding the source, and unformatted text saves without a warning", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\source.md", "hello");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+a");
    await app.button("Bold").click();
    const warning = app.page.getByRole("dialog", { name: "Formatting cannot be saved" });
    await app.queueDialog("C:\\notes\\copy.txt");
    await app.menu("file.saveCopy");
    await warning.getByRole("button", { name: "Cancel", exact: true }).click();
    expect(await app.disk("C:\\notes\\copy.txt")).toBeNull();
    await app.queueDialog("C:\\notes\\copy.txt");
    await app.menu("file.saveCopy");
    await warning.getByRole("button", { name: "Save anyway", exact: true }).click();
    await app.expectActive("source.md");
    await app.expectDirty("source.md");
    expect(await app.disk("C:\\notes\\source.md")).toBe("hello");
    expect(await app.disk("C:\\notes\\copy.txt")).toBe("**hello**");
    await app.menu("file.new");
    await app.type("plain `**code**`");
    await app.queueDialog("C:\\notes\\plain.txt");
    await app.button("Save").click();
    await app.expectClean("plain.txt");
    await expect(warning).toHaveCount(0);
  });
  test("typing over bold text retains its style and selecting all can remove Bold without exposing markers", async ({ app }) => {
    await app.boot();
    await app.type("hello");
    await app.page.keyboard.press("Control+a");
    await app.button("Bold").click();
    await app.page.keyboard.type("world");
    await app.expectText("world");
    await app.expectBold("world");
    await app.queueDialog("C:\\notes\\typed.md");
    await app.button("Save").click();
    await app.expectClean("typed.md");
    expect(await app.disk("C:\\notes\\typed.md")).toBe("**world**");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+a");
    await app.button("Bold").click();
    await app.expectText("world");
    await app.expectDirty("typed.md");
    await app.button("Save").click();
    await app.expectClean("typed.md");
    expect(await app.disk("C:\\notes\\typed.md")).toBe("world");
  });
  test("Save All and save-on-close stop when the formatting warning is cancelled", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\first.md", "first");
    await app.type("dirty");
    await app.open("C:\\notes\\middle.txt", "hello");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+a");
    await app.button("Bold").click();
    await app.open("C:\\notes\\last.md", "last");
    await app.type("dirty");
    await app.menu("file.saveAll");
    const warning = app.page.getByRole("dialog", { name: "Formatting cannot be saved" });
    await warning.getByRole("button", { name: "Cancel", exact: true }).click();
    await app.expectActive("last.md");
    await expect(app.button("Save")).toBeEnabled();
    expect(await app.disk("C:\\notes\\first.md")).toBe("firstdirty");
    expect(await app.disk("C:\\notes\\middle.txt")).toBe("hello");
    expect(await app.disk("C:\\notes\\last.md")).toBe("last");
    await app.tab("middle.txt").click();
    await app.menu("file.close");
    await app.unsavedDialog.getByRole("button", { name: "Save", exact: true }).click();
    await warning.getByRole("button", { name: "Cancel", exact: true }).click();
    await app.expectDirty("middle.txt");
    await app.expectActive("middle.txt");
    await expect(app.button("Save")).toBeEnabled();
    expect(await app.disk("C:\\notes\\middle.txt")).toBe("hello");
  });
  test("caret navigation skips hidden markers and boundary deletion does not leave orphan markers", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\boundaries.md", "**hello**");
    const editor = app.page.locator(".cm-content");
    await editor.focus();
    await app.page.keyboard.press("Control+End");
    await app.page.keyboard.type("!");
    await app.expectText("hello!");
    await app.expectBold("hello");
    await app.button("Save").click();
    await app.expectClean("boundaries.md");
    expect(await app.disk("C:\\notes\\boundaries.md")).toBe("**hello**!");
    await editor.focus();
    await app.page.keyboard.press("Control+Home");
    await app.page.keyboard.press("ArrowRight");
    await app.page.keyboard.press("Backspace");
    await app.expectText("hello!");
    await expect(app.page.locator(".cm-line span").filter({ hasText: "hello" })).toHaveCount(0);
    await app.button("Save").click();
    await app.expectClean("boundaries.md");
    expect(await app.disk("C:\\notes\\boundaries.md")).toBe("hello!");
  });
  test("very long lines show an explicit formatting safeguard without changing the note", async ({ app }) => {
    await app.boot();
    const text = "x".repeat(20_001);
    await app.open("C:\\notes\\long.txt", text);
    await expect(app.page.getByRole("status").filter({ hasText: "Bold editing and preview are disabled" })).toBeVisible();
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+Home");
    await app.page.keyboard.press("Shift+ArrowRight");
    await expect(app.button("Bold")).toBeDisabled();
    await app.page.keyboard.press("Control+b");
    await app.expectClean("long.txt");
    expect(await app.disk("C:\\notes\\long.txt")).toBe(text);
  });
  test("empty, multiline and inline-code selections keep Bold disabled", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\code.md", "`hello`\nworld");
    await expect(app.button("Bold")).toBeDisabled();
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+Home");
    await app.page.keyboard.press("ArrowRight");
    for (let i = 0; i < 5; i++) await app.page.keyboard.press("Shift+ArrowRight");
    await expect(app.button("Bold")).toBeDisabled();
    await app.page.keyboard.press("Control+b");
    await app.expectText("`hello`\nworld");
    await app.page.keyboard.press("Control+a");
    await expect(app.button("Bold")).toBeDisabled();
    await app.menu("format.bold");
    await app.expectText("`hello`\nworld");
    await app.expectClean("code.md");
  });
  test("Save As, rename and tab switching preserve Bold across document types", async ({ app }) => {
    await app.boot();
    await app.type("hello");
    await app.page.keyboard.press("Control+a");
    await app.queueDialog("C:\\notes\\saved.md");
    await app.menu("file.saveAs");
    await app.expectClean("saved.md");
    await expect(app.button("Bold")).toBeEnabled();
    await app.button("Bold").click();
    await app.expectText("hello");
    await app.expectBold("hello");
    await app.menu("file.new");
    await expect(app.button("Bold")).toBeDisabled();
    await app.tab("saved.md").click();
    await expect(app.button("Bold")).toBeEnabled();
    await app.menu("file.rename");
    const prompt = app.page.getByRole("dialog", { name: "Rename file" });
    await prompt.getByLabel("File name").fill("saved.txt");
    await prompt.getByRole("button", { name: "Rename", exact: true }).click();
    await app.expectActive("saved.txt");
    await expect(app.button("Bold")).toBeEnabled();
    await app.expectText("hello");
    await app.expectBold("hello");
    await app.queueDialog("C:\\notes\\again.MARKDOWN");
    await app.menu("file.saveAs");
    await app.expectClean("again.MARKDOWN");
    await expect(app.button("Bold")).toBeEnabled();
    await app.button("Bold").click();
    await app.expectText("hello");
  });
  test("restored Markdown keeps styling, selection and Bold eligibility", async ({ app }) => {
    await app.boot({
      files: { "C:\\notes\\restored.md": "**hello**" },
      workspace: { version: 1, activeId: "restored", draftCaching: true, tabs: [{
        id: "restored", name: "restored.md", path: "C:\\notes\\restored.md", encoding: "utf-8", bom: false,
        eol: "LF", isDirty: false, anchor: 2, head: 7, top: 0, left: 0, hasDraft: false,
      }] },
    });
    await app.expectText("hello");
    await expect(app.button("Bold")).toBeEnabled();
    await expect(app.page.locator(".cm-line span").filter({ hasText: "hello" }).first()).toHaveCSS("font-weight", "700");
    await app.button("Bold").click();
    await app.expectText("hello");
  });
});

test.describe("Editor defaults and Tab editing", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`line numbers follow edits and tabs without changing file contents in ${theme}`, async ({ app }) => {
      await app.boot({ settings: { theme, fontSize: 14, wordWrap: false, draftCaching: true } });
      const numbers = app.page.locator(".cm-lineNumbers .cm-gutterElement:visible");
      await expect(numbers).toHaveText(["1"]);
      const text = "first\n\nthird\n";
      await app.open("C:\\notes\\numbered.txt", text);
      await expect(numbers).toHaveText(["1", "2", "3", "4"]);
      await app.expectClean("numbered.txt");
      await app.expectText(text);
      expect(await app.disk("C:\\notes\\numbered.txt")).toBe(text);
      await expect(app.page.locator(".cm-gutters")).toHaveCSS("background-color", theme === "light" ? "rgb(243, 244, 246)" : "rgb(37, 37, 38)");
      await app.page.locator(".cm-content").click();
      await app.page.keyboard.press("Control+End");
      await app.page.keyboard.press("Enter");
      await expect(numbers).toHaveText(["1", "2", "3", "4", "5"]);
      await app.button("Undo").click();
      await expect(numbers).toHaveText(["1", "2", "3", "4"]);
      await app.expectClean("numbered.txt");
      await app.tab("Untitled-1").click();
      await expect(numbers).toHaveText(["1"]);
      await app.tab("numbered.txt").click();
      await expect(numbers).toHaveText(["1", "2", "3", "4"]);
      await app.type("fourth");
      await app.page.keyboard.press("Enter");
      await expect(numbers).toHaveText(["1", "2", "3", "4", "5"]);
      await app.button("Save").click();
      expect(await app.disk("C:\\notes\\numbered.txt")).toBe(`${text}fourth\n`);
      await app.expectClean("numbered.txt");
    });
  }
  test("line numbers stay fixed horizontally and align with wrapped lines and zoom", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\wide.txt", `${"word ".repeat(100)}\nsecond\nthird`);
    const numbers = app.page.locator(".cm-lineNumbers .cm-gutterElement:visible");
    const scroller = app.page.locator(".cm-scroller");
    await expect(numbers).toHaveText(["1", "2", "3"]);
    const left = (await numbers.first().boundingBox())!.x;
    await scroller.evaluate(element => { element.scrollLeft = 200; });
    await expect.poll(() => scroller.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
    expect(Math.abs((await numbers.first().boundingBox())!.x - left)).toBeLessThan(1);
    await app.menu("format.wordWrap");
    await app.menu("format.increaseFont");
    await expect(numbers).toHaveText(["1", "2", "3"]);
    const lines = app.page.locator(".cm-content .cm-line");
    await expect.poll(async () => (await lines.first().boundingBox())!.height / (await lines.nth(1).boundingBox())!.height).toBeGreaterThan(2);
    await expect.poll(async () => Math.abs((await numbers.nth(1).boundingBox())!.y - (await lines.nth(1).boundingBox())!.y)).toBeLessThan(1);
    await app.expectClean("wide.txt");
    await app.open("C:\\notes\\many.txt", Array.from({ length: 120 }, (_, index) => `line ${index + 1}`).join("\n"));
    await scroller.evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect(numbers.last()).toHaveText("120");
    await app.expectClean("many.txt");
  });
  for (const legacy of [false, true]) {
    test(`${legacy ? "legacy" : "fresh"} settings use Light even on a dark OS`, async ({ app }) => {
      await app.page.emulateMedia({ colorScheme: "dark" });
      await app.boot(legacy ? { settings: { wordWrap: true, fontSize: 18, draftCaching: false } } : {});
      await expect(app.page.locator("html")).toHaveAttribute("data-theme", "light");
      await expect(app.page.locator("html")).toHaveCSS("background-color", "rgb(255, 255, 255)");
      if (legacy) await expect(app.page.locator("html")).toHaveCSS("--editor-size", "18px");
      expect(await app.calls("save_settings")).toBe(0);
    });
  }
  for (const theme of ["light", "dark", "system"] as const) {
    test(`saved ${theme} survives restart and System still follows the OS`, async ({ app }) => {
      await app.page.emulateMedia({ colorScheme: "dark" });
      await app.boot({ settings: { wordWrap: false, fontSize: 14, theme, draftCaching: true } });
      const expected = theme === "light" ? "rgb(255, 255, 255)" : "rgb(30, 30, 30)";
      await expect(app.page.locator("html")).toHaveCSS("background-color", expected);
      expect(await app.calls("save_settings")).toBe(0);
      await app.page.reload();
      await expect(app.page.locator("html")).toHaveCSS("background-color", expected);
      if (theme === "system") {
        await app.page.emulateMedia({ colorScheme: "light" });
        await expect(app.page.locator("html")).toHaveCSS("background-color", "rgb(255, 255, 255)");
      }
    });
  }
  test("Tab inserts literal tabs with and without wrap, saves and reopens them", async ({ app }) => {
    await app.boot();
    await app.type(" a");
    await app.page.keyboard.press("Tab");
    await app.type("b");
    await app.expectText(" a\tb");
    await app.menu("format.wordWrap");
    await app.page.keyboard.press("Tab");
    await app.expectText(" a\tb\t");
    await app.page.keyboard.press("Control+z");
    await app.expectText(" a\tb");
    await app.page.keyboard.press("Control+y");
    await app.expectText(" a\tb\t");
    await app.queueDialog("C:\\notes\\tabs.txt");
    await app.button("Save").click();
    await expect.poll(() => app.disk("C:\\notes\\tabs.txt")).toBe(" a\tb\t");
    await app.menu("file.close");
    await app.open("C:\\notes\\tabs.txt");
    await app.expectText(" a\tb\t");
  });
  test("Tab and Shift+Tab transform selected lines as single undo steps", async ({ app }) => {
    await app.boot();
    await app.open("C:\\notes\\selection.txt", "one\n  two\nlast");
    await app.page.locator(".cm-content").focus();
    await app.page.keyboard.press("Control+Home");
    await app.page.keyboard.press("Shift+ArrowDown");
    await app.page.keyboard.press("Shift+ArrowDown");
    await app.page.keyboard.press("Tab");
    await app.expectText("\tone\n\t  two\nlast");
    await app.page.keyboard.press("Control+z");
    await app.expectText("one\n  two\nlast");
    await app.page.keyboard.press("Control+y");
    await app.expectText("\tone\n\t  two\nlast");
    await app.page.keyboard.press("Shift+Tab");
    await app.expectText("one\n  two\nlast");
    await app.page.keyboard.press("Control+z");
    await app.expectText("\tone\n\t  two\nlast");
  });
  test("Escape then Tab and Tab-focus mode let keyboard users leave and return", async ({ app }) => {
    await app.boot();
    const editor = app.page.locator(".cm-content");
    await editor.focus();
    await app.page.keyboard.press("Escape");
    await app.page.keyboard.press("Tab");
    await expect(editor).not.toBeFocused();
    await app.page.keyboard.press("Shift+Tab");
    await expect(editor).toBeFocused();
    await app.page.keyboard.press("Control+m");
    await app.page.keyboard.press("Tab");
    await expect(editor).not.toBeFocused();
    await app.page.keyboard.press("Shift+Tab");
    await expect(editor).toBeFocused();
    await app.page.keyboard.press("Control+m");
    await app.page.keyboard.press("Tab");
    await app.expectText("\t");
    await app.menu("preferences.shortcuts");
    const dialog = app.page.getByRole("dialog", { name: "Preferences" });
    await expect(dialog).toContainText("Escape then Tab");
    const filter = dialog.getByRole("textbox", { name: "Filter keyboard shortcuts" });
    await filter.focus();
    await app.page.keyboard.press("Tab");
    await expect(filter).not.toBeFocused();
    await app.expectText("\t");
  });
  test("column selection including virtual columns stays unchanged with an explicit notice", async ({ app }) => {
    await app.boot();
    await app.type("abcd\nx");
    await app.page.keyboard.press("Control+Home");
    for (let i = 0; i < 3; i++) await app.page.keyboard.press("ArrowRight");
    await app.page.keyboard.press("Alt+Shift+b");
    await app.page.keyboard.press("ArrowDown");
    await app.page.keyboard.press("ArrowRight");
    await app.page.keyboard.press("Tab");
    await expect(app.page.locator(".save-notice")).toContainText("multiple cursors or column selection");
    await app.expectText("abcd\nx");
    await expect(app.page.locator(".cm-content")).toBeFocused();
    await app.page.keyboard.type("Z");
    await app.expectText("abcZ\nx  Z");
  });
});

// Real keystrokes, not menu events: on Windows WebView2 never forwards keys to native menu accelerators.
test.describe("Keyboard shortcuts from the editor", () => {
  test("Ctrl+N and Ctrl+T add exactly one tab each, Ctrl+W closes", async ({ app }) => {
    await app.boot();
    await app.page.locator(".cm-content").click();
    await app.page.keyboard.press("Control+n");
    await expect.poll(() => app.tabNames()).toEqual(["Untitled-1", "Untitled-2"]);
    await app.page.keyboard.press("Control+t");
    await expect.poll(() => app.tabNames()).toEqual(["Untitled-1", "Untitled-2", "Untitled-3"]);
    await app.page.keyboard.press("Control+w");
    await expect.poll(() => app.tabNames()).toEqual(["Untitled-1", "Untitled-2"]);
  });
  test("Ctrl+O opens and Ctrl+S saves", async ({ app }) => {
    await app.boot();
    await app.writeDisk("C:\\notes\\k.txt", "key");
    await app.queueDialog("C:\\notes\\k.txt");
    await app.page.locator(".cm-content").click();
    await app.page.keyboard.press("Control+o");
    await app.expectActive("k.txt"); await app.expectText("key");
    await app.type("s");
    await app.page.keyboard.press("Control+s");
    await expect.poll(() => app.disk("C:\\notes\\k.txt")).toBe("keys");
    await app.expectClean("k.txt");
  });
  test("Ctrl+H opens Find and Replace, F3 finds next", async ({ app }) => {
    await app.boot();
    await app.type("cat dog cat");
    await app.page.keyboard.press("Control+h");
    const dialog = app.page.getByRole("dialog", { name: "Find and Replace" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Find", { exact: true }).fill("cat");
    await expect(dialog.locator("output")).toHaveText("2 matches");
    await app.page.keyboard.press("F3");
    await expect(app.page.locator(".search-match.current")).toHaveCount(1);
  });
  test("Ctrl+= and Ctrl+0 change the font size", async ({ app }) => {
    await app.boot();
    const size = () => app.page.evaluate(() => document.documentElement.style.getPropertyValue("--editor-size"));
    await app.page.locator(".cm-content").click();
    await app.page.keyboard.press("Control+=");
    await expect.poll(size).toBe("16px");
    await app.page.keyboard.press("Control+0");
    await expect.poll(size).toBe("14px");
  });
  test("a disabled shortcut (Ctrl+R on an untitled tab) is swallowed, not passed to the webview", async ({ app }) => {
    await app.boot();
    await app.type("keep me");
    await app.page.evaluate(() => { (window as any).__marker = 1; });
    await app.page.keyboard.press("Control+r");
    await app.page.waitForTimeout(300);
    expect(await app.page.evaluate(() => (window as any).__marker)).toBe(1);
    await app.expectText("keep me");
  });
});

// Smoke test: every registered command, as fired by the native menu, must run without crashing the app.
const skipped = new Set(["tab.activate", "tab.reorder", "search.query", "preferences.theme", "preferences.drafts"]);
test.describe("Every command runs without crashing", () => {
  for (const id of Object.keys(shortcuts).filter(id => !skipped.has(id))) {
    test(id, async ({ app }) => {
      await app.boot();
      await app.open("C:\\notes\\a.txt", "alpha beta alpha");
      await app.page.keyboard.press("Control+a");
      await app.menu(id);
      await app.page.waitForTimeout(150);
      await expect(app.errorDialog).toHaveCount(0);
      if (await app.unsavedDialog.count()) await app.unsavedDialog.getByRole("button", { name: "Cancel" }).click();
      await app.page.keyboard.press("Escape");
    });
  }
});
