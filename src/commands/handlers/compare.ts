import { commands } from "../registry";
import { useCompare, type Source } from "../../state/compare";
import { useDocuments } from "../../state/documents";
import { chooseFilePath, compareTexts, readFile } from "../../platform/ipc";

export async function compareSources(left: Source, right: Source) {
  const request = useCompare.getState().request + 1;
  useCompare.setState({ active: true, picker: false, left, right, result: null, busy: true, current: 0, request });
  try {
    const result = await compareTexts(left.text, right.text);
    if (useCompare.getState().request === request) useCompare.setState({ result, busy: false });
  } catch (error) {
    if (useCompare.getState().request === request) useCompare.setState({ busy: false, active: false });
    throw error;
  }
}
export function setupCompareCommands() {
  commands.register("tools.compare", { run: () => useCompare.setState({ picker: true }) });
  commands.register("compare.cancel", { run: () => useCompare.setState({ picker: false }) });
  commands.register("compare.start", { run: async argument => {
    if (!argument || typeof argument !== "object" || !("mode" in argument) || !("left" in argument) || !("right" in argument)) return;
    const { mode, left, right } = argument;
    const tabSource = (id: unknown) => {
      const document = useDocuments.getState().documents.find(document => document.id === id);
      if (!document) throw new Error("Choose an available tab.");
      return { name: document.path ?? document.name, text: document.state.doc.toString() };
    };
    const diskSource = async (): Promise<Source | null> => {
      const path = await chooseFilePath(false); if (!path) return null;
      return { name: path, text: (await readFile(path)).text };
    };
    const first = mode === "files" ? await diskSource() : tabSource(left);
    if (!first) return;
    const second = mode === "tabs" ? tabSource(right) : await diskSource();
    if (!second) return;
    await compareSources(first, second);
  } });
  commands.register("compare.close", { run: () => useCompare.setState(state => ({ active: false, busy: false, result: null, left: null, right: null, request: state.request + 1 })) });
  for (const [id, delta] of [["compare.next", 1], ["compare.previous", -1]] as const) commands.register(id, {
    enabled: () => !!useCompare.getState().result?.hunks.length,
    run: () => useCompare.setState(state => ({ current: (state.current + delta + state.result!.hunks.length) % state.result!.hunks.length })),
  });
}